'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { DEFAULT_TIME_ZONE, zonedParts } from '@ordio/shared';
import { api, apiDownload } from '@/lib/api';
import { dateTime, mxn } from '@/lib/format';
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Input,
  LoadError,
  Metric,
  PageHeader,
  Panel,
  Select,
  TableScroll,
} from '@/components/ui';

type SaleItem = {
  id: string;
  name: string;
  qty: number;
  unitPriceCents: number;
  lineTotalCents: number;
  note: string | null;
};

type SaleRow = {
  id: string;
  createdAt: string;
  status: string;
  totalCents: number;
  dailyNumber: number | null;
  tableLabel: string | null;
  branchId: string;
  branchName: string;
  cashierName: string | null;
  paymentMethod: 'cash' | 'transfer' | null;
  itemCount: number;
  items: SaleItem[];
};

type SalesPage = {
  rows: SaleRow[];
  page: number;
  pageCount: number;
  range: { from: string; to: string };
  totals: {
    count: number;
    paidCount: number;
    totalCents: number;
    cashCents: number;
    transferCents: number;
    averageCents: number;
  };
};

type FilterOptions = {
  branches: Array<{ id: string; name: string }>;
  cashiers: Array<{ id: string; displayName: string; branchId: string | null }>;
  lockedBranchId: string | null;
};

type Filters = {
  from: string;
  to: string;
  branchId: string;
  cashierId: string;
  method: '' | 'cash' | 'transfer';
  status: '' | 'paid' | 'voided';
  q: string;
};

const PAGE_SIZE = 50;

/** Día local (México) como AAAA-MM-DD, `offsetDays` días antes o después de hoy. */
function localDay(offsetDays = 0) {
  const p = zonedParts(new Date(), DEFAULT_TIME_ZONE);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + offsetDays));
  return d.toISOString().slice(0, 10);
}

function monthStartDay() {
  return `${localDay().slice(0, 8)}01`;
}

const PRESETS: Array<{ label: string; range: () => [string, string] }> = [
  { label: 'Hoy', range: () => [localDay(), localDay()] },
  { label: 'Ayer', range: () => [localDay(-1), localDay(-1)] },
  { label: '7 días', range: () => [localDay(-6), localDay()] },
  { label: 'Este mes', range: () => [monthStartDay(), localDay()] },
  { label: '30 días', range: () => [localDay(-29), localDay()] },
];

function payLabel(method: SaleRow['paymentMethod']) {
  if (method === 'cash') return 'Efectivo';
  if (method === 'transfer') return 'Transferencia';
  return '—';
}

function statusLabel(status: string) {
  if (status === 'paid') return 'Pagado';
  if (status === 'voided') return 'Anulado';
  return status;
}

function queryString(filters: Filters, extra: Record<string, string | number> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value !== '' && value != null) params.set(key, String(value));
  }
  return params.toString();
}

function ticketLabel(sale: SaleRow) {
  return sale.dailyNumber != null ? `#${sale.dailyNumber}` : sale.id.slice(0, 8);
}

