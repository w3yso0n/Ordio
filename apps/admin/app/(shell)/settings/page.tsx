'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BUSINESS_TYPES } from '@ordio/shared';
import { api } from '@/lib/api';
import { refreshMe, type Organization } from '@/lib/hooks';
import { Alert, Button, Field, Input, LoadError, PageHeader, Panel, Select } from '@/components/ui';

type Settings = {
  organization: Organization;
  canEdit: boolean;
  branches: Array<{ id: string; name: string; activationCode: string | null }>;
};

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-foreground md:text-base">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-brand' : 'bg-border'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-7' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function CodeCard({ name, code, showName }: { name: string; code: string | null; showName: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Sin permiso de portapapeles: el código igual está a la vista. */
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-secondary/60 px-4 py-3">
      <div className="min-w-0">
        {showName ? <div className="truncate text-xs font-medium text-muted">{name}</div> : null}
        <div className="font-mono text-2xl font-bold tracking-[0.12em] text-foreground">{code ?? '—'}</div>
      </div>
      {code ? (
        <Button type="button" variant="secondary" onClick={() => void copy()}>
          {copied ? 'Copiado ✓' : 'Copiar'}
        </Button>
      ) : null}
    </div>
  );
}

export default function SettingsPage() {
  const [data, setData] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordNote, setPasswordNote] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const apply = useCallback((next: Settings) => {
    setData(next);
    setName(next.organization.name);
    setBusinessType(next.organization.businessType ?? '');
  }, []);

  const load = useCallback(async () => {
    apply(await api('/admin/settings'));
  }, [apply]);

  useEffect(() => {
    Promise.resolve()
      .then(load)
      .catch((err: Error) => setLoadError(err.message));
  }, [load]);

  async function save(patch: Partial<Organization>, note: string) {
    setError('');
    setSavedNote('');
    setBusy(true);
    try {
      apply(await api('/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) }));
      await refreshMe();
      setSavedNote(note);
      // El menú depende del modo y del nombre: recarga para que se vea al instante.
      if ('simpleMode' in patch || 'name' in patch) window.location.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function onSaveBusiness(e: FormEvent) {
    e.preventDefault();
    if (!data) return;
    const patch: Partial<Organization> = {};
    if (name.trim() !== data.organization.name) patch.name = name.trim();
    if ((businessType || null) !== data.organization.businessType) patch.businessType = businessType || null;
    if (Object.keys(patch).length === 0) {
      setSavedNote('No hay cambios.');
      return;
    }
    void save(patch, 'Guardado.');
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError('');
    setPasswordNote('');
    if (newPassword.length < 6) {
      setPasswordError('La contraseña nueva debe tener al menos 6 caracteres.');
      return;
    }
    setBusy(true);
    try {
      await api('/admin/settings/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordNote('Listo, tu contraseña cambió.');
    } catch (err) {
      setPasswordError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const org = data?.organization;
  const canEdit = data?.canEdit ?? false;
  const branches = data?.branches ?? [];

  return (
    <div className="max-w-3xl">
      <PageHeader title="Ajustes" description="Tu negocio, el código para la caja y tu contraseña." />
      {loadError ? <LoadError message={loadError} onRetry={() => void load().catch(() => undefined)} /> : null}

      <Panel className="p-5 md:p-6">
        <SectionTitle
          title="Código para la caja"
          description={
            branches.length > 1
              ? 'Cada sucursal tiene su código. En el celular abre la Caja y escríbelo para empezar a vender.'
              : 'En el celular abre la Caja y escribe este código para empezar a vender. Puedes usarlo en varios teléfonos.'
          }
        />
        <div className="grid gap-3">
          {branches.map((branch) => (
            <CodeCard key={branch.id} name={branch.name} code={branch.activationCode} showName={branches.length > 1} />
          ))}
          {!data && !loadError ? <div className="h-16 animate-pulse rounded-xl bg-surface-secondary" /> : null}
        </div>
      </Panel>

      {org ? (
        <>
          <Panel className="mt-5 p-5 md:mt-6 md:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground md:text-base">Modo sencillo</h2>
                <p className="mt-1 text-sm text-muted">
                  {org.simpleMode
                    ? 'Solo ves lo básico: Hoy, Caja, Ventas, Productos y Ajustes. Apágalo para ver sucursales, usuarios, suministros y pedidos.'
                    : 'Ves todo el panel. Préndelo si solo necesitas ver ventas del día y tus productos.'}
                </p>
              </div>
              <Toggle
                label="Modo sencillo"
                checked={org.simpleMode}
                disabled={!canEdit || busy}
                onChange={(next) => void save({ simpleMode: next }, next ? 'Modo sencillo activado.' : 'Panel completo activado.')}
              />
            </div>
          </Panel>

          <Panel className="mt-5 p-5 md:mt-6 md:p-6">
            <SectionTitle title="Tu negocio" description="El nombre sale en los tickets y sirve para entrar al panel." />
            {error ? <Alert>{error}</Alert> : null}
            <form onSubmit={onSaveBusiness} className="grid gap-4 md:grid-cols-2">
              <Field label="Nombre del negocio">
                <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} required minLength={2} />
              </Field>
              <Field label="Giro">
                <Select value={businessType} onChange={(e) => setBusinessType(e.target.value)} disabled={!canEdit}>
                  <option value="">Sin especificar</option>
                  {BUSINESS_TYPES.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {canEdit ? (
                <div className="flex items-center gap-3 md:col-span-2">
                  <Button type="submit" disabled={busy}>
                    Guardar
                  </Button>
                  {savedNote ? <span className="text-sm text-success">{savedNote}</span> : null}
                </div>
              ) : (
                <p className="text-sm text-muted md:col-span-2">Solo el dueño puede cambiar estos datos.</p>
              )}
            </form>
          </Panel>
        </>
      ) : null}

      <Panel className="mt-5 p-5 md:mt-6 md:p-6">
        <SectionTitle title="Tu contraseña" />
        <form onSubmit={(e) => void onChangePassword(e)} className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Contraseña actual">
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="Contraseña nueva" error={passwordError || undefined}>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Cambiar
          </Button>
        </form>
        {passwordNote ? <p className="mt-3 text-sm text-success">{passwordNote}</p> : null}
      </Panel>
    </div>
  );
}
