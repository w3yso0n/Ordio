'use client';

import { FormEvent, useState, useSyncExternalStore } from 'react';
import { api, saveSession } from '@/lib/api';
import { Button, Field, Input } from '@/components/ui';

function noopSubscribe() {
  return () => {};
}

const LAST_KEY = 'ordio_last_identifier';

export default function LoginPage() {
  const remembered = useSyncExternalStore(
    noopSubscribe,
    () => localStorage.getItem(LAST_KEY) ?? '',
    () => '',
  );
  const [identifier, setIdentifier] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const value = identifier ?? remembered;

  const expired = useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).has('expired'),
    () => false,
  );
  const notice = expired ? 'Tu sesión venció. Vuelve a entrar.' : '';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: value.trim(), password }),
      });
      saveSession(data);
      localStorage.setItem(LAST_KEY, value.trim());
      window.location.href = '/dashboard';
    } catch (err) {
      const message = (err as Error).message;
      setError(
        /invalid credentials/i.test(message)
          ? 'Datos incorrectos. Revisa el nombre del negocio (o correo) y la contraseña.'
          : /inactive user/i.test(message)
            ? 'Este usuario está desactivado. Pide al dueño que lo active.'
            : message,
      );
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-10">
      <form onSubmit={onSubmit} className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-3xl font-black text-white shadow-sm">
            o
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Entra a tu negocio</h1>
          <p className="mt-1 text-sm text-muted">Ventas, caja y productos desde el celular o la compu.</p>
        </div>

        {notice ? (
          <p role="status" className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            {notice}
          </p>
        ) : null}

        <div className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm">
          <Field label="Nombre del negocio o correo">
            <Input
              name="username"
              value={value}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Ej. Tacos El Güero"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </Field>
          <Field label="Contraseña" error={error || undefined}>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="pr-20"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-brand"
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </Field>
          <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </Button>
        </div>
        <p className="mt-5 text-center text-xs text-muted">La sesión se queda guardada en este equipo.</p>
      </form>
    </main>
  );
}
