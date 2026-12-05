'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from './api';

export type Branch = { id: string; name: string };
export type PanelRole = 'owner' | 'admin' | 'manager';
export type Organization = {
  id: string;
  name: string;
  businessType: string | null;
  simpleMode: boolean;
  /** Solo en Ajustes: la caja pide un nombre para cada cuenta. */
  askCheckName?: boolean;
};
export type Me = {
  userId: string;
  displayName: string;
  role: PanelRole;
  branchId: string | null;
  organization: Organization | null;
  /** Sucursales del negocio: con una sola se esconden los selectores de sucursal. */
  branchCount: number;
  /** Puede dar de alta negocios nuevos (permiso is_platform_admin del usuario). */
  isPlatformAdmin: boolean;
  /** Sistema: estás dentro de otra empresa (quién eres en realidad). */
  actingAs: { displayName: string; email: string } | null;
};

let meRequest: Promise<Me> | null = null;

/** Quién entró al panel. Se pide una vez y se comparte entre páginas. */
export function fetchMe(): Promise<Me> {
  meRequest ??= api('/auth/me')
    .then((data) => ({
      userId: data.user?.id ?? data.payload?.userId,
      displayName: data.user?.displayName ?? '',
      role: (data.user?.role ?? data.payload?.role) as PanelRole,
      branchId: data.user?.role === 'manager' ? (data.user?.branchId ?? null) : null,
      organization: data.organization ?? null,
      branchCount: Number(data.branchCount ?? 1),
      isPlatformAdmin: Boolean(data.isPlatformAdmin),
      actingAs: data.actingAs ?? null,
    }))
    .catch((err) => {
      meRequest = null;
      throw err;
    });
  return meRequest;
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let alive = true;
    fetchMe()
      .then((value) => alive && setMe(value))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return me;
}

/** Olvida los datos guardados (por ejemplo, después de cambiar los ajustes). */
export function refreshMe() {
  meRequest = null;
  return fetchMe();
}

/** Modo sencillo: menos menús para quien solo quiere vender y ver el día. */
export function isSimple(me: Me | null) {
  return me?.organization?.simpleMode ?? false;
}

/** Ve toda la empresa (dueño o admin) o solo una sucursal (encargado). */
export function isCompanyWide(me: Me | null) {
  return me?.role === 'owner' || me?.role === 'admin';
}

/**
 * Sucursales que el usuario puede ver y la elegida.
 * `allowAll` deja "" como "todas" (solo si ve más de una); si no, elige la primera.
 */
export function useBranches({ allowAll = false }: { allowAll?: boolean } = {}) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api('/admin/branches')
      .then((list: Branch[]) => {
        if (!alive) return;
        setBranches(list);
        setBranchId((current) => {
          if (current && list.some((b) => b.id === current)) return current;
          if (allowAll && list.length > 1) return '';
          return list[0]?.id ?? '';
        });
        setLoaded(true);
      })
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [allowAll]);

  return { branches, branchId, setBranchId, loaded, error };
}

/** Repite `task` cada `ms` mientras la pestaña está visible, y al volver a ella. */
export function useVisiblePolling(task: () => Promise<unknown> | void, ms: number, enabled = true) {
  const taskRef = useRef(task);
  useEffect(() => {
    taskRef.current = task;
  });
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      Promise.resolve(taskRef.current()).catch(() => undefined);
    };
    const timer = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ms, enabled]);
}
