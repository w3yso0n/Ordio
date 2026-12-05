import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { BUSINESS_TYPES } from '@ordio/shared';
import * as bcrypt from 'bcryptjs';
import { randomInt, randomUUID } from 'crypto';
import { IsNull } from 'typeorm';
import { Branch, Category, Organization, User } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import type { JwtPayload } from '../auth/auth.types';
import { loadAdminAccess } from '../auth/admin-access';
import { resolvePlatformAdmin } from '../auth/platform-admin';

type CreateBusiness = {
  name: string;
  businessType?: string | null;
  ownerName: string;
  ownerEmail?: string | null;
  password: string;
  activationCode?: string | null;
  starterCategories?: boolean;
};

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

@Injectable()
export class BusinessService {
  /** Solo quien opera la plataforma (usuario con is_platform_admin) ve y administra todos los negocios. */
  async assertPlatformAdmin(auth: JwtPayload) {
    if (auth.typ !== 'admin' || !auth.userId) throw new UnauthorizedException('Admin token required');
    const admin = await resolvePlatformAdmin(auth);
    if (!admin) throw new ForbiddenException('Solo el administrador de la plataforma puede ver los negocios.');
    return admin;
  }

  /** Cambia la configuración de cualquier negocio desde Sistema (modo sencillo, nombre, giro). */
  async updateBusinessAsPlatform(
    auth: JwtPayload,
    organizationId: string,
    data: { name?: string; businessType?: string | null; simpleMode?: boolean },
  ) {
    await this.assertPlatformAdmin(auth);
    const manager = getTenantManager();
    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [organizationId]);
    try {
      const organization = await manager.findOneBy(Organization, { id: organizationId });
      if (!organization) throw new NotFoundException('Negocio no encontrado');
      if (data.name != null && data.name.trim() !== organization.name) {
        if (await this.nameTaken(data.name, organization.id)) throw new ConflictException('Ya existe otro negocio con ese nombre.');
        organization.name = data.name.trim();
      }
      if (data.businessType !== undefined) organization.businessType = data.businessType?.trim() || null;
      if (data.simpleMode !== undefined) organization.simpleMode = data.simpleMode;
      await manager.save(organization);
      return { id: organization.id, name: organization.name, businessType: organization.businessType, simpleMode: organization.simpleMode };
    } finally {
      await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [auth.organizationId]).catch(() => undefined);
    }
  }

  async listBusinesses(auth: JwtPayload) {
    const admin = await this.assertPlatformAdmin(auth);
    const rows = (await getTenantManager().query(`SELECT * FROM platform_list_businesses()`)) as Array<
      Record<string, unknown>
    >;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      businessType: row.business_type,
      simpleMode: row.simple_mode,
      createdAt: row.created_at,
      branchCount: Number(row.branch_count ?? 0),
      activationCodes: row.activation_codes ?? '',
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      salesCount: Number(row.sales_count ?? 0),
      lastSaleAt: row.last_sale_at,
      /** Empresa en la que estás ahora / la tuya propia. */
      isCurrent: row.id === auth.organizationId,
      isHome: row.id === admin.organizationId,
    }));
  }

  private async nameTaken(name: string, except: string | null) {
    const rows = (await getTenantManager().query(`SELECT business_name_taken($1, $2) AS taken`, [name, except])) as Array<{
      taken: boolean;
    }>;
    return Boolean(rows[0]?.taken);
  }

  private async codeTaken(code: string) {
    const rows = (await getTenantManager().query(`SELECT activation_code_taken($1) AS taken`, [code])) as Array<{
      taken: boolean;
    }>;
    return Boolean(rows[0]?.taken);
  }

  /**
   * Código corto y fácil de dictar con la palabra que distingue al negocio:
   * "Nevería La Luna" → LUNA, "Tacos El Indio" → INDIO; si ya existe, LUNA-42.
   */
  private async newActivationCode(name: string) {
    const generic = new Set([
      'la', 'el', 'los', 'las', 'de', 'del', 'y', 'the', 'and', 'don', 'dona',
      'tacos', 'taqueria', 'neveria', 'paleteria', 'helados', 'perfumeria', 'perfumes', 'cafeteria', 'cafe',
      'tienda', 'abarrotes', 'restaurante', 'fonda', 'cocina', 'antojitos', 'comida', 'mini', 'super',
    ]);
    const words = slugify(name).split('-').filter(Boolean);
    const distinctive = words.filter((word) => !generic.has(word) && word.length >= 3);
    let base = (distinctive.at(-1) ?? words.join('')).toUpperCase().slice(0, 10);
    if (base.length < 4) base = words.join('').toUpperCase().slice(0, 10);
    if (base.length < 4) base = `${base}CAJA`.slice(0, 8);
    if (!(await this.codeTaken(base))) return base;
    for (let i = 0; i < 30; i++) {
      const code = `${base}-${randomInt(10, 99)}`;
      if (!(await this.codeTaken(code))) return code;
    }
    return `${base}-${randomInt(1000, 9999)}`;
  }

  /**
   * Crea un negocio listo para vender: empresa, sucursal principal (con su código para la caja),
   * dueño con contraseña, usuario "Caja" para el teléfono y categorías de arranque según el giro.
   * Cada negocio queda aislado de los demás por RLS (organization_id).
   */
  async createBusiness(auth: JwtPayload, data: CreateBusiness) {
    await this.assertPlatformAdmin(auth);
    return this.createBusinessUnchecked(data, auth.organizationId);
  }

  /**
   * Alta sin revisar permisos: la usa `createBusiness` (ya validado) y el script de alta
   * por línea de comandos (que corre con acceso directo a la base).
   * `restoreOrgId`: negocio al que regresa la sesión al terminar (null = no regresa).
   */
  async createBusinessUnchecked(data: CreateBusiness, restoreOrgId: string | null) {
    if (await this.nameTaken(data.name, null)) {
      throw new ConflictException('Ya existe un negocio con ese nombre. Agrega la colonia o ciudad para distinguirlo.');
    }
    let activationCode = data.activationCode?.trim().toUpperCase() || null;
    if (activationCode && (await this.codeTaken(activationCode))) {
      throw new ConflictException('Ese código de caja ya lo usa otro negocio. Escribe otro o déjalo vacío.');
    }
    activationCode ??= await this.newActivationCode(data.name);

    const manager = getTenantManager();
    const organizationId = randomUUID();
    // A partir de aquí todo se escribe dentro del negocio nuevo (RLS).
    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [organizationId]);
    try {
      const organization = await manager.save(
        manager.create(Organization, {
          id: organizationId,
          name: data.name.trim(),
          slug: `${slugify(data.name) || 'negocio'}-${randomUUID().slice(0, 4)}`,
          businessType: data.businessType?.trim() || null,
          simpleMode: true,
        }),
      );
      const branch = await manager.save(
        manager.create(Branch, {
          organizationId,
          name: data.name.trim(),
          activationCode,
          address: null,
        }),
      );
      const owner = await manager.save(
        manager.create(User, {
          organizationId,
          branchId: null,
          role: 'owner',
          displayName: data.ownerName.trim(),
          email: data.ownerEmail?.trim().toLowerCase() || null,
          passwordHash: await bcrypt.hash(data.password, 10),
          pinHash: null,
          isActive: true,
        }),
      );
      // La caja entra sin PIN como el primer cajero de la sucursal.
      await manager.save(
        manager.create(User, {
          organizationId,
          branchId: branch.id,
          role: 'cashier',
          displayName: 'Caja',
          email: null,
          passwordHash: null,
          pinHash: null,
          isActive: true,
        }),
      );
      if (data.starterCategories !== false) {
        const preset = BUSINESS_TYPES.find((type) => type.id === data.businessType);
        const names = preset ? [...preset.categories] : ['General'];
        await manager.save(
          names.map((name, index) =>
            manager.create(Category, { organizationId, branchId: branch.id, name, sortOrder: index, isActive: true }),
          ),
        );
      }
      return {
        organization: { id: organization.id, name: organization.name, slug: organization.slug },
        branch: { id: branch.id, name: branch.name, activationCode: branch.activationCode },
        owner: { id: owner.id, displayName: owner.displayName, email: owner.email },
      };
    } finally {
      // Si algo falló la transacción ya está abortada; que no tape el error original.
      if (restoreOrgId) {
        await manager
          .query(`SELECT set_config('app.current_org_id', $1, true)`, [restoreOrgId])
          .catch(() => undefined);
      }
    }
  }

  /** Ajustes del negocio que ve el dueño (y el encargado, solo lectura de su sucursal). */
  async getSettings(auth: JwtPayload) {
    const access = await loadAdminAccess(auth);
    const manager = getTenantManager();
    const organization = await manager.findOneByOrFail(Organization, { id: auth.organizationId });
    const branches = await manager.find(Branch, { order: { createdAt: 'ASC' } });
    return {
      organization: {
        id: organization.id,
        name: organization.name,
        businessType: organization.businessType,
        simpleMode: organization.simpleMode,
        askCheckName: organization.askCheckName,
      },
      canEdit: access.role === 'owner' || access.role === 'admin',
      branches: branches
        .filter((branch) => !access.branchId || branch.id === access.branchId)
        .map((branch) => ({ id: branch.id, name: branch.name, activationCode: branch.activationCode })),
    };
  }

  async updateSettings(
    auth: JwtPayload,
    data: { name?: string; businessType?: string | null; simpleMode?: boolean; askCheckName?: boolean },
  ) {
    const access = await loadAdminAccess(auth);
    if (access.role === 'manager') throw new ForbiddenException('Solo el dueño puede cambiar los ajustes.');
    const manager = getTenantManager();
    const organization = await manager.findOneByOrFail(Organization, { id: auth.organizationId });
    if (data.name != null && data.name.trim() !== organization.name) {
      if (await this.nameTaken(data.name, organization.id)) {
        throw new ConflictException('Ya existe otro negocio con ese nombre.');
      }
      organization.name = data.name.trim();
    }
    if (data.businessType !== undefined) organization.businessType = data.businessType?.trim() || null;
    if (data.simpleMode !== undefined) organization.simpleMode = data.simpleMode;
    if (data.askCheckName !== undefined) organization.askCheckName = data.askCheckName;
    await manager.save(organization);
    return this.getSettings(auth);
  }

  async changePassword(auth: JwtPayload, currentPassword: string, newPassword: string) {
    if (!auth.userId) throw new UnauthorizedException('Admin token required');
    const manager = getTenantManager();
    const user = await manager.findOneByOrFail(User, { id: auth.userId });
    if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new BadRequestException('La contraseña actual no es correcta.');
    }
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await manager.save(user);
    return { ok: true };
  }
}
