import { IsNull } from 'typeorm';
import { User } from '../entities';
import { getTenantManager } from '../tenant/tenant-context';
import type { JwtPayload } from './auth.types';
import { platformAdminEmails } from './session-length';

export type PlatformAdmin = { userId: string; organizationId: string; email: string; displayName: string };

/**
 * Admin de plataforma detrás de esta sesión: él mismo, o el que entró a otra empresa desde Sistema
 * (`platformUserId`). Se relee siempre de la base y se valida contra PLATFORM_ADMIN_EMAILS.
 * Deja la sesión de la base en la empresa del token al terminar.
 */
export async function resolvePlatformAdmin(auth: JwtPayload): Promise<PlatformAdmin | null> {
  if (auth.typ !== 'admin') return null;
  const allowed = platformAdminEmails();
  if (allowed.length === 0) return null;
  const userId = auth.platformUserId ?? auth.userId;
  const orgId = auth.platformOrgId ?? auth.organizationId;
  if (!userId || !orgId) return null;
  const manager = getTenantManager();
  const switched = orgId !== auth.organizationId;
  if (switched) await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
  try {
    const user = await manager.findOne(User, { where: { id: userId, deletedAt: IsNull() } });
    const email = user?.email?.toLowerCase();
    if (!user?.isActive || !email || !allowed.includes(email)) return null;
    return { userId: user.id, organizationId: user.organizationId, email, displayName: user.displayName };
  } finally {
    if (switched) await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [auth.organizationId]);
  }
}
