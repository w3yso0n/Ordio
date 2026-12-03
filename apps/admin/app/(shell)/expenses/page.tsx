'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { BranchSelect, MOVEMENT_LABEL, useCashDay, type Movement, type MovementType } from '@/lib/cash';
import { mxn, pesosToCents, timeOnly } from '@/lib/format';
import { Alert, Button, EmptyState, Field, Input, LoadError, PageHeader, Panel, Select } from '@/components/ui';
import { askConfirm } from '@/components/confirm-dialog';

const MOVEMENT_HINT: Record<MovementType, string> = {
  expense: 'Pagaste algo con efectivo del cajón (gas, hielo, tortillas…).',
  withdrawal: 'Sacaste efectivo del cajón (para depositar, para el dueño…).',
  deposit: 'Metiste efectivo al cajón (cambio, préstamo…).',
};

const PLACEHOLDER: Record<MovementType, string> = {
  expense: 'Ej. gas, hielo',
  withdrawal: 'Ej. depósito al banco',
  deposit: 'Ej. cambio',
};

/** Gastos, retiros y entradas de efectivo del día abierto. Se descuentan o suman al corte. */
export default function ExpensesPage() {
  const [busy, setBusy] = useState(false);
  const { branches, branchId, setBranchId, data, open, reload, loadError } = useCashDay({ paused: busy });
  const [type, setType] = useState<MovementType>('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const movements = data?.movements ?? [];
  const summary = data?.summary;

  async function run(task: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await task();
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function add(e: FormEvent) {
    e.preventDefault();
    if (!open) return;
    const amountCents = pesosToCents(amount);
    if (!amountCents) return setError('Escribe un monto mayor a 0, por ejemplo 150 o 150.50');
    void run(async () => {
      await api(`/admin/cash/${open.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({ type, amountCents, note: note.trim() || null }),
      });
      setAmount('');
      setNote('');
    });
  }

  async function remove(m: Movement) {
    if (!(await askConfirm({ title: `¿Borrar ${MOVEMENT_LABEL[m.type].toLowerCase()} de ${mxn(m.amountCents)}?`, message: m.note ?? 'Se quita del cálculo del corte.', confirmLabel: 'Borrar', tone: 'danger' }))) return;
    void run(() => api(`/admin/cash/movements/${m.id}`, { method: 'DELETE' }));
  }

  return (
    <div>
      <PageHeader
        title="Gastos y retiros"
        description="El efectivo que sale o entra al cajón sin ser venta. Se descuenta o suma en el corte."
      />
      {loadError ? <LoadError message={loadError} /> : null}
      <BranchSelect branches={branches} branchId={branchId} onChange={setBranchId} />
      {error ? <Alert>{error}</Alert> : null}

      {!branchId ? (
        <Panel>
          <EmptyState title="Sin sucursal" description="Crea una sucursal para empezar a vender." />
        </Panel>
      ) : !open ? (
        <Panel>
          <EmptyState
            title="No hay día abierto"
            description="Los gastos se anotan en el día de caja. Se abre solo con la primera venta, o ábrelo en Caja."
          />
          <div className="pb-6 text-center">
            <Link href="/cash" className="text-sm font-semibold text-brand hover:underline">
              Ir a Caja
            </Link>
          </div>
        </Panel>
      ) : (
        <>
          <Panel className="p-5 md:p-6">
            <form onSubmit={add} className="grid gap-3 md:grid-cols-[10rem_10rem_1fr_auto] md:items-end">
              <Field label="Tipo">
                <Select value={type} onChange={(e) => setType(e.target.value as MovementType)}>
                  <option value="expense">Gasto</option>
                  <option value="withdrawal">Retiro</option>
                  <option value="deposit">Entrada</option>
                </Select>
              </Field>
              <Field label="Monto (pesos)">
                <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
              </Field>
              <Field label="Concepto">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={PLACEHOLDER[type]} maxLength={120} />
              </Field>
              <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
                Registrar
              </Button>
            </form>
            <p className="mt-2 text-xs text-muted">{MOVEMENT_HINT[type]}</p>
          </Panel>

          <div className="mt-6 mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-muted">Hoy</h2>
            {summary ? (
              <span className="text-sm text-muted">
                Salió <b className="tabular text-danger">{mxn((summary.expensesCents ?? 0) + (summary.withdrawalsCents ?? 0))}</b>
                {summary.depositsCents ? (
                  <>
                    {' '}
                    · entró <b className="tabular text-success">{mxn(summary.depositsCents)}</b>
                  </>
                ) : null}
              </span>
            ) : null}
          </div>
          <Panel className="overflow-hidden">
            {movements.length === 0 ? (
              <EmptyState title="Sin movimientos hoy" description="Lo que registres aparece aquí." />
            ) : (
              <ul>
                {movements.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 first:border-t-0">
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
                        onClick={() => void remove(m)}
                        disabled={busy}
                      >
                        ✕
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
