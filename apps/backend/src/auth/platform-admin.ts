import { IsNull } from 'typeorm';
import { User } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import type { JwtPayload } from './auth.types';

export type PlatformAdmin = { userId: string; organizationId: string; email: string | null; displayName: string };

/**
 * Admin de plataforma detrás de esta sesión: él mismo, o el que entró a otra empresa desde Sistema
 * (`platformUserId`). Se relee siempre de la base: vale el permiso `users.is_platform_admin`.
 * Deja la sesión de la base en la empresa del token al terminar.
 */
export async function resolvePlatformAdmin(auth: JwtPayload): Promise<PlatformAdmin | null> {
  if (auth.typ !== 'admin') return null;
  const userId = auth.platformUserId ?? auth.userId;
  const orgId = auth.platformOrgId ?? auth.organizationId;
  if (!userId || !orgId) return null;
  const manager = getTenantManager();
  const switched = orgId !== auth.organizationId;
  if (switched) await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
  try {
    const user = await manager.findOne(User, { where: { id: userId, deletedAt: IsNull() } });
    if (!user?.isActive || !user.isPlatformAdmin || user.role === 'cashier') return null;
    return { userId: user.id, organizationId: user.organizationId, email: user.email, displayName: user.displayName };
  } finally {
    if (switched) await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [auth.organizationId]);
  }
}
