'use client';

import { useEffect, useState } from 'react';
import type { Me } from '@/lib/hooks';
import { showNotice } from '@/components/confirm-dialog';
import { enterBusiness, listBusinesses, type Business } from '@/lib/platform';

/** Negocios de la plataforma (solo si eres admin de plataforma). */
export function useBusinessList(enabled: boolean) {
  const [list, setList] = useState<Business[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    listBusinesses()
      .then((rows) => alive && setList(rows))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return list;
}

/** Selector de empresa para el admin de plataforma: cambia de una a otra con un toque. */
export function CompanySwitcher({ me, list }: { me: Me; list: Business[] | null }) {
  const [busy, setBusy] = useState(false);
  const current = list?.find((b) => b.isCurrent);
  return (
    <label className="block">
      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Empresa</span>
      <select
        className="mt-1 h-10 w-full min-w-0 rounded-[10px] border border-border bg-surface px-2 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:opacity-60"
        value={current?.id ?? ''}
        disabled={busy || !list}
        onChange={(e) => {
          if (!e.target.value || e.target.value === current?.id) return;
          setBusy(true);
          void enterBusiness(e.target.value).catch((err: Error) => {
            setBusy(false);
            void showNotice('No se pudo cambiar de empresa', err.message);
          });
        }}
      >
        {!list ? <option value="">{me.organization?.name ?? 'Cargando…'}</option> : null}
        {list?.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {b.isHome ? ' (tuya)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Aviso fijo cuando estás dentro de otra empresa desde Sistema. */
export function ActingBanner({ me, list }: { me: Me; list: Business[] | null }) {
  const [busy, setBusy] = useState(false);
  if (!me.actingAs) return null;
  const home = list?.find((b) => b.isHome);
  return (
    <div className="mb-4 flex flex-col gap-2 rounded-xl border border-brand/30 bg-brand-muted px-4 py-3 text-sm md:flex-row md:items-center md:justify-between">
      <span>
        <b>Modo Sistema:</b> estás administrando <b>{me.organization?.name}</b> con permisos de dueño.
      </span>
      <div className="flex shrink-0 gap-2">
        <a href="/platform" className="inline-flex min-h-9 items-center rounded-lg px-3 font-semibold text-brand hover:bg-white/60">
          Ver empresas
        </a>
        {home ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void enterBusiness(home.id, '/platform').catch(() => setBusy(false));
            }}
            className="inline-flex min-h-9 items-center rounded-lg bg-brand px-3 font-semibold text-white disabled:opacity-60"
          >
            Volver a {home.name}
          </button>
        ) : null}
      </div>
    </div>
  );
}
