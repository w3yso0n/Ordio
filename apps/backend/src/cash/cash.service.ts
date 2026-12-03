import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CashMovement, CashRegisterSession, Order, Payment, Sale } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import { JwtPayload } from '../auth/auth.types';
import { EventsGateway } from '../events/events.gateway';
import { assertBranch, loadAdminAccess } from '../auth/admin-access';

@Injectable()
export class CashService {
  constructor(private readonly events: EventsGateway) {}

  async current(auth: JwtPayload) {
    if (!auth.branchId) throw new ForbiddenException('Device token required');
    return this.openByBranch(auth.branchId);
  }

  async currentForBranch(branchId: string) {
    return this.openByBranch(branchId);
  }

  /** Panel: el encargado solo toca su sucursal. Caja: solo la sucursal del dispositivo. */
  private async checkBranch(auth: JwtPayload, branchId: string) {
    if (auth.typ === 'admin') {
      assertBranch(await loadAdminAccess(auth), branchId);
      return;
    }
    if (auth.branchId !== branchId) throw new ForbiddenException('Esta caja es de otra sucursal.');
  }

  async summaryForBranch(auth: JwtPayload, branchId: string) {
    await this.checkBranch(auth, branchId);
    const session = await this.openByBranch(branchId);
    if (!session) {
      const history = await this.history(branchId);
      return { session: null, summary: null, history, movements: [] };
    }
    const summary = await this.sessionSummary(session);
    const history = await this.history(branchId);
    const movements = await getTenantManager().find(CashMovement, {
      where: { sessionId: session.id },
      order: { createdAt: 'DESC' },
    });
    return { session, summary, history, movements };
  }

  async openForBranch(auth: JwtPayload, branchId: string, openingAmountCents: number) {
    if (!auth.userId) throw new ForbiddenException('Admin token required');
    await this.checkBranch(auth, branchId);
    const existing = await this.openByBranch(branchId);
    // Si la caja ya abrió el día sola al vender, "abrir" solo captura el fondo real.
    if (existing?.openedAutomatically) return this.applyOpeningAmount(existing, openingAmountCents);
    if (existing) throw new ConflictException('Esta sucursal ya tiene el día abierto');
    const manager = getTenantManager();
    const session = await manager.save(
      manager.create(CashRegisterSession, {
        organizationId: auth.organizationId,
        branchId,
        deviceId: null,
        openedByUserId: auth.userId,
        status: 'open',
        openingAmountCents,
        openedAt: new Date(),
      }),
    );
    this.events.emitCashChanged(branchId);
    return session;
  }

  async openFromDevice(auth: JwtPayload, openingAmountCents: number) {
    if (auth.typ !== 'cashier' || !auth.branchId || !auth.userId) {
      throw new ForbiddenException('Entra con tu PIN para abrir el día');
    }
    const existing = await this.openByBranch(auth.branchId);
    if (existing?.openedAutomatically) return this.applyOpeningAmount(existing, openingAmountCents);
    if (existing) return existing;
    return this.openForBranch(auth, auth.branchId, openingAmountCents);
  }

  /**
   * Corrige el fondo inicial del día abierto (se equivocaron o el día se abrió solo en $0).
   * Panel: cualquier día abierto de sus sucursales. Caja: el día de su sucursal.
   */
  async setOpeningAmount(auth: JwtPayload, sessionId: string | null, openingAmountCents: number) {
    let session: CashRegisterSession | null;
    if (sessionId) {
      session = await this.requireOpen(sessionId);
    } else {
      if (!auth.branchId) throw new ForbiddenException('Device token required');
      session = await this.openByBranch(auth.branchId);
      if (!session) return this.openFromDevice(auth, openingAmountCents);
    }
    await this.checkBranch(auth, session.branchId);
    return this.applyOpeningAmount(session, openingAmountCents);
  }

  private async applyOpeningAmount(session: CashRegisterSession, openingAmountCents: number) {
    session.openingAmountCents = openingAmountCents;
    session.openedAutomatically = false;
    await getTenantManager().save(session);
    this.events.emitCashChanged(session.branchId);
    return session;
  }

  /**
   * Devuelve el día abierto de la sucursal; si no hay, lo abre en ese momento con fondo $0.
   * Así nunca se bloquea una venta por no haber abierto caja. Es seguro con dos cajas a la vez:
   * el índice único (un día abierto por sucursal) hace que la segunda reutilice el de la primera.
   */
  async ensureOpenForSale(auth: JwtPayload): Promise<CashRegisterSession> {
    if (!auth.branchId || !auth.userId) throw new ForbiddenException('Device token required');
    const existing = await this.openByBranch(auth.branchId);
    if (existing) return existing;
    const manager = getTenantManager();
    const rows = (await manager.query(
      `INSERT INTO cash_register_sessions
         (organization_id, branch_id, device_id, opened_by_user_id, status, opening_amount_cents, opened_automatically, opened_at)
       VALUES ($1, $2, $3, $4, 'open', 0, true, now())
       ON CONFLICT (branch_id) WHERE status = 'open' DO NOTHING
       RETURNING id`,
      [auth.organizationId, auth.branchId, auth.deviceId ?? null, auth.userId],
    )) as Array<{ id: string }>;
    const session = await this.openByBranch(auth.branchId);
    if (!session) throw new ConflictException('No se pudo abrir el día. Reintenta.');
    if (rows.length > 0) this.events.emitCashChanged(auth.branchId);
    return session;
  }

