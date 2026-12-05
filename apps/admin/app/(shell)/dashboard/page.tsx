'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_TIME_ZONE, zonedParts } from '@ordio/shared';
import { api } from '@/lib/api';
import { mxn, timeOnly } from '@/lib/format';
import { EmptyState, Field, LoadError, Metric, PageHeader, Panel, Select, TableScroll } from '@/components/ui';

type Money = { count: number; totalCents: number; cashCents: number; transferCents: number };
type Dashboard = {
  timeZone: string;
  branchId: string | null;
  lockedBranchId: string | null;
  branches: Array<{ id: string; name: string }>;
  today: Money;
  byHour: Array<{ hour: number; count: number; totalCents: number }>;
  month: Money & { start: string };
  supplies: {
    suppliesCents: number;
    profitCents: number;
    items: Array<{ id: string; name: string; amountCents: number }>;
  } | null;
  byBranch: Array<{ branchId: string; name: string; today: Money; month: Money }>;
};

type TodaySale = {
  id: string;
  createdAt: string;
  status: string;
  totalCents: number;
  dailyNumber: number | null;
  tableLabel: string | null;
  branchName: string;
  cashierName: string | null;
  paymentMethod: 'cash' | 'transfer' | null;
  items: Array<{ id: string; name: string; qty: number; lineTotalCents: number; note: string | null }>;
};

