'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useBranches, useVisiblePolling } from '@/lib/hooks';
import { Field, Select } from '@/components/ui';

export type CashSession = {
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
export type MovementType = 'deposit' | 'withdrawal' | 'expense';
export type Movement = { id: string; type: MovementType; amountCents: number; note: string | null; createdAt: string };
export type CashSummary = {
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
export type CashDay = { session: CashSession | null; summary: CashSummary | null; history: CashSession[]; movements?: Movement[] };

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  expense: 'Gasto',
  withdrawal: 'Retiro',
  deposit: 'Entrada',
};

const REFRESH_MS = 15_000;

/**
 * Día de caja de la sucursal elegida (Caja, Gastos y Cortes leen lo mismo).
 * Se refresca solo mientras la pestaña está visible, porque la caja también vende y abre el día.
 */
export function useCashDay({ paused = false }: { paused?: boolean } = {}) {
  const { branches, branchId, setBranchId, error: branchesError } = useBranches();
  const [data, setData] = useState<CashDay | null>(null);
  const [loadError, setLoadError] = useState('');

  const reload = useCallback(async () => {
    if (!branchId) return null;
    const next: CashDay = await api(`/admin/cash?branchId=${branchId}`);
    setData(next);
    return next;
  }, [branchId]);

  useEffect(() => {
    // Carga en un callback (no dentro del efecto) para no encadenar renders.
    if (branchId) Promise.resolve().then(reload).catch((err: Error) => setLoadError(err.message));
  }, [branchId, reload]);

  useVisiblePolling(() => (paused ? undefined : reload()), REFRESH_MS, Boolean(branchId));

  const open = data?.session?.status === 'open' ? data.session : null;
  return { branches, branchId, setBranchId, data, open, reload, loadError: loadError || branchesError };
}

/** Selector de sucursal: solo aparece si hay más de una. */
export function BranchSelect({
  branches,
  branchId,
  onChange,
}: {
  branches: Array<{ id: string; name: string }>;
  branchId: string;
  onChange: (id: string) => void;
}) {
  if (branches.length <= 1) return null;
  return (
    <div className="mb-5">
      <Field label="Sucursal">
        <Select value={branchId} onChange={(e) => onChange(e.target.value)}>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}