  async addMovement(
    id: string,
    auth: JwtPayload,
    body: { type: 'deposit' | 'withdrawal' | 'expense'; amountCents: number; note?: string | null },
  ) {
    const session = await this.requireOpen(id);
    await this.checkBranch(auth, session.branchId);
    const manager = getTenantManager();
    const movement = await manager.save(
      manager.create(CashMovement, {
        organizationId: auth.organizationId,
        sessionId: session.id,
        type: body.type,
        amountCents: body.amountCents,
        note: body.note ?? null,
      }),
    );
    this.events.emitCashChanged(session.branchId);
    return movement;
  }

  /** Borra un movimiento capturado por error. Solo mientras el día sigue abierto. */
  async deleteMovement(auth: JwtPayload, id: string) {
    const manager = getTenantManager();
    const movement = await manager.findOne(CashMovement, { where: { id } });
    if (!movement) throw new NotFoundException('Movimiento no encontrado');
    const session = await this.requireOpen(movement.sessionId);
    await this.checkBranch(auth, session.branchId);
    await manager.delete(CashMovement, { id });
    this.events.emitCashChanged(session.branchId);
    return { ok: true };
  }

  async closeForBranch(id: string, auth: JwtPayload, declaredClosingCents: number) {
    const session = await this.requireOpen(id);
    await this.checkBranch(auth, session.branchId);
    const manager = getTenantManager();
    const open = await manager.find(Order, {
      where: { branchId: session.branchId, status: 'open' },
      order: { dailyNumber: 'ASC' },
    });
    if (open.length > 0) {
      const labels = open
        .slice(0, 6)
        .map((order) => (order.dailyNumber != null ? `#${order.dailyNumber}` : 'sin número'))
        .join(', ');
      throw new ConflictException(
        open.length === 1
          ? `Hay 1 cuenta abierta (${labels}). Cóbrala o anúlala en la caja antes de cerrar el día.`
          : `Hay ${open.length} cuentas abiertas (${labels}). Cóbralas o anúlalas en la caja antes de cerrar el día.`,
      );
    }
    const expected = await this.expectedClosing(session);
    session.status = 'closed';
    session.closedByUserId = auth.userId ?? null;
    session.closedAt = new Date();
    session.expectedClosingCents = expected;
    session.declaredClosingCents = declaredClosingCents;
    session.differenceCents = declaredClosingCents - expected;
    await manager.save(session);
    this.events.emitCashChanged(session.branchId);
    return session;
  }

  private async openByBranch(branchId: string) {
    const manager = getTenantManager();
    return manager.findOne(CashRegisterSession, {
      where: { branchId, status: 'open' },
    });
  }

  private async requireOpen(id: string) {
    const manager = getTenantManager();
    const session = await manager.findOne(CashRegisterSession, { where: { id } });
    if (!session) throw new NotFoundException('Session not found');
    if (session.status !== 'open') throw new BadRequestException('Ese día ya está cerrado.');
    return session;
  }

  private async history(branchId: string) {
    const manager = getTenantManager();
    return manager.find(CashRegisterSession, {
      where: { branchId, status: 'closed' },
      order: { openedAt: 'DESC' },
      take: 12,
    });
  }

  private async sessionSummary(session: CashRegisterSession) {
    const manager = getTenantManager();
    const sales = await manager.find(Sale, { where: { sessionId: session.id, status: 'paid' } });
    let cashSalesCents = 0;
    let transferSalesCents = 0;
    for (const sale of sales) {
      const payments = await manager.find(Payment, { where: { saleId: sale.id } });
      cashSalesCents += payments.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amountCents, 0);
      transferSalesCents += payments.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amountCents, 0);
    }
    const movements = await manager.find(CashMovement, { where: { sessionId: session.id } });
    const depositsCents = movements.filter((m) => m.type === 'deposit').reduce((s, m) => s + m.amountCents, 0);
    const withdrawalsCents = movements.filter((m) => m.type === 'withdrawal').reduce((s, m) => s + m.amountCents, 0);
    const expensesCents = movements.filter((m) => m.type === 'expense').reduce((s, m) => s + m.amountCents, 0);
    const openChecks = await manager.find(Order, {
      where: { branchId: session.branchId, status: 'open' },
      order: { dailyNumber: 'ASC' },
    });
    const expectedClosingCents =
      session.openingAmountCents + cashSalesCents + depositsCents - withdrawalsCents - expensesCents;
    return {
      salesCount: sales.length,
      cashSalesCents,
      transferSalesCents,
      depositsCents,
      withdrawalsCents,
      expensesCents,
      expectedClosingCents,
      openChecksCount: openChecks.length,
      openChecks: openChecks.map((order) => ({
        id: order.id,
        dailyNumber: order.dailyNumber,
        totalCents: order.totalCents,
      })),
    };
  }

  private async expectedClosing(session: CashRegisterSession) {
    const summary = await this.sessionSummary(session);
    return summary.expectedClosingCents;
  }
}
