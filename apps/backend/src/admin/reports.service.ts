import { BadRequestException, Injectable } from '@nestjs/common';
import { DEFAULT_TIME_ZONE, zonedMidnight, zonedParts, zonedStartOfDay, zonedStartOfMonth } from '@ordio/shared';
import { Branch, Organization } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import type { JwtPayload } from '../auth/auth.types';
import { loadAdminAccess, scopeBranch } from '../auth/admin-access';

export type SalesFilters = {
  from?: string;
  to?: string;
  branchId?: string;
  method?: 'cash' | 'transfer';
  status?: 'paid' | 'voided';
  cashierId?: string;
  q?: string;
  page?: number;
  pageSize?: number;
};

type Money = { count: number; totalCents: number; cashCents: number; transferCents: number };

const EXPORT_LIMIT = 50_000;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** El método de pago de la venta. `card` es el nombre viejo de transferencia. */
const PAYMENT_JOIN = `
  LEFT JOIN LATERAL (
    SELECT CASE WHEN p.method::text = 'card' THEN 'transfer' ELSE p.method::text END AS method
    FROM payments p WHERE p.sale_id = s.id
    ORDER BY p.created_at DESC LIMIT 1
  ) pay ON true`;

function csvCell(value: unknown) {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csv(rows: unknown[][]) {
  // BOM para que Excel abra bien los acentos.
  return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function pesos(cents: number) {
  return (cents / 100).toFixed(2);
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

@Injectable()
export class ReportsService {
  private async timeZone(organizationId: string) {
    const org = await getTenantManager().findOne(Organization, { where: { id: organizationId } });
    return org?.timezone || DEFAULT_TIME_ZONE;
  }

  private async branchesInScope(branchId: string | undefined) {
    const manager = getTenantManager();
    const list = await manager.find(Branch, { order: { name: 'ASC' } });
    return branchId ? list.filter((b) => b.id === branchId) : list;
  }

  /** Rango [inicio, fin) en UTC a partir de días locales `YYYY-MM-DD`. Por defecto, los últimos 30 días. */
  private range(filters: SalesFilters, tz: string) {
    const today = zonedParts(new Date(), tz);
    const parse = (value: string | undefined, fallback: [number, number, number]) => {
      if (!value) return fallback;
      const m = DAY_RE.exec(value);
      const [y, mo, d] = [Number(m?.[1]), Number(m?.[2]), Number(m?.[3])];
      const check = new Date(Date.UTC(y, mo - 1, d));
      if (!m || check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
        throw new BadRequestException(`La fecha ${value} no existe. Usa AAAA-MM-DD.`);
      }
      return [y, mo, d] as [number, number, number];
    };
    const to = parse(filters.to, [today.year, today.month, today.day]);
    const fromDefault = new Date(Date.UTC(to[0], to[1] - 1, to[2] - 29));
    const from = parse(filters.from, [
      fromDefault.getUTCFullYear(),
      fromDefault.getUTCMonth() + 1,
      fromDefault.getUTCDate(),
    ]);
    const start = zonedMidnight(from[0], from[1], from[2], tz);
    const end = zonedMidnight(to[0], to[1], to[2] + 1, tz);
    if (end <= start) throw new BadRequestException('La fecha final debe ser igual o posterior a la inicial.');
    return {
      start,
      end,
      from: `${from[0]}-${pad(from[1])}-${pad(from[2])}`,
      to: `${to[0]}-${pad(to[1])}-${pad(to[2])}`,
    };
  }

  /** WHERE común para la lista, los totales y la exportación. */
  private async salesWhere(auth: JwtPayload, filters: SalesFilters) {
    const access = await loadAdminAccess(auth);
    const branchId = scopeBranch(access, filters.branchId);
    const tz = await this.timeZone(auth.organizationId);
    const range = this.range(filters, tz);
    const params: unknown[] = [range.start, range.end];
    const where = ['s.created_at >= $1', 's.created_at < $2'];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (branchId) add('o.branch_id = ?', branchId);
    if (filters.status) add('s.status::text = ?', filters.status);
    if (filters.method) add('pay.method = ?', filters.method);
    if (filters.cashierId) add('o.cashier_user_id = ?', filters.cashierId);
    if (filters.q?.trim()) {
      add(
        'EXISTS (SELECT 1 FROM sale_items si WHERE si.sale_id = s.id AND si.qty > 0 AND si.name_snapshot ILIKE ?)',
        `%${filters.q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`,
      );
    }
    return { tz, range, branchId, params, where: where.join(' AND ') };
  }

  private salesFrom() {
    return `
      FROM sales s
      JOIN orders o ON o.id = s.order_id
      JOIN branches b ON b.id = o.branch_id
      LEFT JOIN users u ON u.id = o.cashier_user_id
      ${PAYMENT_JOIN}`;
  }

  private async salesRows(where: string, params: unknown[], limit: number, offset: number) {
    const manager = getTenantManager();
    const rows: Array<{
      id: string;
      createdAt: Date;
      status: string;
      totalCents: number;
      dailyNumber: number | null;
      tableLabel: string | null;
      branchId: string;
      branchName: string;
      cashierId: string | null;
      cashierName: string | null;
      paymentMethod: 'cash' | 'transfer' | null;
    }> = await manager.query(
      `SELECT s.id, s.created_at AS "createdAt", s.status, s.total_cents AS "totalCents",
              o.daily_number AS "dailyNumber", o.table_label AS "tableLabel",
              b.id AS "branchId", b.name AS "branchName",
              u.id AS "cashierId", u.display_name AS "cashierName",
              pay.method AS "paymentMethod"
       ${this.salesFrom()}
       WHERE ${where}
       ORDER BY s.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    if (rows.length === 0) return [];
    const items: Array<{
      id: string;
      saleId: string;
      name: string;
      qty: number;
      unitPriceCents: number;
      lineTotalCents: number;
      note: string | null;
    }> = await manager.query(
      `SELECT id, sale_id AS "saleId", name_snapshot AS name, qty, unit_price_cents AS "unitPriceCents",
              line_total_cents AS "lineTotalCents", note
       FROM sale_items WHERE sale_id = ANY($1) AND qty > 0 ORDER BY created_at ASC`,
      [rows.map((row) => row.id)],
    );
    const bySale = new Map<string, typeof items>();
    for (const item of items) {
      const list = bySale.get(item.saleId) ?? [];
      list.push(item);
      bySale.set(item.saleId, list);
    }
    return rows.map((row) => {
      const saleItems = bySale.get(row.id) ?? [];
      return {
        ...row,
        itemCount: saleItems.reduce((sum, item) => sum + item.qty, 0),
        items: saleItems.map(({ saleId: _saleId, ...item }) => item),
      };
    });
  }

  async sales(auth: JwtPayload, filters: SalesFilters) {
    const { range, params, where, branchId } = await this.salesWhere(auth, filters);
    const pageSize = Math.min(Math.max(filters.pageSize ?? 50, 1), 200);
    const page = Math.max(filters.page ?? 1, 1);
    const manager = getTenantManager();
    const [totals] = await manager.query(
      `SELECT COUNT(*)::int AS "count",
              COUNT(*) FILTER (WHERE s.status = 'paid')::int AS "paidCount",
              COALESCE(SUM(s.total_cents) FILTER (WHERE s.status = 'paid'), 0)::bigint AS "totalCents",
              COALESCE(SUM(s.total_cents) FILTER (WHERE s.status = 'paid' AND pay.method = 'cash'), 0)::bigint AS "cashCents",
              COALESCE(SUM(s.total_cents) FILTER (WHERE s.status = 'paid' AND pay.method = 'transfer'), 0)::bigint AS "transferCents"
       ${this.salesFrom()}
       WHERE ${where}`,
      params,
    );
    const rows = await this.salesRows(where, params, pageSize, (page - 1) * pageSize);
    const count = Number(totals?.count ?? 0);
    const paidCount = Number(totals?.paidCount ?? 0);
    const totalCents = Number(totals?.totalCents ?? 0);
    return {
      rows,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(count / pageSize)),
      range: { from: range.from, to: range.to },
      branchId: branchId ?? null,
      totals: {
        count,
        paidCount,
        totalCents,
        cashCents: Number(totals?.cashCents ?? 0),
        transferCents: Number(totals?.transferCents ?? 0),
        averageCents: paidCount ? Math.round(totalCents / paidCount) : 0,
      },
    };
  }

  /** Sucursales y cajeros que el usuario puede usar como filtro. */
  async salesFilterOptions(auth: JwtPayload) {
    const access = await loadAdminAccess(auth);
    const branches = await this.branchesInScope(access.branchId ?? undefined);
    const params: unknown[] = [];
    let sql = `SELECT id, display_name AS "displayName", branch_id AS "branchId"
               FROM users WHERE role::text = 'cashier'`;
    if (access.branchId) {
      params.push(access.branchId);
      sql += ` AND branch_id = $1`;
    }
    sql += ` ORDER BY display_name ASC`;
    const cashiers = await getTenantManager().query(sql, params);
    return {
      branches: branches.map((b) => ({ id: b.id, name: b.name })),
      cashiers,
      lockedBranchId: access.branchId,
    };
  }

  /** CSV con los mismos filtros que la lista. `level=items` da una fila por producto vendido. */
  async salesCsv(auth: JwtPayload, filters: SalesFilters, level: 'tickets' | 'items') {
    const { tz, range, params, where } = await this.salesWhere(auth, filters);
    const rows = await this.salesRows(where, params, EXPORT_LIMIT, 0);
    const when = (date: Date) => {
      const p = zonedParts(new Date(date), tz);
      return [`${p.year}-${pad(p.month)}-${pad(p.day)}`, `${pad(p.hour)}:${pad(p.minute)}`];
    };
    const method = (m: string | null) => (m === 'cash' ? 'Efectivo' : m === 'transfer' ? 'Transferencia' : '');
    const status = (s: string) => (s === 'paid' ? 'Pagado' : s === 'voided' ? 'Anulado' : s);
    const table: unknown[][] = [];
    if (level === 'items') {
      table.push([
        'Fecha', 'Hora', 'Sucursal', 'Cuenta', 'Cajero', 'Pago', 'Estado',
        'Producto', 'Cantidad', 'Precio unitario', 'Importe', 'Nota', 'ID venta',
      ]);
      for (const row of rows) {
        const [d, t] = when(row.createdAt);
        for (const item of row.items) {
          table.push([
            d, t, row.branchName, row.dailyNumber ?? '', row.cashierName ?? '', method(row.paymentMethod),
            status(row.status), item.name, item.qty, pesos(item.unitPriceCents), pesos(item.lineTotalCents),
            item.note ?? '', row.id,
          ]);
        }
      }
    } else {
      table.push([
        'Fecha', 'Hora', 'Sucursal', 'Cuenta', 'Mesa', 'Cajero', 'Pago', 'Estado',
        'Artículos', 'Total', 'Productos', 'ID venta',
      ]);
      for (const row of rows) {
        const [d, t] = when(row.createdAt);
        table.push([
          d, t, row.branchName, row.dailyNumber ?? '', row.tableLabel ?? '', row.cashierName ?? '',
          method(row.paymentMethod), status(row.status), row.itemCount, pesos(row.totalCents),
          row.items.map((item) => `${item.qty}x ${item.name}`).join('; '), row.id,
        ]);
      }
    }
    return {
      filename: `ventas-${level === 'items' ? 'productos-' : ''}${range.from}_a_${range.to}.csv`,
      body: csv(table),
      truncated: rows.length >= EXPORT_LIMIT,
    };
  }

  async dashboard(auth: JwtPayload, requestedBranchId?: string) {
    const access = await loadAdminAccess(auth);
    const branchId = scopeBranch(access, requestedBranchId);
    const tz = await this.timeZone(auth.organizationId);
    const now = new Date();
    const start = zonedStartOfDay(now, tz);
    const monthStart = zonedStartOfMonth(now, tz);
    const { year, month } = zonedParts(now, tz);
    const manager = getTenantManager();

    const params: unknown[] = [monthStart, start];
    let branchSql = '';
    if (branchId) {
      params.push(branchId);
      branchSql = 'AND o.branch_id = $3';
    }

    const [perBranch, byHourRows, branches] = await Promise.all([
      manager.query(
        `SELECT o.branch_id AS "branchId",
                COUNT(*) FILTER (WHERE s.created_at >= $2)::int AS "todayCount",
                COALESCE(SUM(s.total_cents) FILTER (WHERE s.created_at >= $2), 0)::bigint AS "todayCents",
                COALESCE(SUM(s.total_cents) FILTER (WHERE s.created_at >= $2 AND pay.method = 'cash'), 0)::bigint AS "todayCash",
                COALESCE(SUM(s.total_cents) FILTER (WHERE s.created_at >= $2 AND pay.method = 'transfer'), 0)::bigint AS "todayTransfer",
                COUNT(*)::int AS "monthCount",
                COALESCE(SUM(s.total_cents), 0)::bigint AS "monthCents",
                COALESCE(SUM(s.total_cents) FILTER (WHERE pay.method = 'cash'), 0)::bigint AS "monthCash",
                COALESCE(SUM(s.total_cents) FILTER (WHERE pay.method = 'transfer'), 0)::bigint AS "monthTransfer"
         FROM sales s
         JOIN orders o ON o.id = s.order_id
         ${PAYMENT_JOIN}
         WHERE s.status = 'paid' AND s.created_at >= $1 ${branchSql}
         GROUP BY o.branch_id`,
        params,
      ),
      manager.query(
        `SELECT EXTRACT(HOUR FROM s.created_at AT TIME ZONE $2)::int AS hour,
                COUNT(*)::int AS count, COALESCE(SUM(s.total_cents), 0)::bigint AS "totalCents"
         FROM sales s JOIN orders o ON o.id = s.order_id
         WHERE s.status = 'paid' AND s.created_at >= $1 ${branchId ? 'AND o.branch_id = $3' : ''}
         GROUP BY 1`,
        branchId ? [start, tz, branchId] : [start, tz],
      ),
      this.branchesInScope(branchId),
    ]);

    const zero = (): Money => ({ count: 0, totalCents: 0, cashCents: 0, transferCents: 0 });
    const today = zero();
    const monthTotals = zero();
    const statsByBranch = new Map<string, { today: Money; month: Money }>();
    for (const row of perBranch) {
      const t = {
        count: Number(row.todayCount),
        totalCents: Number(row.todayCents),
        cashCents: Number(row.todayCash),
        transferCents: Number(row.todayTransfer),
      };
      const m = {
        count: Number(row.monthCount),
        totalCents: Number(row.monthCents),
        cashCents: Number(row.monthCash),
        transferCents: Number(row.monthTransfer),
      };
      statsByBranch.set(row.branchId, { today: t, month: m });
      for (const key of Object.keys(today) as Array<keyof Money>) {
        today[key] += t[key];
        monthTotals[key] += m[key];
      }
    }

    const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, totalCents: 0, count: 0 }));
    for (const row of byHourRows) {
      byHour[row.hour] = { hour: row.hour, count: Number(row.count), totalCents: Number(row.totalCents) };
    }

    // Los suministros son gasto de la empresa, no de una sucursal: solo cuentan en la vista de toda la empresa.
    let supplies: { suppliesCents: number; profitCents: number; items: Array<{ id: string; name: string; amountCents: number }> } | null =
      null;
    if (!branchId) {
      const items: Array<{ id: string; name: string; amountCents: string | number }> = await manager.query(
        `SELECT s.id, s.name, e.amount_cents AS "amountCents"
         FROM supply_expenses e
         JOIN supplies s ON s.id = e.supply_id
         WHERE e.year = $1 AND e.month = $2 AND s.deleted_at IS NULL AND e.amount_cents > 0
         ORDER BY e.amount_cents DESC, s.name ASC`,
        [year, month],
      );
      const list = items.map((row) => ({ id: row.id, name: row.name, amountCents: Number(row.amountCents) }));
      const suppliesCents = list.reduce((sum, row) => sum + row.amountCents, 0);
      supplies = { suppliesCents, profitCents: monthTotals.totalCents - suppliesCents, items: list };
    }

    return {
      date: start.toISOString(),
      timeZone: tz,
      branchId: branchId ?? null,
      lockedBranchId: access.branchId,
      branches: branches.map((b) => ({ id: b.id, name: b.name })),
      today,
      byHour,
      month: { start: monthStart.toISOString(), ...monthTotals },
      supplies,
      byBranch: branches.map((b) => ({
        branchId: b.id,
        name: b.name,
        ...(statsByBranch.get(b.id) ?? { today: zero(), month: zero() }),
      })),
    };
  }
}