/** Día local (México) de hoy como AAAA-MM-DD. */
function todayLocal() {
  const p = zonedParts(new Date(), DEFAULT_TIME_ZONE);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function payLabel(method: TodaySale['paymentMethod']) {
  if (method === 'cash') return 'Efectivo';
  if (method === 'transfer') return 'Transferencia';
  return '—';
}

function monthTitle(iso?: string) {
  if (!iso) return 'este mes';
  const label = new Date(iso).toLocaleDateString('es-MX', {
    month: 'long',
    year: 'numeric',
    timeZone: DEFAULT_TIME_ZONE,
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function MoneyRow({ data }: { data: Money }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-0">
      <Metric label="Ventas" value={String(data.count)} />
      <Metric label="Total" value={mxn(data.totalCents)} />
      <Metric
        label="Efectivo / Transferencia"
        value={`${mxn(data.cashCents)} / ${mxn(data.transferCents)}`}
        className="col-span-2 md:col-span-1"
      />
    </div>
  );
}

function Bar({ label, cents, max, tone }: { label: string; cents: number; max: number; tone: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="tabular">{mxn(cents)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-secondary">
        <div className={`h-2 rounded-full ${tone}`} style={{ width: `${(cents / Math.max(max, 1)) * 100}%` }} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [branchId, setBranchId] = useState('');
  const [data, setData] = useState<Dashboard | null>(null);
  const [loadError, setLoadError] = useState('');
  const [sales, setSales] = useState<TodaySale[] | null>(null);
  const [moreSales, setMoreSales] = useState(false);

  // Pedidos de hoy con su detalle (solo el día en curso).
  useEffect(() => {
    let alive = true;
    const day = todayLocal();
    const params = new URLSearchParams({ from: day, to: day, pageSize: '200' });
    if (branchId) params.set('branchId', branchId);
    api(`/admin/sales?${params}`)
      .then((page: { rows: TodaySale[]; pageCount: number }) => {
        if (!alive) return;
        setSales(page.rows);
        setMoreSales(page.pageCount > 1);
      })
      .catch(() => alive && setSales([]));
    return () => {
      alive = false;
    };
  }, [branchId]);

  useEffect(() => {
    let alive = true;
    api(`/admin/dashboard/today${branchId ? `?branchId=${branchId}` : ''}`)
      .then((next: Dashboard) => {
        if (!alive) return;
        setData(next);
        setLoadError('');
      })
      .catch((err: Error) => alive && setLoadError(err.message));
    return () => {
      alive = false;
    };
  }, [branchId]);

  const header = (
    <PageHeader
      title="Hoy"
      description={
        data?.lockedBranchId
          ? `Actividad de ${data.branches[0]?.name ?? 'tu sucursal'}.`
          : data && data.branches.length > 1
            ? 'Actividad de la empresa. Elige una sucursal para ver solo esa.'
            : 'Lo que llevas vendido hoy y en el mes.'
      }
      action={
        data && !data.lockedBranchId && data.branches.length > 1 ? (
          <Field label="Sucursal">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Todas las sucursales</option>
              {data.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null
      }
    />
  );

  if (!data) {
    return (
      <div>
        {header}
        {loadError ? <LoadError message={loadError} /> : <p className="text-sm text-muted">Cargando…</p>}
      </div>
    );
  }

  const hours = data.byHour.filter((h) => h.count);
  const monthLabel = monthTitle(data.month.start);
  const showBranches = !data.branchId && data.byBranch.length > 1;
  const supplies = data.supplies;

  return (
    <div>
      {header}
      {loadError ? <LoadError message={loadError} /> : null}

      <Panel className="p-4 md:p-6">
        <MoneyRow data={data.today} />
      </Panel>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Pedidos de hoy</h2>
      <Panel className="overflow-hidden">
        {!sales ? (
          <p className="p-4 text-sm text-muted">Cargando…</p>
        ) : sales.length === 0 ? (
          <EmptyState title="Sin pedidos aún" description="Cada ticket cobrado hoy aparecerá aquí con lo que llevó." />
        ) : (
          <ul>
            {sales.map((sale) => (
              <li key={sale.id} className="border-t border-border px-4 py-3 first:border-t-0 md:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {sale.dailyNumber != null ? `#${sale.dailyNumber}` : sale.id.slice(0, 8)}
                      {sale.tableLabel ? <span className="ml-2 font-normal text-muted">{sale.tableLabel}</span> : null}
                      {sale.status === 'voided' ? (
                        <span className="ml-2 text-xs font-medium text-danger">Anulado</span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {[
                        timeOnly(sale.createdAt),
                        payLabel(sale.paymentMethod),
                        showBranches ? sale.branchName : null,
                        sale.cashierName,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <p className={`shrink-0 tabular font-semibold ${sale.status === 'voided' ? 'text-muted line-through' : ''}`}>
                    {mxn(sale.totalCents)}
                  </p>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {sale.items.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-3">
                      <span>
                        <span className="tabular font-semibold">{item.qty}</span> {item.name}
                        {item.note ? <span className="block text-xs text-muted">{item.note}</span> : null}
                      </span>
                      <span className="shrink-0 tabular text-muted">{mxn(item.lineTotalCents)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {moreSales ? (
          <p className="border-t border-border p-4 text-sm text-muted">
            Se muestran los últimos 200 pedidos. Ve a Ventas para ver todos.
          </p>
        ) : null}
      </Panel>

      {showBranches ? (
        <>
          <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Por sucursal</h2>
          <Panel className="overflow-hidden">
            <TableScroll>
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="bg-surface-secondary text-left text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Sucursal</th>
                    <th className="px-4 py-3 text-right font-medium">Ventas hoy</th>
                    <th className="px-4 py-3 text-right font-medium">Total hoy</th>
                    <th className="px-4 py-3 text-right font-medium">Ventas mes</th>
                    <th className="px-4 py-3 text-right font-medium">Total mes</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byBranch.map((row) => (
                    <tr
                      key={row.branchId}
                      className="cursor-pointer border-t border-border hover:bg-surface-secondary/60"
                      onClick={() => setBranchId(row.branchId)}
                    >
                      <td className="px-4 py-3 font-medium">{row.name}</td>
                      <td className="px-4 py-3 text-right tabular">{row.today.count}</td>
                      <td className="px-4 py-3 text-right tabular">{mxn(row.today.totalCents)}</td>
                      <td className="px-4 py-3 text-right tabular">{row.month.count}</td>
                      <td className="px-4 py-3 text-right tabular">{mxn(row.month.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
        </>
      ) : null}

      <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Total del mes · {monthLabel}</h2>
      <Panel className="p-4 md:p-6">
        <MoneyRow data={data.month} />
      </Panel>

      {supplies ? (
        <>
          <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Ingresos vs suministros · {monthLabel}</h2>
          <Panel className="p-4 md:p-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-0">
              <Metric label="Ingresos" value={mxn(data.month.totalCents)} />
              <Metric label="Suministros" value={mxn(supplies.suppliesCents)} />
              <Metric
                label={supplies.profitCents >= 0 ? 'Utilidad' : 'Pérdida'}
                value={mxn(Math.abs(supplies.profitCents))}
                valueClassName={supplies.profitCents >= 0 ? 'text-success' : 'text-danger'}
                className="col-span-2 md:col-span-1"
              />
            </div>
            <div className="mt-6 space-y-3">
              <Bar
                label="Ingresos"
                cents={data.month.totalCents}
                max={Math.max(data.month.totalCents, supplies.suppliesCents)}
                tone="bg-brand"
              />
              <Bar
                label="Suministros"
                cents={supplies.suppliesCents}
                max={Math.max(data.month.totalCents, supplies.suppliesCents)}
                tone="bg-warning"
              />
            </div>
          </Panel>
          {supplies.items.length > 0 ? (
            <Panel className="mt-6 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-surface-secondary text-left text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Suministro</th>
                    <th className="px-4 py-3 text-right font-medium">Gasto del mes</th>
                  </tr>
                </thead>
                <tbody>
                  {supplies.items.map((item) => (
                    <tr key={item.id} className="border-t border-border">
                      <td className="px-4 py-3">{item.name}</td>
                      <td className="px-4 py-3 text-right tabular">{mxn(item.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          ) : null}
        </>
      ) : data.branchId && !data.lockedBranchId ? (
        <p className="mt-8 text-sm text-muted">
          Los suministros son gasto de toda la empresa. Elige «Todas las sucursales» para ver la utilidad del mes.
        </p>
      ) : null}

      <h2 className="mt-8 mb-3 text-sm font-semibold text-muted">Ventas de hoy por hora</h2>
      <Panel className="overflow-hidden">
        {hours.length === 0 ? (
          <EmptyState title="Sin ventas aún" description="Los tickets cobrados aparecerán aquí por hora." />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-surface-secondary text-left text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Hora</th>
                <th className="px-4 py-3 font-medium">Tickets</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h.hour} className="border-t border-border">
                  <td className="px-4 py-3">{String(h.hour).padStart(2, '0')}:00</td>
                  <td className="px-4 py-3 tabular">{h.count}</td>
                  <td className="px-4 py-3 text-right tabular">{mxn(h.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
