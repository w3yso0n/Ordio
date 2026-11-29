'use client';

import { FormEvent, useState, useSyncExternalStore } from 'react';
import { api, saveSession } from '@/lib/api';
import { Button, Field, Input } from '@/components/ui';

function noopSubscribe() {
  return () => {};
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
        body: JSON.stringify({ email, password }),
      });
      saveSession(data);
      window.location.href = '/dashboard';
    } catch (err) {
      const message = (err as Error).message;
      setError(
        /invalid credentials/i.test(message)
          ? 'Correo o contraseña incorrectos.'
          : /inactive user/i.test(message)
            ? 'Este usuario está desactivado. Pide a un administrador que lo active.'
            : message,
      );
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-6">
      <form onSubmit={onSubmit} autoComplete="off" className="w-full max-w-sm space-y-6">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] text-brand">ORDIO</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Entrar al panel</h1>
          <p className="mt-1 text-sm text-muted">Administra catálogo, cajeros y ventas del día.</p>
        </div>
        {notice ? (
          <p role="status" className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            {notice}
          </p>
        ) : null}
        <Field label="Correo">
          <Input
            type="email"
            name="ordio-admin-email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </Field>
        <Field label="Contraseña" error={error || undefined}>
          <Input
            type="password"
            name="ordio-admin-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>
        <Button type="submit" className="w-full h-11" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
    </main>
  );
}
