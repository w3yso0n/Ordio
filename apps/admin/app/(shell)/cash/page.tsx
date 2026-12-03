'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { showBlocked } from '@/lib/blocked';
import { centsToInput, dateTime, mxn, pesosToCents, timeOnly } from '@/lib/format';
import { useBranches, useVisiblePolling } from '@/lib/hooks';
import { Alert, Button, EmptyState, Field, Input, Metric, PageHeader, Panel, Select, LoadError } from '@/components/ui';

type Session = {
  id: string;
  status: 'open' | 'closed';
  openingAmountCents: number;
  expectedClosingCents: number | null;
  declaredClosingCents: number | null;
  differenceCents: number | null;
  openedAt: string;
  /** Se abrió solo con la primera venta: el fondo quedó en $0 hasta que alguien lo capture. */
  openedAutomatically?: boolean;
  closedAt: string | null;
};
type MovementType = 'deposit' | 'withdrawal' | 'expense';
type Movement = { id: string; type: MovementType; amountCents: number; note: string | null; createdAt: string };
type Summary = {
  salesCount: number;
  cashSalesCents: number;
  transferSalesCents: number;
  depositsCents: number;
  withdrawalsCents: number;
  expensesCents: number;
  expectedClosingCents: number;
  openChecksCount: number;
  openChecks: Array<{ id: string; dailyNumber: number | null; totalCents: number }>;
};
type CashDay = { session: Session | null; summary: Summary | null; history: Session[]; movements?: Movement[] };

const MOVEMENT_LABEL: Record<MovementType, string> = {
  expense: 'Gasto',
  withdrawal: 'Retiro',
  deposit: 'Entrada',
};

const MOVEMENT_HINT: Record<MovementType, string> = {
  expense: 'Pagaste algo con efectivo del cajón (gas, hielo, tortillas…).',
  withdrawal: 'Sacaste efectivo del cajón (para depositar, para el dueño…).',
  deposit: 'Metiste efectivo al cajón (cambio, préstamo…).',
};

const REFRESH_MS = 15_000;

