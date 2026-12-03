import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { Branch, Device, Organization, User } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import { JwtPayload } from './auth.types';
import { adminRefreshExpires, cashierRefreshExpires } from './session-length';
import { resolvePlatformAdmin } from './platform-admin';

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService) {}

  private accessExpires(typ: JwtPayload['typ']) {
    if (typ === 'admin') return process.env.JWT_ADMIN_ACCESS_EXPIRES ?? '30d';
    // El token corto se renueva solo con el refresh (60 días), incluso tras días sin red.
    return process.env.JWT_DEVICE_ACCESS_EXPIRES ?? '7d';
  }

  private tokens(payload: JwtPayload, refreshExpires: string) {
    const accessToken = this.jwt.sign(payload as object, {
      expiresIn: this.accessExpires(payload.typ) as never,
    });
    const refreshToken = this.jwt.sign({ ...payload, refresh: true } as object, {
      expiresIn: refreshExpires as never,
    });
    return { accessToken, refreshToken };
  }

  /**
   * Entrar al panel con el correo **o con el nombre del negocio** + contraseña.
   * Se prueba la contraseña contra cada usuario que coincide (dueño primero), así funciona aunque
   * el mismo correo exista en dos negocios o el negocio tenga varios usuarios del panel.
   */
  async adminLogin(identifier: string, password: string) {
    const manager = getTenantManager();
    const value = identifier.trim();
    const byEmail = value.includes('@');
    const rows = (await manager.query(
      byEmail
        ? `SELECT user_id, organization_id, password_hash, role, is_active FROM lookup_admins_by_email($1)`
        : `SELECT user_id, organization_id, password_hash, role, is_active FROM lookup_admins_by_business($1)`,
      [value],
    )) as Array<{ user_id: string; organization_id: string; password_hash: string | null; is_active: boolean }>;

    let row: (typeof rows)[number] | null = null;
    for (const candidate of rows) {
      if (candidate.password_hash && (await bcrypt.compare(password, candidate.password_hash))) {
        row = candidate;
        break;
      }
    }
    if (!row) {
      throw new UnauthorizedException(
        byEmail
          ? 'Correo o contraseña incorrectos.'
          : rows.length === 0
            ? 'No encontramos ese negocio. Revisa el nombre o entra con tu correo.'
            : 'Contraseña incorrecta.',
      );
    }
    if (!row.is_active) throw new UnauthorizedException('Tu usuario está desactivado. Pide acceso al dueño.');

    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [row.organization_id]);
    const user = await manager.findOneByOrFail(User, { id: row.user_id });
    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        role: user.role,
        organizationId: user.organizationId,
      },
      ...this.tokens(
        {
          sub: user.id,
          typ: 'admin',
          organizationId: user.organizationId,
          userId: user.id,
          role: user.role,
        },
        adminRefreshExpires(),
      ),
    };
  }

  /**
   * Sistema: el admin de plataforma entra a cualquier empresa con permisos de dueño.
   * La sesión guarda quién es en realidad (platformUserId) para poder cambiar de empresa o volver.
   * Si elige su propia empresa, vuelve a ser él mismo.
   */
  async enterBusiness(auth: JwtPayload, organizationId: string) {
    const admin = await resolvePlatformAdmin(auth);
    if (!admin) throw new ForbiddenException('Solo el administrador de la plataforma puede cambiar de empresa.');
    const manager = getTenantManager();
    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [organizationId]);
    const organization = await manager.findOneBy(Organization, { id: organizationId });
    if (!organization) throw new NotFoundException('Negocio no encontrado');

    if (organizationId === admin.organizationId) {
      const payload: JwtPayload = {
        sub: admin.userId,
        typ: 'admin',
        organizationId,
        userId: admin.userId,
        role: (await manager.findOneByOrFail(User, { id: admin.userId })).role,
      };
      return { organization: { id: organization.id, name: organization.name }, ...this.tokens(payload, adminRefreshExpires()) };
    }

    // Se opera como el dueño (o un admin si no hay dueño activo) para tener todos los permisos.
    const users = await manager.find(User, { where: { deletedAt: IsNull(), isActive: true }, order: { createdAt: 'ASC' } });
    const operator = users.find((u) => u.role === 'owner') ?? users.find((u) => u.role === 'admin');
    if (!operator) throw new NotFoundException('Este negocio no tiene dueño activo. Créale uno en Usuarios.');
    const payload: JwtPayload = {
      sub: operator.id,
      typ: 'admin',
      organizationId,
      userId: operator.id,
      role: operator.role,
      platformUserId: admin.userId,
      platformOrgId: admin.organizationId,
    };
    return { organization: { id: organization.id, name: organization.name }, ...this.tokens(payload, adminRefreshExpires()) };
  }

  async pairDevice(activationCode: string, name: string, platform: string) {
    const manager = getTenantManager();
    const rows = await manager.query(
      `SELECT branch_id, organization_id FROM lookup_branch_by_activation_code($1)`,
      [activationCode],
    );
    const row = rows[0];
    if (!row) throw new UnauthorizedException('Invalid activation code');

    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [row.organization_id]);
    const branch = await manager.findOneByOrFail(Branch, { id: row.branch_id });
    const device = manager.create(Device, {
      id: randomUUID(),
      organizationId: row.organization_id,
      branchId: branch.id,
      name,
      platform,
      pairedAt: new Date(),
      lastSeenAt: new Date(),
    });
    await manager.save(device);

    return {
      device: { id: device.id, branchId: branch.id, organizationId: branch.organizationId },
      branch: { id: branch.id, name: branch.name },
      ...this.tokens(
        {
          sub: device.id,
          typ: 'device',
          organizationId: branch.organizationId,
          branchId: branch.id,
          deviceId: device.id,
        },
        cashierRefreshExpires(),
      ),
    };
  }

  /**
   * Entrada sin PIN: con el dispositivo ya vinculado a la sucursal, la caja entra como el primer
   * cajero activo de esa sucursal. El PIN sigue existiendo (`pinLogin`) por si se vuelve a activar.
   */
  async deviceSession(devicePayload: JwtPayload) {
    if (devicePayload.typ !== 'device' && devicePayload.typ !== 'cashier') {
      throw new UnauthorizedException('Device token required');
    }
    if (!devicePayload.branchId) throw new UnauthorizedException('Device token required');
    const manager = getTenantManager();
    const user = await manager.findOne(User, {
      where: { branchId: devicePayload.branchId, role: 'cashier', isActive: true, deletedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    if (!user) {
      throw new BadRequestException('Esta sucursal no tiene cajeros. Crea uno en el panel, en Usuarios.');
    }
    if (devicePayload.deviceId) {
      await manager.update(Device, { id: devicePayload.deviceId }, { lastSeenAt: new Date() });
    }
    return {
      user: { id: user.id, displayName: user.displayName, role: user.role },
      ...this.tokens(
        {
          sub: user.id,
          typ: 'cashier',
          organizationId: user.organizationId,
          branchId: devicePayload.branchId,
          deviceId: devicePayload.deviceId,
          userId: user.id,
          role: user.role,
        },
        cashierRefreshExpires(),
      ),
    };
  }

  async pinLogin(devicePayload: JwtPayload, userId: string, pin: string) {
    if (devicePayload.typ !== 'device' && devicePayload.typ !== 'cashier') {
      throw new UnauthorizedException('Device token required');
    }
    const manager = getTenantManager();
    const user = await manager.findOne(User, { where: { id: userId, isActive: true } });
    if (!user?.pinHash || user.role !== 'cashier') {
      throw new UnauthorizedException('Invalid PIN');
    }
    if (user.branchId && devicePayload.branchId && user.branchId !== devicePayload.branchId) {
      throw new UnauthorizedException('Cashier not in this branch');
    }
    const ok = await bcrypt.compare(pin, user.pinHash);
    if (!ok) throw new UnauthorizedException('Invalid PIN');

    if (devicePayload.deviceId) {
      await manager.update(Device, { id: devicePayload.deviceId }, { lastSeenAt: new Date() });
    }

    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        role: user.role,
        pinHash: user.pinHash,
      },
      ...this.tokens(
        {
          sub: user.id,
          typ: 'cashier',
          organizationId: user.organizationId,
          branchId: devicePayload.branchId,
          deviceId: devicePayload.deviceId,
          userId: user.id,
          role: user.role,
        },
        cashierRefreshExpires(),
      ),
    };
  }

  async refresh(refreshToken: string) {
    let rest: JwtPayload;
    try {
      const payload = this.jwt.verify<JwtPayload & { refresh?: boolean; iat?: number; exp?: number }>(
        refreshToken,
      );
      if (!payload.refresh) throw new Error('not a refresh token');
      const { refresh: _r, iat: _i, exp: _e, ...claims } = payload;
      rest = claims;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (rest.typ === 'admin') {
      // Se relee el usuario: una baja o un cambio de rol aplica en la siguiente renovación.
      const manager = getTenantManager();
      await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [rest.organizationId]);
      const user = rest.userId ? await manager.findOneBy(User, { id: rest.userId }) : null;
      if (!user || !user.isActive || user.deletedAt || user.role === 'cashier') {
        throw new UnauthorizedException('Invalid refresh token');
      }
      rest = { ...rest, role: user.role };
      // Sesión de Sistema dentro de otra empresa: solo se renueva si sigue siendo admin de plataforma.
      if (rest.platformUserId && !(await resolvePlatformAdmin(rest))) {
        throw new UnauthorizedException('Invalid refresh token');
      }
    }
    const expires =
      rest.typ === 'admin'
        ? adminRefreshExpires()
        : cashierRefreshExpires();
    return this.tokens(rest, expires);
  }

  async me(payload: JwtPayload) {
    const manager = getTenantManager();
    if (payload.userId) {
      const found = await manager.findOneBy(User, { id: payload.userId });
      if (!found) return { payload, user: null };
      const { passwordHash: _p, pinHash: _h, ...user } = found;
      if (payload.typ !== 'admin') return { payload, user };
      // Panel: datos del negocio para decidir qué mostrar (modo sencillo, una o varias sucursales).
      const organization = await manager.findOneBy(Organization, { id: payload.organizationId });
      const branchCount = await manager.count(Branch);
      const platform = await resolvePlatformAdmin(payload);
      return {
        payload,
        user,
        organization: organization
          ? {
              id: organization.id,
              name: organization.name,
              businessType: organization.businessType,
              simpleMode: organization.simpleMode,
            }
          : null,
        branchCount,
        isPlatformAdmin: Boolean(platform),
        /** Sistema: estás dentro de otra empresa como admin de plataforma. */
        actingAs: platform && payload.platformUserId ? { displayName: platform.displayName, email: platform.email } : null,
      };
    }
    return { payload };
  }
}
