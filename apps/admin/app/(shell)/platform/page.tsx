'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BUSINESS_TYPES } from '@ordio/shared';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { enterBusiness, listBusinesses, type Business } from '@/lib/platform';
import { Alert, Button, EmptyState, Field, Input, LoadError, PageHeader, Panel, Select } from '@/components/ui';

type Created = {
  organization: { id: string; name: string };
  branch: { activationCode: string };
  owner: { displayName: string; email: string | null };
};

const typeLabel = (id: string | null) => BUSINESS_TYPES.find((t) => t.id === id)?.label ?? 'Sin giro';

const emptyForm = { name: '', businessType: 'tacos', ownerName: '', ownerEmail: '', password: '', activationCode: '' };

function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'brand' | 'success' }) {
  const styles = {
    neutral: 'bg-surface-secondary text-muted',
    brand: 'bg-brand-muted text-brand-pressed',
    success: 'bg-success/10 text-success',
  }[tone];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${styles}`}>{children}</span>;
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-secondary/70 px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="truncate text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export default function SystemPage() {
  const me = useMe();
  const [list, setList] = useState<Business[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [created, setCreated] = useState<(Created & { password: string }) | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setList(await listBusinesses());
  }, []);

  useEffect(() => {
    Promise.resolve()
      .then(load)
      .catch((err: Error) => setLoadError(err.message));
  }, [load]);

  const set = (key: keyof typeof emptyForm) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy('create');
    try {
      const result: Created = await api('/platform/businesses', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          ownerEmail: form.ownerEmail.trim() || null,
          activationCode: form.activationCode.trim() || null,
        }),
      });
      setCreated({ ...result, password: form.password });
      setForm(emptyForm);
      setShowForm(false);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function toggleSimple(b: Business) {
    setError('');
    setBusy(b.id);
    try {
      await api(`/platform/businesses/${b.id}`, { method: 'PATCH', body: JSON.stringify({ simpleMode: !b.simpleMode }) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function enter(b: Business) {
    setError('');
    setBusy(b.id);
    try {
      await enterBusiness(b.id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  if (me && !me.isPlatformAdmin) {
    return (
      <Panel>
        <EmptyState title="Sin acceso" description="Esta sección es solo para quien administra la plataforma." />
      </Panel>
    );
  }

  const rows = (list ?? []).filter((b) => b.name.toLowerCase().includes(query.trim().toLowerCase()));
  const totalSales = (list ?? []).reduce((sum, b) => sum + b.salesCount, 0);

  return (
    <div>
      <PageHeader
        title="Sistema"
        description="Todas las empresas de la plataforma. Cada una está separada: no ve las ventas, productos ni cajas de las demás."
        action={
          <Button type="button" className="w-full md:w-auto" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cerrar' : '+ Nueva empresa'}
          </Button>
        }
      />
      {loadError ? <LoadError message={loadError} /> : null}
      {error ? <Alert>{error}</Alert> : null}

      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="Empresas" value={list?.length ?? '—'} />
        <Stat label="Sucursales" value={list ? list.reduce((s, b) => s + b.branchCount, 0) : '—'} />
        <Stat label="Ventas totales" value={list ? totalSales : '—'} />
      </div>

      {created ? (
        <Panel className="mb-5 border-success/40 p-5 md:p-6">
          <div className="text-xs font-bold tracking-[0.16em] text-success">EMPRESA CREADA</div>
          <h2 className="mt-1 text-xl font-semibold">{created.organization.name}</h2>
          <p className="mt-1 text-sm text-muted">Pásale estos datos al dueño:</p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <Stat label="Código de la caja" value={<span className="font-mono tracking-widest">{created.branch.activationCode}</span>} />
            <Stat label="Entrar al panel con" value={created.owner.email ?? created.organization.name} />
            <Stat label="Contraseña" value={<span className="font-mono">{created.password}</span>} />
          </dl>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => setCreated(null)}>
            Ya lo anoté
          </Button>
        </Panel>
      ) : null}

      {showForm ? (
        <Panel className="mb-5 p-5 md:p-6">
          <h2 className="text-lg font-semibold md:text-base">Nueva empresa</h2>
          <p className="mt-1 text-sm text-muted">
            Se crea con una sucursal, una caja lista para vender y categorías de ejemplo según el giro. Empieza en modo
            sencillo.
          </p>
          <form onSubmit={(e) => void onCreate(e)} className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label="Nombre del negocio">
              <Input value={form.name} onChange={set('name')} placeholder="Ej. Nevería La Luna" required minLength={2} />
            </Field>
            <Field label="Giro">
              <Select value={form.businessType} onChange={set('businessType')}>
                {BUSINESS_TYPES.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nombre del dueño">
              <Input value={form.ownerName} onChange={set('ownerName')} required />
            </Field>
            <Field label="Correo del dueño (opcional)">
              <Input
                type="email"
                value={form.ownerEmail}
                onChange={set('ownerEmail')}
                placeholder="Puede entrar solo con el nombre del negocio"
                autoCapitalize="none"
              />
            </Field>
            <Field label="Contraseña para el panel">
              <Input value={form.password} onChange={set('password')} required minLength={6} autoComplete="off" />
            </Field>
            <Field label="Código de la caja (opcional)">
              <Input
                value={form.activationCode}
                onChange={set('activationCode')}
                placeholder="Se genera solo, ej. LUNA"
                autoCapitalize="characters"
                className="uppercase"
              />
            </Field>
            <div className="md:col-span-2">
              <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy === 'create'}>
                {busy === 'create' ? 'Creando…' : 'Crear empresa'}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      {list && list.length > 4 ? (
        <div className="mb-4">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar empresa…" />
        </div>
      ) : null}

      {list && list.length === 0 ? (
        <Panel>
          <EmptyState title="Aún no hay empresas" description="Crea la primera con “Nueva empresa”." />
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((b) => (
            <Panel key={b.id} className={`p-4 md:p-5 ${b.isCurrent ? 'border-brand' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">{b.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge>{typeLabel(b.businessType)}</Badge>
                    {b.isHome ? <Badge tone="brand">Tu empresa</Badge> : null}
                    {b.isCurrent ? <Badge tone="success">Estás aquí</Badge> : null}
                  </div>
                </div>
                {b.isCurrent ? null : (
                  <Button type="button" onClick={() => void enter(b)} disabled={busy === b.id} className="shrink-0">
                    {busy === b.id ? 'Entrando…' : 'Entrar ›'}
                  </Button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat label="Dueño" value={b.ownerName ?? '—'} />
                <Stat label="Entra con" value={b.ownerEmail ?? b.name} />
                <Stat label="Código caja" value={<span className="font-mono tracking-wider">{b.activationCodes || '—'}</span>} />
                <Stat label="Sucursales" value={b.branchCount} />
                <Stat label="Ventas" value={b.salesCount} />
                <Stat label="Última venta" value={b.lastSaleAt ? dateTime(b.lastSaleAt) : 'Sin ventas'} />
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
                <div className="min-w-0 text-sm">
                  <div className="font-semibold">Modo sencillo</div>
                  <div className="text-xs text-muted">
                    {b.simpleMode ? 'El dueño ve solo lo básico (sin sucursales ni usuarios).' : 'El dueño ve el panel completo.'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={b.simpleMode}
                  aria-label={`Modo sencillo de ${b.name}`}
                  disabled={busy === b.id}
                  onClick={() => void toggleSimple(b)}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    b.simpleMode ? 'bg-brand' : 'bg-border'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                      b.simpleMode ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
