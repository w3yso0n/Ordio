import { API } from './host';
import { apiFetch, ensureAccessToken, saveSession } from './api';
import { parseCatalogSnapshot, saveCachedCatalog } from './catalog-cache';
import { saveCachedSession, saveDeviceContext } from './local-checks';
import { isNetworkError } from './network';

/**
 * Entra a la caja sin PIN: cambia el token del dispositivo por uno de cajero
 * y deja guardados catálogo y día abierto para poder vender sin red después.
 */
export async function enterWithoutPin(): Promise<void> {
  const token = await ensureAccessToken('device');
  if (!token) throw new Error('El dispositivo no está vinculado. Vuelve a activarlo con el código de sucursal.');

  let res: Response;
  try {
    res = await fetch(`${API}/auth/device/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err) {
    if (isNetworkError(err) || err instanceof TypeError) {
      throw new Error('La primera vez necesitas internet para entrar. Después la caja funciona sin red.');
    }
    throw err;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.accessToken) {
    const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
    if (res.status === 401) {
      throw new Error('Esta caja ya no está vinculada. Actívala de nuevo con el código de sucursal.');
    }
    throw new Error(typeof message === 'string' ? message : 'No se pudo entrar. Reintenta.');
  }

  await saveSession('cashier', { accessToken: data.accessToken, refreshToken: data.refreshToken });
  saveDeviceContext({ cashierUserId: data.user?.id, cashierName: data.user?.displayName });

  try {
    saveCachedCatalog(parseCatalogSnapshot(await apiFetch('/catalog/snapshot')));
    const session = await apiFetch('/cash/sessions/current');
    if (session?.id) {
      saveCachedSession({ id: session.id, branchId: session.branchId, openedByUserId: session.openedByUserId });
    }
  } catch {
    /* Catálogo y caja quedan los que ya se guardaron; se vende offline igual. */
  }
}
