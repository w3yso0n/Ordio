'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

/**
 * Dirección de la Caja web. En producción la sirve este mismo panel en /caja (scripts/build-caja.mjs).
 * En desarrollo: Expo web local en la raíz (`pnpm dev:mobile` → w); la subruta /caja solo aplica al exportar.
 */
export const CAJA_URL = /localhost|127\.0\.0\.1/.test(API) ? 'http://localhost:8081' : '/caja';

type BranchCode = { id: string; name: string; activationCode: string | null };

function goToCaja(code: string) {
  if (!CAJA_URL) return;
  window.location.assign(`${CAJA_URL}/?code=${encodeURIComponent(code)}`);
}

/**
 * Cambia entre administrar (este panel) y vender (la Caja).
 * La Caja abre ya vinculada al negocio con su código; si hay varias sucursales, pregunta cuál.
 */
export function useSellMode() {
  const [choices, setChoices] = useState<BranchCode[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    if (!CAJA_URL || busy) return;
    setError('');
    setBusy(true);
    try {
      const data: { branches: BranchCode[] } = await api('/admin/settings');
      const usable = data.branches.filter((b) => b.activationCode);
      if (usable.length === 1) goToCaja(usable[0].activationCode!);
      else if (usable.length > 1) setChoices(usable);
      else setError('Este negocio no tiene código de caja todavía.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const picker =
    choices || error ? (
      <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
        <button
          type="button"
          aria-label="Cerrar"
          className="absolute inset-0 bg-black/40"
          onClick={() => {
            setChoices(null);
            setError('');
          }}
        />
        <div className="relative w-full max-w-sm rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl md:rounded-3xl">
          {error ? (
            <p className="text-sm text-danger">{error}</p>
          ) : (
            <>
              <h2 className="text-lg font-semibold">¿En qué sucursal vas a vender?</h2>
              <ul className="mt-4 grid gap-2">
                {choices?.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => goToCaja(b.activationCode!)}
                      className="flex min-h-14 w-full items-center justify-between rounded-xl border border-border px-4 text-left font-semibold hover:bg-surface-secondary"
                    >
                      {b.name}
                      <span className="font-mono text-xs text-muted">{b.activationCode}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    ) : null;

  return { available: Boolean(CAJA_URL), start, busy, picker };
}

/** Selector de dos modos para el menú: Administrar (activo) | Vender. */
export function ModeSwitch({ onSell, busy }: { onSell: () => void; busy: boolean }) {
  return (
    <div className="grid grid-cols-2 rounded-xl bg-surface-secondary p-1 text-sm font-semibold" role="group" aria-label="Modo">
      <span className="flex min-h-10 items-center justify-center rounded-lg bg-surface text-foreground shadow-sm">
        Administrar
      </span>
      <button
        type="button"
        onClick={onSell}
        disabled={busy}
        className="flex min-h-10 items-center justify-center rounded-lg text-muted transition-colors hover:text-brand disabled:opacity-50"
      >
        {busy ? 'Abriendo…' : 'Vender'}
      </button>
    </div>
  );
}
