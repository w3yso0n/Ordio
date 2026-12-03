'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui';

type Request = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: acción que no se deshace (anular, borrar). */
  tone?: 'danger' | 'primary';
  /** Solo aviso: un botón y nada que cancelar. */
  alertOnly?: boolean;
  resolve: (ok: boolean) => void;
};

let current: Request | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function close(ok: boolean) {
  const req = current;
  current = null;
  emit();
  req?.resolve(ok);
}

/**
 * Confirmación con el diseño del panel (en vez de `confirm()` del navegador).
 *   if (!(await askConfirm({ title: '¿Anular la cuenta #4?', confirmLabel: 'Anular', tone: 'danger' }))) return;
 */
export function askConfirm(options: Omit<Request, 'resolve'>): Promise<boolean> {
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { ...options, resolve };
    emit();
  });
}

/** Aviso con el diseño del panel (en vez de `alert()`). */
export function showNotice(title: string, message?: string) {
  return askConfirm({ title, message, alertOnly: true, confirmLabel: 'Entendido' });
}

/** Se monta una vez en el layout del panel. */
export function ConfirmHost() {
  const req = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );

  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [req]);

  if (!req) return null;
  const danger = req.tone === 'danger';

  return (
    <div className="fixed inset-0 z-70 flex items-end justify-center md:items-center" role="presentation">
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/40" onClick={() => close(false)} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative w-full max-w-sm rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl md:rounded-3xl"
      >
        <div
          className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full text-xl ${
            danger ? 'bg-danger/10 text-danger' : 'bg-brand-muted text-brand'
          }`}
          aria-hidden="true"
        >
          {danger ? '!' : 'i'}
        </div>
        <h2 id="confirm-title" className="text-lg font-semibold text-foreground">
          {req.title}
        </h2>
        {req.message ? <p className="mt-2 whitespace-pre-line text-sm text-muted">{req.message}</p> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          {req.alertOnly ? null : (
            <Button type="button" variant="secondary" className="h-12 md:h-10" onClick={() => close(false)}>
              {req.cancelLabel ?? 'Cancelar'}
            </Button>
          )}
          <button
            type="button"
            onClick={() => close(true)}
            className={`inline-flex h-12 items-center justify-center rounded-[10px] px-5 text-sm font-semibold text-white outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 md:h-10 ${
              danger ? 'bg-danger hover:bg-danger/90' : 'bg-brand hover:bg-brand-pressed'
            }`}
          >
            {req.confirmLabel ?? 'Aceptar'}
          </button>
        </div>
      </div>
    </div>
  );
}
