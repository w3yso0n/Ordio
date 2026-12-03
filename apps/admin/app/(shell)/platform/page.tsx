'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BUSINESS_TYPES } from '@ordio/shared';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { Alert, Button, EmptyState, Field, Input, LoadError, PageHeader, Panel, Select } from '@/components/ui';

type Business = {
  id: string;
  name: string;
  businessType: string | null;
  simpleMode: boolean;
  createdAt: string;
  branchCount: number;
  activationCodes: string;
  ownerName: string | null;
  ownerEmail: string | null;
  salesCount: number;
  lastSaleAt: string | null;
};

type Created = {
  organization: { id: string; name: string };
  branch: { activationCode: string };
  owner: { displayName: string; email: string | null };
};

const typeLabel = (id: string | null) => BUSINESS_TYPES.find((t) => t.id === id)?.label ?? 'Sin giro';

const emptyForm = { name: '', businessType: 'tacos', ownerName: '', ownerEmail: '', password: '', activationCode: '' };

export default function PlatformPage() {
  const me = useMe();
  const [list, setList] = useState<Business[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<(Created & { password: string }) | null>(null);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setList(await api('/platform/businesses'));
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
    setBusy(true);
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
      setBusy(false);
    }
  }

  if (me && !me.isPlatformAdmin) {
    return (
      <Panel>
        <EmptyState title="Sin acceso" description="Esta sección es solo para quien administra la plataforma." />
      </Panel>
    );
  }

  return (
    <div>
      <PageHeader
        title="Negocios"
        description="Cada negocio está separado: no ve las ventas, productos ni cajas de los demás."
        action={
          <Button type="button" className="w-full md:w-auto" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cerrar' : '+ Nuevo negocio'}
          </Button>
        }
      />
      {loadError ? <LoadError message={loadError} /> : null}

      {created ? (
        <Panel className="mb-5 border-success/40 p-5 md:p-6">
          <div className="text-xs font-bold tracking-[0.16em] text-success">NEGOCIO CREADO</div>
          <h2 className="mt-1 text-xl font-semibold">{created.organization.name}</h2>
          <p className="mt-1 text-sm text-muted">Pásale estos datos al dueño:</p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-surface-secondary/70 p-3">
              <dt className="text-xs text-muted">Código de la caja</dt>
              <dd className="font-mono text-xl font-bold tracking-widest">{created.branch.activationCode}</dd>
            </div>
            <div className="rounded-xl bg-surface-secondary/70 p-3">
              <dt className="text-xs text-muted">Entrar al panel con</dt>
              <dd className="truncate font-semibold">{created.owner.email ?? created.organization.name}</dd>
            </div>
            <div className="rounded-xl bg-surface-secondary/70 p-3">
              <dt className="text-xs text-muted">Contraseña</dt>
              <dd className="font-mono font-semibold">{created.password}</dd>
            </div>
          </dl>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => setCreated(null)}>
            Ya lo anoté
          </Button>
        </Panel>
      ) : null}

      {showForm ? (
        <Panel className="mb-5 p-5 md:p-6">
          <h2 className="text-lg font-semibold md:text-base">Nuevo negocio</h2>
          <p className="mt-1 text-sm text-muted">
            Se crea con una sucursal, una caja lista para vender y categorías de ejemplo según el giro. Empieza en
            modo sencillo.
          </p>
          {error ? (
            <div className="mt-4">
              <Alert>{error}</Alert>
            </div>
          ) : null}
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
              <Button type="submit" className="h-12 w-full text-base md:h-10 md:w-auto md:text-sm" disabled={busy}>
                {busy ? 'Creando…' : 'Crear negocio'}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel>
        {list && list.length === 0 ? (
          <EmptyState title="Aún no hay negocios" description="Crea el primero con “Nuevo negocio”." />
        ) : (
          <ul className="divide-y divide-border">
            {(list ?? []).map((b) => (
              <li key={b.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between md:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{b.name}</span>
                    <span className="rounded-full bg-surface-secondary px-2 py-0.5 text-[11px] font-semibold text-muted">
                      {typeLabel(b.businessType)}
                    </span>
                    {b.simpleMode ? (
                      <span className="rounded-full bg-brand-muted px-2 py-0.5 text-[11px] font-semibold text-brand-pressed">
                        Sencillo
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted">
                    {b.ownerName ?? 'Sin dueño'}
                    {b.ownerEmail ? ` · ${b.ownerEmail}` : ''} · {b.branchCount}{' '}
                    {b.branchCount === 1 ? 'sucursal' : 'sucursales'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-sm">
                  <div className="text-right">
                    <div className="font-mono font-semibold tracking-wider">{b.activationCodes || '—'}</div>
                    <div className="text-xs text-muted">código caja</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular font-semibold">{b.salesCount}</div>
                    <div className="text-xs text-muted">
                      {b.lastSaleAt ? `última ${dateTime(b.lastSaleAt)}` : 'sin ventas'}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
