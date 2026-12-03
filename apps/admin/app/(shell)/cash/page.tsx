'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { showBlocked } from '@/lib/blocked';
import { BranchSelect, useCashDay } from '@/lib/cash';
import { centsToInput, dateTime, mxn, pesosToCents } from '@/lib/format';
import { isCompanyWide, useMe } from '@/lib/hooks';
import { Alert, Button, EmptyState, Field, Input, LoadError, Metric, PageHeader, Panel } from '@/components/ui';
import { askConfirm } from '@/components/confirm-dialog';

/** Caja: solo lo del día. Gastos y cortes anteriores viven en sus propias pantallas. */
export default function CashPage() {
  const [busy, setBusy] = useState(false);
  const { branches, branchId, setBranchId, data, open, reload, loadError } = useCashDay({ paused: busy });
  const [opening, setOpening] = useState('0');
  const [fund, setFund] = useState('');
  const [editingFund, setEditingFund] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const me = useMe();
  const canVoid = isCompanyWide(me);

  const summary = data?.summary;
  const openChecks = summary?.openChecksCount ?? 0;
  const cashOutCents = (summary?.withdrawalsCents ?? 0) + (summary?.expensesCents ?? 0);
  const cashInCents = summary?.depositsCents ?? 0;
  const lastClose = data?.history?.[0] ?? null;

  async function run(task: () => Promise<unknown>, blocked = false) {
    setError('');
    setBusy(true);
    try {
      await task();
      await reload();
    } catch (err) {
      if (blocked) showBlocked((err as Error).message, setError);
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function openDay(e: FormEvent) {
    e.preventDefault();
    const openingAmountCents = pesosToCents(opening);
    if (openingAmountCents == null) return setError('Escribe un fondo válido, por ejemplo 500 o 500.50');
    void run(async () => {
      await api('/admin/cash/open', { method: 'POST', body: JSON.stringify({ branchId, openingAmountCents }) });
      setOpening('0');
    }, true);
  }

  function saveFund(e: FormEvent) {
    e.preventDefault();
    if (!open) return;
    const openingAmountCents = pesosToCents(fund);
    if (openingAmountCents == null) return setError('Escribe el fondo, por ejemplo 500 o 500.50');
    void run(async () => {
      await api(`/admin/cash/${open.id}/opening`, { method: 'POST', body: JSON.stringify({ openingAmountCents }) });
      setFund('');
      setEditingFund(false);
    });
  }

  function closeDay(e: FormEvent) {
    e.preventDefault();
    if (!open || closing == null) return;
    if (openChecks > 0) {
      return showBlocked('Hay cuentas abiertas en la caja. Cóbralas o anúlalas antes de cerrar el día.', setError);
    }
    const declaredClosingCents = pesosToCents(closing);
    if (declaredClosingCents == null) return setError('Escribe el efectivo contado, por ejemplo 1250 o 1250.50');
    void run(async () => {
      await api(`/admin/cash/${open.id}/close`, { method: 'POST', body: JSON.stringify({ declaredClosingCents }) });
      setClosing(null);
    }, true);
  }

  async function voidCheck(check: { id: string; dailyNumber: number | null; totalCents: number }) {
    const ok = await askConfirm({
      title: `¿Anular la cuenta #${check.dailyNumber ?? '—'}?`,
      message: `Total ${mxn(check.totalCents)}. No se cobra y no cuenta como venta. Si ya estaba en cocina, sale una comanda de cancelación.`,
      confirmLabel: 'Anular cuenta',
      cancelLabel: 'No anular',
      tone: 'danger',
    });
    if (!ok) return;
    void run(() => api(`/admin/orders/${check.id}/void`, { method: 'POST' }));
  }

  return (
    <div>
      <PageHeader title="Caja del día" description="Cuánto vendiste hoy y cuánto debe haber en el cajón." />
      {loadError ? <LoadError message={loadError} /> : null}
      <BranchSelect
        branches={branches}
        branchId={branchId}
        onChange={(id) => {
          setBranchId(id);
          setError('');
          setClosing(null);
        }}
      />
      {error ? <Alert>{error}</Alert> : null}

      {!branchId ? (
        <Panel>
          <EmptyState title="Sin sucursal" description="Crea una sucursal para abrir caja." />
        </Panel>
      ) : !open ? (
        <Panel className="p-5 md:p-6">
          <h2 className="text-lg font-semibold text-foreground md:text-base">No hay día abierto</h2>
          <p className="mt-1 text-sm text-muted">
            No hace falta abrirlo: se abre solo con la primera venta. Si quieres, captura desde ya con cuánto efectivo
            arranca el cajón.
          </p>
          <form onSubmit={openDay} className="mt-5 grid gap-3 md:grid-cols-[14rem_auto] md:items-end">
            <Field label="Fondo inicial (pesos)">
              <Input value={opening} onChange={(e) => setOpening(e.target.value)} inputMode="decimal" />
            </Field>
            <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
              Abrir día
            </Button>
          </form>
          {lastClose ? (
            <p className="mt-5 border-t border-border pt-4 text-sm text-muted">
              Último corte: {lastClose.closedAt ? dateTime(lastClose.closedAt) : '—'} ·{' '}
              <Link href="/cuts" className="font-semibold text-brand hover:underline">
                Ver cortes
              </Link>
            </p>
          ) : null}
        </Panel>
      ) : (
        <>
          <Panel className="p-5 md:p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2 md:mb-6">
              <div>
                <div className="text-xs font-bold tracking-[0.16em] text-brand">DÍA ABIERTO</div>
                <p className="mt-1 text-sm text-muted">
                  Desde {dateTime(open.openedAt)}
                  {open.openedAutomatically ? ' · se abrió solo con la primera venta' : ''}
                </p>
              </div>
              <Link
                href="/expenses"
                className="inline-flex min-h-10 items-center rounded-[10px] border border-border px-3 text-sm font-semibold text-foreground hover:bg-surface-secondary"
              >
                + Gasto o retiro
              </Link>
            </div>

            {open.openedAutomatically || editingFund ? (
              <form
                onSubmit={saveFund}
                className="mb-5 grid gap-3 rounded-xl bg-brand-muted/60 p-4 md:grid-cols-[1fr_12rem_auto] md:items-end"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {open.openedAutomatically ? '¿Con cuánto efectivo empezaron hoy?' : 'Corregir fondo inicial'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">Opcional. Sirve para saber cuánto debería haber en el cajón.</p>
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
              <div className="min-w-0">
                <Metric
                  label="Gastos y retiros"
                  value={cashInCents > 0 ? `−${mxn(cashOutCents)} / +${mxn(cashInCents)}` : `−${mxn(cashOutCents)}`}
                />
                <Link href="/expenses" className="mt-1 block px-3 text-xs font-semibold text-brand hover:underline md:px-0">
                  Ver detalle
                </Link>
              </div>
              <Metric
                label="Debería haber"
                value={mxn(summary?.expectedClosingCents ?? 0)}
                className="col-span-2 md:col-span-1"
              />
            </div>
          </Panel>

          {openChecks > 0 ? (
            <Panel className="mt-5 overflow-hidden md:mt-6">
              <div className="border-b border-warning/20 bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
                {openChecks} {openChecks === 1 ? 'cuenta abierta' : 'cuentas abiertas'} — cóbralas en la caja
                {canVoid ? ' o anúlalas aquí' : ''} antes de hacer el corte.
              </div>
              <ul>
                {summary!.openChecks.map((check) => (
                  <li key={check.id} className="flex items-center justify-between gap-3 border-t border-border px-4 py-2">
                    <span className="font-semibold">#{check.dailyNumber ?? '—'}</span>
                    <span className="flex items-center gap-2">
                      <span className="tabular">{mxn(check.totalCents)}</span>
                      {canVoid ? (
                        <Button type="button" variant="ghost" className="h-9 px-3 text-danger" disabled={busy} onClick={() => void voidCheck(check)}>
                          Anular
                        </Button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel className="mt-5 p-5 md:mt-6 md:p-6">
            {closing == null ? (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-foreground md:text-base">¿Terminaron el día?</h2>
                  <p className="mt-1 text-sm text-muted">Cuenta el efectivo del cajón y haz el corte.</p>
                </div>
                <Button
                  type="button"
                  className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm"
                  disabled={busy || openChecks > 0}
                  onClick={() => setClosing(centsToInput(summary?.expectedClosingCents ?? 0))}
                >
                  Hacer corte
                </Button>
              </div>
            ) : (
              <form onSubmit={closeDay}>
                <h2 className="text-lg font-semibold text-foreground md:text-base">Hacer corte</h2>
                <p className="mt-1 text-sm text-muted">
                  Debería haber <b className="text-foreground">{mxn(summary?.expectedClosingCents ?? 0)}</b>. Escribe lo
                  que contaste; la diferencia queda guardada en Cortes.
                </p>
                <div className="mt-5 grid gap-3 md:grid-cols-[14rem_auto_auto] md:items-end">
                  <Field label="Efectivo contado (pesos)">
                    <Input value={closing} onChange={(e) => setClosing(e.target.value)} inputMode="decimal" autoFocus />
                  </Field>
                  <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
                    Cerrar día
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setClosing(null)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
