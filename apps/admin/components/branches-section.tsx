'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { showBlocked } from '@/lib/blocked';
import { Alert, Button, Field, Input } from '@/components/ui';
import { askConfirm } from '@/components/confirm-dialog';

type BranchCode = { id: string; name: string; activationCode: string | null };
type Branch = BranchCode & { address: string | null; deleteBlockedReason?: string | null };
type Draft = { id: string | null; name: string; activationCode: string; address: string };

const emptyDraft: Draft = { id: null, name: '', activationCode: '', address: '' };

function CopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Sin permiso de portapapeles: el código igual está a la vista. */
    }
  }
  return (
    <Button type="button" variant="secondary" onClick={() => void copy()}>
      {copied ? 'Copiado ✓' : 'Copiar'}
    </Button>
  );
}

function BranchForm({
  draft,
  setDraft,
  onSubmit,
  onCancel,
  busy,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-xl border border-brand/30 bg-brand-muted/40 p-4 md:grid-cols-2">
      <Field label="Nombre">
        <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ej. Centro" required autoFocus />
      </Field>
      <Field label="Código de la caja">
        <Input
          value={draft.activationCode}
          onChange={(e) => setDraft({ ...draft, activationCode: e.target.value.toUpperCase() })}
          placeholder="Se genera solo"
          autoCapitalize="characters"
          className="font-mono uppercase"
        />
      </Field>
      <Field label="Dirección (opcional)">
        <Input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit" disabled={busy}>
          {draft.id ? 'Guardar' : 'Agregar'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/**
 * Sucursales y su código para la caja, dentro de Ajustes.
 * Quien administra la empresa las agrega, edita y borra aquí; el encargado solo ve su código.
 */
export function BranchesSection({
  codes,
  canManage,
  onChanged,
}: {
  /** Lo que ya trae Ajustes (sirve para el encargado, que no administra sucursales). */
  codes: BranchCode[];
  canManage: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (canManage) setBranches(await api('/admin/branches'));
  }, [canManage]);

  useEffect(() => {
    Promise.resolve()
      .then(load)
      .catch((err: Error) => setError(err.message));
  }, [load]);

  const rows: Branch[] = branches ?? codes.map((c) => ({ ...c, address: null }));
  const several = rows.length > 1;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setError('');
    setBusy(true);
    try {
      const body = { name: draft.name.trim(), activationCode: draft.activationCode.trim() || undefined, address: draft.address.trim() || null };
      if (draft.id) await api(`/admin/branches/${draft.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/admin/branches', { method: 'POST', body: JSON.stringify(body) });
      setDraft(null);
      await load();
      await onChanged();
    } catch (err) {
      showBlocked((err as Error).message, setError);
    } finally {
      setBusy(false);
    }
  }

  async function remove(b: Branch) {
    if (b.deleteBlockedReason) return showBlocked(b.deleteBlockedReason, setError);
    const ok = await askConfirm({
      title: `¿Borrar la sucursal «${b.name}»?`,
      message: 'Solo se puede si no tiene productos, cajas vinculadas ni ventas.',
      confirmLabel: 'Borrar',
      tone: 'danger',
    });
    if (!ok) return;
    setError('');
    setBusy(true);
    try {
      await api(`/admin/branches/${b.id}`, { method: 'DELETE' });
      await load();
      await onChanged();
    } catch (err) {
      showBlocked((err as Error).message, setError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-foreground md:text-base">{several ? 'Sucursales y código de caja' : 'Código para la caja'}</h2>
        <p className="mt-1 text-sm text-muted">
          {several
            ? 'Cada sucursal tiene su código. En el celular abre la Caja y escríbelo para empezar a vender.'
            : 'En el celular abre la Caja y escribe este código para empezar a vender. Puedes usarlo en varios teléfonos.'}
        </p>
      </div>
      {error ? <Alert>{error}</Alert> : null}

      <div className="grid gap-3">
        {rows.map((b) =>
          draft?.id === b.id ? (
            <BranchForm key={b.id} draft={draft} setDraft={setDraft} onSubmit={save} onCancel={() => setDraft(null)} busy={busy} />
          ) : (
            <div key={b.id} className="rounded-xl border border-border bg-surface-secondary/60 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {several || canManage ? <div className="truncate text-xs font-medium text-muted">{b.name}</div> : null}
                  <div className="font-mono text-2xl font-bold tracking-[0.12em] text-foreground">{b.activationCode ?? '—'}</div>
                  {b.address ? <div className="truncate text-xs text-muted">{b.address}</div> : null}
                </div>
                {b.activationCode ? <CopyButton code={b.activationCode} /> : null}
              </div>
              {canManage ? (
                <div className="mt-2 flex gap-1 border-t border-border pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2"
                    onClick={() => setDraft({ id: b.id, name: b.name, activationCode: b.activationCode ?? '', address: b.address ?? '' })}
                  >
                    Editar
                  </Button>
                  {several ? (
                    <Button type="button" variant="ghost" className="h-8 px-2 text-danger" onClick={() => void remove(b)} disabled={busy}>
                      Borrar
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ),
        )}
        {rows.length === 0 && !error ? <div className="h-16 animate-pulse rounded-xl bg-surface-secondary" /> : null}

        {canManage ? (
          draft && !draft.id ? (
            <BranchForm draft={draft} setDraft={setDraft} onSubmit={save} onCancel={() => setDraft(null)} busy={busy} />
          ) : (
            <button
              type="button"
              onClick={() => setDraft(emptyDraft)}
              className="min-h-12 rounded-xl border border-dashed border-border text-sm font-semibold text-muted hover:border-brand hover:text-brand"
            >
              + Agregar otra sucursal
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}
