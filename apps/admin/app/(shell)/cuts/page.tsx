'use client';

import { BranchSelect, useCashDay } from '@/lib/cash';
import { dateTime, mxn } from '@/lib/format';
import { EmptyState, LoadError, PageHeader, Panel } from '@/components/ui';

/** Cortes anteriores: fondo, lo que debía haber, lo contado y la diferencia de cada día cerrado. */
export default function CutsPage() {
  const { branches, branchId, setBranchId, data, loadError } = useCashDay();
  const history = data?.history ?? [];
  const diffClass = (cents: number | null) =>
    (cents ?? 0) < 0 ? 'text-danger' : (cents ?? 0) > 0 ? 'text-warning' : 'text-success';

  return (
    <div>
      <PageHeader title="Cortes" description="Cada día cerrado: cuánto debía haber en el cajón y cuánto contaron." />
      {loadError ? <LoadError message={loadError} /> : null}
      <BranchSelect branches={branches} branchId={branchId} onChange={setBranchId} />

      <Panel className="overflow-hidden">
        {!data ? (
          <div className="p-6 text-sm text-muted">Cargando…</div>
        ) : history.length === 0 ? (
          <EmptyState title="Aún no hay cortes" description="Cuando cierres un día en Caja, queda aquí." />
        ) : (
          <>
            <ul className="md:hidden">
              {history.map((row) => (
                <li key={row.id} className="border-t border-border px-4 py-3 first:border-t-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-medium">{row.closedAt ? dateTime(row.closedAt) : '—'}</p>
                    <span className={`tabular text-sm font-semibold ${diffClass(row.differenceCents)}`}>
                      {mxn(row.differenceCents ?? 0)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    Debía haber {mxn(row.expectedClosingCents ?? 0)} · contaron {mxn(row.declaredClosingCents ?? 0)}
                  </p>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-surface-secondary text-left text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Cierre</th>
                  <th className="px-4 py-3 text-right font-medium">Fondo</th>
                  <th className="px-4 py-3 text-right font-medium">Debía haber</th>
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
                    <td className={`px-4 py-3 text-right tabular font-semibold ${diffClass(row.differenceCents)}`}>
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