export default function SalesPage() {
  // Siempre abre en el día en curso; otros días solo si el usuario cambia el rango.
  const [filters, setFilters] = useState<Filters>(() => ({
    from: localDay(),
    to: localDay(),
    branchId: '',
    cashierId: '',
    method: '',
    status: '',
    q: '',
  }));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<SalesPage | null>(null);
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [exporting, setExporting] = useState<'' | 'tickets' | 'items'>('');
  const [notice, setNotice] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    api('/admin/sales/filters')
      .then(setOptions)
      .catch((err: Error) => setLoadError(err.message));
  }, []);

  // La búsqueda por producto espera a que dejes de escribir.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim() }));
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api(`/admin/sales?${queryString(filters, { page, pageSize: PAGE_SIZE })}`)
        .then((next: SalesPage) => {
          if (!alive) return;
          setData(next);
          setLoadError('');
        })
        .catch((err: Error) => alive && setLoadError(err.message))
        .finally(() => alive && setLoading(false));
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [filters, page]);

  function update(patch: Partial<Filters>) {
    setFilters((current) => {
      const next = { ...current, ...patch };
      // Si cambia la sucursal y el cajero era de otra, se quita.
      if (patch.branchId !== undefined && next.cashierId) {
        const cashier = options?.cashiers.find((c) => c.id === next.cashierId);
        if (cashier && patch.branchId && cashier.branchId !== patch.branchId) next.cashierId = '';
      }
      return next;
    });
    setPage(1);
  }

  async function exportCsv(level: 'tickets' | 'items') {
    setExporting(level);
    setNotice('');
    try {
      const result = await apiDownload(`/admin/sales/export?${queryString(filters, { level })}`);
      if (result.truncated) {
        setNotice('El reporte llegó al máximo de 50,000 ventas. Acorta el rango de fechas para tenerlo completo.');
      }
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setExporting('');
    }
  }

  const branches = options?.branches ?? [];
  const showBranchFilter = !options?.lockedBranchId && branches.length > 1;
  const cashiers = useMemo(
    () => (options?.cashiers ?? []).filter((c) => !filters.branchId || c.branchId === filters.branchId),
    [options, filters.branchId],
  );
  const rows = data?.rows ?? [];
  const totals = data?.totals;
  const hasExtraFilters = Boolean(filters.branchId || filters.cashierId || filters.method || filters.status || filters.q);
  const activePreset = PRESETS.find((preset) => {
    const [from, to] = preset.range();
    return from === filters.from && to === filters.to;
  })?.label;

  return (
    <div>
      <PageHeader
        title="Ventas"
        description={
          options?.lockedBranchId
            ? `Tickets de ${branches[0]?.name ?? 'tu sucursal'}. Filtra y exporta a Excel.`
            : 'Tickets de toda tu empresa. Filtra por fecha, sucursal, cajero o producto y exporta a Excel.'
        }
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="secondary" onClick={() => void exportCsv('tickets')} disabled={Boolean(exporting)}>
              {exporting === 'tickets' ? 'Exportando…' : 'Exportar tickets'}
            </Button>
            <Button variant="secondary" onClick={() => void exportCsv('items')} disabled={Boolean(exporting)}>
              {exporting === 'items' ? 'Exportando…' : 'Exportar por producto'}
            </Button>
          </div>
        }
      />
      {loadError ? <LoadError message={loadError} /> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      <Panel className="mb-5 p-4 md:p-5">
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                const [from, to] = preset.range();
                update({ from, to });
              }}
              className={`min-h-9 rounded-full px-3 text-sm font-medium transition-colors ${
                activePreset === preset.label
                  ? 'bg-brand-muted text-brand'
                  : 'bg-surface-secondary text-muted hover:text-foreground'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          <Field label="Desde">
            <Input type="date" value={filters.from} max={filters.to} onChange={(e) => update({ from: e.target.value })} />
          </Field>
          <Field label="Hasta">
            <Input type="date" value={filters.to} min={filters.from} onChange={(e) => update({ to: e.target.value })} />
          </Field>
          {showBranchFilter ? (
            <Field label="Sucursal">
              <Select value={filters.branchId} onChange={(e) => update({ branchId: e.target.value })}>
                <option value="">Todas</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Cajero">
            <Select value={filters.cashierId} onChange={(e) => update({ cashierId: e.target.value })}>
              <option value="">Todos</option>
              {cashiers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pago">
            <Select value={filters.method} onChange={(e) => update({ method: e.target.value as Filters['method'] })}>
              <option value="">Todos</option>
              <option value="cash">Efectivo</option>
              <option value="transfer">Transferencia</option>
            </Select>
          </Field>
          <Field label="Estado">
            <Select value={filters.status} onChange={(e) => update({ status: e.target.value as Filters['status'] })}>
              <option value="">Todos</option>
              <option value="paid">Pagado</option>
              <option value="voided">Anulado</option>
            </Select>
          </Field>
          <Field label="Producto">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ej. asada" />
          </Field>
        </div>
        {hasExtraFilters ? (
          <button
            type="button"
            className="mt-3 text-sm font-medium text-brand"
            onClick={() => {
              setSearch('');
              update({ branchId: '', cashierId: '', method: '', status: '', q: '' });
            }}
          >
            Quitar filtros
          </button>
        ) : null}
      </Panel>

      {totals ? (
        <Panel className="mb-5 p-4 md:p-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-0">
            <Metric label="Tickets pagados" value={String(totals.paidCount)} />
            <Metric label="Total vendido" value={mxn(totals.totalCents)} />
            <Metric label="Ticket promedio" value={mxn(totals.averageCents)} />
            <Metric
              label="Efectivo / Transferencia"
              value={`${mxn(totals.cashCents)} / ${mxn(totals.transferCents)}`}
              className="col-span-2 md:col-span-1"
            />
          </div>
        </Panel>
      ) : null}

      <Panel className={`overflow-hidden ${loading ? 'opacity-60' : ''}`}>
        {rows.length === 0 ? (
          <EmptyState
            title={loading ? 'Cargando…' : 'Sin ventas'}
            description={loading ? 'Buscando tickets.' : 'No hay tickets con estos filtros. Prueba otro rango de fechas.'}
          />
        ) : (
          <>
            <ul className="md:hidden">
              {rows.map((sale) => {
                const open = openId === sale.id;
                return (
                  <li key={sale.id} className="border-t border-border px-4 py-3 first:border-t-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {ticketLabel(sale)}
                          {sale.tableLabel ? <span className="ml-2 font-normal text-muted">{sale.tableLabel}</span> : null}
                          {sale.status !== 'paid' ? (
                            <span className="ml-2 text-xs font-medium text-danger">{statusLabel(sale.status)}</span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {dateTime(sale.createdAt)} · {payLabel(sale.paymentMethod)}
                        </p>
                        <p className="text-xs text-muted">
                          {[showBranchFilter ? sale.branchName : null, sale.cashierName].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <p className="shrink-0 tabular font-semibold">{mxn(sale.totalCents)}</p>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted">
                        {sale.itemCount} {sale.itemCount === 1 ? 'artículo' : 'artículos'}
                      </span>
                      <Button variant="ghost" type="button" className="h-9 px-3" onClick={() => setOpenId(open ? null : sale.id)}>
                        {open ? 'Ocultar' : 'Detalle'}
                      </Button>
                    </div>
                    {open ? (
                      <ul className="mt-3 space-y-2 rounded-[10px] bg-surface-secondary/70 p-3 text-sm">
                        {sale.items.map((item) => (
                          <li key={item.id} className="flex items-start justify-between gap-3">
                            <span>
                              <span className="tabular font-semibold">{item.qty}</span> {item.name}
                              {item.note ? <span className="block text-xs text-muted">{item.note}</span> : null}
                            </span>
                            <span className="shrink-0 tabular">{mxn(item.lineTotalCents)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <TableScroll>
              <table className="hidden w-full text-sm md:table">
                <thead className="bg-surface-secondary text-left text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Cuenta</th>
                    <th className="px-4 py-3 font-medium">Fecha</th>
                    {showBranchFilter ? <th className="px-4 py-3 font-medium">Sucursal</th> : null}
                    <th className="px-4 py-3 font-medium">Cajero</th>
                    <th className="px-4 py-3 font-medium">Pago</th>
                    <th className="px-4 py-3 font-medium">Pedido</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((sale) => {
                    const open = openId === sale.id;
                    const columns = showBranchFilter ? 8 : 7;
                    return (
                      <Fragment key={sale.id}>
                        <tr className="border-t border-border">
                          <td className="px-4 py-3 font-semibold">
                            {ticketLabel(sale)}
                            {sale.tableLabel ? <span className="ml-2 font-normal text-muted">{sale.tableLabel}</span> : null}
                            {sale.status !== 'paid' ? (
                              <span className="ml-2 text-xs font-medium text-danger">{statusLabel(sale.status)}</span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-muted">{dateTime(sale.createdAt)}</td>
                          {showBranchFilter ? <td className="px-4 py-3">{sale.branchName}</td> : null}
                          <td className="px-4 py-3">{sale.cashierName ?? '—'}</td>
                          <td className="px-4 py-3">{payLabel(sale.paymentMethod)}</td>
                          <td className="px-4 py-3 text-muted">
                            {sale.itemCount} {sale.itemCount === 1 ? 'artículo' : 'artículos'}
                          </td>
                          <td className="px-4 py-3 text-right tabular font-semibold">{mxn(sale.totalCents)}</td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="ghost" type="button" onClick={() => setOpenId(open ? null : sale.id)}>
                              {open ? 'Ocultar' : 'Detalle'}
                            </Button>
                          </td>
                        </tr>
                        {open ? (
                          <tr className="border-t border-border bg-surface-secondary/60">
                            <td colSpan={columns} className="px-4 py-4">
                              <table className="w-full text-sm">
                                <thead className="text-left text-muted">
                                  <tr>
                                    <th className="pb-2 font-medium">Cant.</th>
                                    <th className="pb-2 font-medium">Producto</th>
                                    <th className="pb-2 text-right font-medium">c/u</th>
                                    <th className="pb-2 text-right font-medium">Importe</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {sale.items.map((item) => (
                                    <tr key={item.id} className="border-t border-border/70">
                                      <td className="py-2 pr-3 tabular">{item.qty}</td>
                                      <td className="py-2">
                                        {item.name}
                                        {item.note ? <span className="block text-xs text-muted">{item.note}</span> : null}
                                      </td>
                                      <td className="py-2 text-right tabular text-muted">{mxn(item.unitPriceCents)}</td>
                                      <td className="py-2 text-right tabular font-medium">{mxn(item.lineTotalCents)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          </>
        )}
      </Panel>

      {data && data.pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <Button variant="secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
            Anterior
          </Button>
          <span className="text-muted">
            Página {data.page} de {data.pageCount} · {data.totals.count} tickets
          </span>
          <Button
            variant="secondary"
            onClick={() => setPage((p) => Math.min(data.pageCount, p + 1))}
            disabled={page >= data.pageCount || loading}
          >
            Siguiente
          </Button>
        </div>
      ) : null}
    </div>
  );
}
