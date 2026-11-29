import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { User } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import type { JwtPayload } from './auth.types';

/**
 * Quién es el usuario del panel y qué sucursales puede ver.
 * Siempre se lee de la base (no del token) para que un cambio de rol o una baja aplique al instante.
 * La empresa ya la limita RLS; esto limita la sucursal.
 */
export type AdminAccess = {
  userId: string;
  role: 'owner' | 'admin' | 'manager';
  /** null = toda la empresa. Con valor = encargado de esa sucursal. */
  branchId: string | null;
};

export async function loadAdminAccess(auth: JwtPayload): Promise<AdminAccess> {
  if (!auth.userId) throw new UnauthorizedException('Admin token required');
  const user = await getTenantManager().findOne(User, { where: { id: auth.userId, deletedAt: IsNull() } });
  if (!user || !user.isActive) throw new UnauthorizedException('Tu usuario ya no tiene acceso al panel.');
  if (user.role === 'owner' || user.role === 'admin') {
    return { userId: user.id, role: user.role, branchId: null };
  }
  if (user.role === 'manager') {
    if (!user.branchId) {
      throw new ForbiddenException('No tienes sucursal asignada. Pide al dueño que te asigne una en Usuarios.');
    }
    return { userId: user.id, role: 'manager', branchId: user.branchId };
  }
  throw new ForbiddenException('Tu usuario no tiene acceso al panel.');
}

/**
 * Sucursal efectiva de una consulta. El encargado siempre queda en la suya;
 * quien ve toda la empresa usa la que pidió, o `undefined` = todas.
 */
export function scopeBranch(access: AdminAccess, requested?: string | null): string | undefined {
  if (access.branchId) {
    if (requested && requested !== access.branchId) {
      throw new ForbiddenException('Solo puedes ver tu sucursal.');
    }
    return access.branchId;
  }
  return requested || undefined;
}

/** Lanza 403 si el encargado intenta tocar otra sucursal. */
export function assertBranch(access: AdminAccess, branchId: string) {
  if (access.branchId && access.branchId !== branchId) {
    throw new ForbiddenException('Solo puedes ver tu sucursal.');
  }
}