export default function CashPage() {
  const { branches, branchId, setBranchId, error: branchesError } = useBranches();
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<CashDay | null>(null);
  const [opening, setOpening] = useState('0');
  const [fund, setFund] = useState('');
  const [editingFund, setEditingFund] = useState(false);
  const [closing, setClosing] = useState('0');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moveType, setMoveType] = useState<MovementType>('expense');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const sessionIdRef = useRef<string | null>(null);

  const load = useCallback(async (id: string, resetInputs = true) => {
    const next: CashDay = await api(`/admin/cash?branchId=${id}`);
    setData(next);
    const sessionChanged = sessionIdRef.current !== (next.session?.id ?? null);
    sessionIdRef.current = next.session?.id ?? null;
    if (next.summary && (resetInputs || sessionChanged)) {
      setClosing(centsToInput(next.summary.expectedClosingCents));
    }
  }, []);

  useEffect(() => {
    // Carga en un callback (no dentro del efecto) para no encadenar renders.
    if (branchId) Promise.resolve(branchId).then((id) => load(id)).catch((err: Error) => setLoadError(err.message));
  }, [branchId, load]);

  /* La caja también puede abrir el día y cobrar: refresca mientras la pestaña está visible. */
  useVisiblePolling(() => (busy ? undefined : load(branchId, false)), REFRESH_MS, Boolean(branchId));

  function onBranchChange(id: string) {
    setBranchId(id);
    setError('');
  }

  async function openDay(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!branchId) {
      showBlocked('Elige una sucursal para abrir el día.', setError);
      return;
    }
    const openingAmountCents = pesosToCents(opening);
    if (openingAmountCents == null) {
      setError('Escribe un fondo válido, por ejemplo 500 o 500.50');
      return;
    }
    setBusy(true);
    try {
      await api('/admin/cash/open', {
        method: 'POST',
        body: JSON.stringify({ branchId, openingAmountCents }),
      });
      setOpening('0');
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    } finally {
      setBusy(false);
    }
  }

  async function saveFund(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!data?.session) return;
    const openingAmountCents = pesosToCents(fund);
    if (openingAmountCents == null) {
      setError('Escribe el fondo, por ejemplo 500 o 500.50');
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/cash/${data.session.id}/opening`, {
        method: 'POST',
        body: JSON.stringify({ openingAmountCents }),
      });
      setFund('');
      setEditingFund(false);
      await load(branchId, false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addMovement(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!data?.session) return;
    const amountCents = pesosToCents(moveAmount);
    if (!amountCents) {
      setError('Escribe un monto mayor a 0, por ejemplo 150 o 150.50');
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/cash/${data.session.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({ type: moveType, amountCents, note: moveNote.trim() || null }),
      });
      setMoveAmount('');
      setMoveNote('');
      await load(branchId, false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMovement(movement: Movement) {
    if (!confirm(`¿Borrar ${MOVEMENT_LABEL[movement.type].toLowerCase()} de ${mxn(movement.amountCents)}?`)) return;
    setError('');
    setBusy(true);
    try {
      await api(`/admin/cash/movements/${movement.id}`, { method: 'DELETE' });
      await load(branchId, false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function closeDay(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!data?.session) return;
    if ((data.summary?.openChecksCount ?? 0) > 0) {
      showBlocked(
        'Hay cuentas abiertas en la caja. Cóbralas o anúlalas antes de cerrar el día.',
        setError,
      );
      return;
    }
    const declaredClosingCents = pesosToCents(closing);
    if (declaredClosingCents == null) {
      setError('Escribe el efectivo contado, por ejemplo 1250 o 1250.50');
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/cash/${data.session.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ declaredClosingCents }),
      });
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    } finally {
      setBusy(false);
    }
  }

  const open = data?.session?.status === 'open' ? data.session : null;
  const summary = data?.summary;
  const history = data?.history ?? [];
  const movements = data?.movements ?? [];
  const cashOutCents = (summary?.withdrawalsCents ?? 0) + (summary?.expensesCents ?? 0);
  const cashInCents = summary?.depositsCents ?? 0;

  return (
    <div>
      <PageHeader
        title="Caja del día"
        description="Fondo, efectivo, transferencia y corte. El detalle de lo que pidieron está en Ventas."
      />
      {loadError || branchesError ? <LoadError message={loadError || branchesError} /> : null}
      {branches.length > 1 ? (
        <div className="mb-5">
          <Field label="Sucursal">
            <Select value={branchId} onChange={(e) => onBranchChange(e.target.value)}>
              {branches.length === 0 ? <option value="">Sin sucursales</option> : null}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}

      {!branchId ? (
        <Panel>
          <EmptyState title="Sin sucursal" description="Crea una sucursal para abrir caja." />
        </Panel>
      ) : !open ? (
        <Panel className="p-5 md:p-6">
          <h2 className="text-lg font-semibold text-foreground md:text-base">Abrir el día</h2>
          <p className="mt-1 text-sm text-muted">
            No es obligatorio: el día se abre solo con la primera venta. Ábrelo aquí si quieres capturar desde ya el
            efectivo con el que arranca el cajón.
          </p>
          <form onSubmit={(e) => void openDay(e)} className="mt-5 grid gap-3">
            <Field label="Fondo inicial (pesos)">
              <Input value={opening} onChange={(e) => setOpening(e.target.value)} inputMode="decimal" />
            </Field>
            <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
              Abrir día
            </Button>
          </form>
        </Panel>
      ) : (
        <>
          <Panel className="p-5 md:p-6">
            <div className="mb-4 md:mb-6">
              <div className="text-xs font-bold tracking-[0.16em] text-brand">DÍA ABIERTO</div>
              <p className="mt-1 text-sm text-muted">
                Desde {dateTime(open.openedAt)}
                {open.openedAutomatically ? ' · se abrió solo con la primera venta' : ''}
              </p>
            </div>
            {open.openedAutomatically || editingFund ? (
              <form
                onSubmit={(e) => void saveFund(e)}
                className="mb-5 grid gap-3 rounded-xl bg-brand-muted/60 p-4 md:grid-cols-[1fr_12rem_auto] md:items-end"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {open.openedAutomatically ? '¿Con cuánto efectivo empezaron hoy?' : 'Corregir fondo inicial'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Es opcional. Sirve para que el corte te diga cuánto debería haber en el cajón.
                  </p>
                </div>
                <Field label="Fondo (pesos)">
                  <Input
                    value={fund}
                    onChange={(e) => setFund(e.target.value)}
                    inputMode="decimal"
                    placeholder={centsToInput(open.openingAmountCents)}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1 md:flex-none" disabled={busy}>
                    Guardar
                  </Button>
                  {editingFund ? (
                    <Button type="button" variant="ghost" onClick={() => setEditingFund(false)}>
                      Cancelar
                    </Button>
                  ) : null}
                </div>
              </form>
            ) : null}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-0">
              <div className="min-w-0">
                <Metric
                  label="Fondo inicial"
                  value={open.openedAutomatically ? 'Sin capturar' : mxn(open.openingAmountCents)}
                  valueClassName={open.openedAutomatically ? 'text-muted' : ''}
                />
                {!open.openedAutomatically && !editingFund ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFund(centsToInput(open.openingAmountCents));
                      setEditingFund(true);
                    }}
                    className="mt-1 px-3 text-xs font-semibold text-brand hover:underline md:px-0"
                  >
                    Corregir
                  </button>
                ) : null}
              </div>
              <Metric label="Ventas efectivo" value={mxn(summary?.cashSalesCents ?? 0)} />
              <Metric label="Transferencia" value={mxn(summary?.transferSalesCents ?? 0)} />
              <Metric
                label="Gastos y retiros"
                value={cashInCents > 0 ? `−${mxn(cashOutCents)} / +${mxn(cashInCents)}` : `−${mxn(cashOutCents)}`}
              />
              <Metric
                label="Debería haber"
                value={mxn(summary?.expectedClosingCents ?? 0)}
                className="col-span-2 md:col-span-1"
              />
            </div>
          </Panel>

          <Panel className="mt-5 p-5 md:mt-6 md:p-6">
            <h2 className="text-lg font-semibold text-foreground md:text-base">Gastos, retiros y entradas</h2>
            <p className="mt-1 text-sm text-muted">
              Todo el efectivo que sale o entra al cajón sin ser una venta. Se descuenta o suma a lo que debería haber
              al cerrar.
            </p>
            <form
              onSubmit={(e) => void addMovement(e)}
              className="mt-5 grid gap-3 md:grid-cols-[10rem_10rem_1fr_auto] md:items-end"
            >
              <Field label="Tipo">
                <Select value={moveType} onChange={(e) => setMoveType(e.target.value as MovementType)}>
                  <option value="expense">Gasto</option>
                  <option value="withdrawal">Retiro</option>
                  <option value="deposit">Entrada</option>
                </Select>
              </Field>
              <Field label="Monto (pesos)">
                <Input
                  value={moveAmount}
                  onChange={(e) => setMoveAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="0.00"
                />
              </Field>
              <Field label="Concepto">
                <Input
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  placeholder={
                    moveType === 'expense' ? 'Ej. gas, hielo' : moveType === 'withdrawal' ? 'Ej. depósito al banco' : 'Ej. cambio'
                  }
                  maxLength={120}
                />
              </Field>
              <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
                Registrar
              </Button>
            </form>
            <p className="mt-2 text-xs text-muted">{MOVEMENT_HINT[moveType]}</p>
            {movements.length > 0 ? (
              <ul className="mt-5 border-t border-border">
                {movements.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {MOVEMENT_LABEL[m.type]}
                        {m.note ? <span className="font-normal text-muted"> · {m.note}</span> : null}
                      </p>
                      <p className="text-xs text-muted">{timeOnly(m.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`tabular font-semibold ${m.type === 'deposit' ? 'text-success' : 'text-danger'}`}>
                        {m.type === 'deposit' ? '+' : '−'}
                        {mxn(m.amountCents)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        className="px-2"
                        aria-label={`Borrar ${MOVEMENT_LABEL[m.type].toLowerCase()}`}
                        onClick={() => void removeMovement(m)}
                        disabled={busy}
                      >
                        ✕
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>

          {(summary?.openChecksCount ?? 0) > 0 ? (
            <Panel className="mt-5 overflow-hidden md:mt-6">
              <div className="border-b border-warning/20 bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
                {summary!.openChecksCount} {summary!.openChecksCount === 1 ? 'cuenta abierta' : 'cuentas abiertas'} —
                ciérralas en la app antes de cortar caja.
              </div>
              <ul>
                {summary!.openChecks.map((check) => (
                  <li key={check.id} className="flex items-center justify-between border-t border-border px-4 py-3">
                    <span className="font-semibold">#{check.dailyNumber ?? '—'}</span>
                    <span className="tabular">{mxn(check.totalCents)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel className="mt-5 p-5 md:mt-6 md:p-6">
            <h2 className="text-lg font-semibold text-foreground md:text-base">Cerrar el día</h2>
            <p className="mt-1 text-sm text-muted">
              Cuenta el efectivo del cajón. La diferencia es lo contado menos lo que debería haber (fondo + ventas en
              efectivo + entradas − gastos − retiros).
            </p>
            <form onSubmit={(e) => void closeDay(e)} className="mt-5 grid gap-3">
              <Field label="Efectivo contado (pesos)">
                <Input value={closing} onChange={(e) => setClosing(e.target.value)} inputMode="decimal" />
              </Field>
              <Button
                type="submit"
                className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm"
                disabled={busy || (summary?.openChecksCount ?? 0) > 0}
              >
                Cerrar día
              </Button>
            </form>
          </Panel>
        </>
      )}

      <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Cortes anteriores</h2>
      <Panel className="overflow-hidden">
        {history.length === 0 ? (
          <EmptyState
            title="Sin cortes anteriores"
            description="Cuando cierres un día, el fondo, lo esperado y la diferencia quedan aquí."
          />
        ) : (
          <>
            <ul className="md:hidden">
              {history.map((row) => (
                <li key={row.id} className="border-t border-border px-4 py-3 first:border-t-0">
                  <p className="font-medium">
                    {row.closedAt ? dateTime(row.closedAt) : '—'}
                  </p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted">Fondo</dt>
                    <dd className="text-right tabular">{mxn(row.openingAmountCents)}</dd>
                    <dt className="text-muted">Esperado</dt>
                    <dd className="text-right tabular">{mxn(row.expectedClosingCents ?? 0)}</dd>
                    <dt className="text-muted">Contado</dt>
                    <dd className="text-right tabular">{mxn(row.declaredClosingCents ?? 0)}</dd>
                    <dt className="text-muted">Diferencia</dt>
                    <dd
                      className={`text-right tabular font-medium ${(row.differenceCents ?? 0) !== 0 ? 'text-warning' : ''}`}
                    >
                      {mxn(row.differenceCents ?? 0)}
                    </dd>
                  </dl>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-surface-secondary text-left text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Cierre</th>
                  <th className="px-4 py-3 text-right font-medium">Fondo</th>
                  <th className="px-4 py-3 text-right font-medium">Esperado</th>
                  <th className="px-4 py-3 text-right font-medium">Contado</th>
                  <th className="px-4 py-3 text-right font-medium">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-4 py-3">{row.closedAt ? dateTime(row.closedAt) : '—'}</td>
                    <td className="px-4 py-3 text-right tabular">{mxn(row.openingAmountCents)}</td>
                    <td className="px-4 py-3 text-right tabular">{mxn(row.expectedClosingCents ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular">{mxn(row.declaredClosingCents ?? 0)}</td>
                    <td
                      className={`px-4 py-3 text-right tabular ${(row.differenceCents ?? 0) !== 0 ? 'text-warning' : ''}`}
                    >
                      {mxn(row.differenceCents ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Panel>
    </div>
  );
}
