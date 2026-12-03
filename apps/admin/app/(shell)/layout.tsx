'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getToken, goToLogin } from '@/lib/api';
import { ModeSwitch, useSellMode } from '@/components/mode-switch';
import { ConfirmHost } from '@/components/confirm-dialog';
import { ActingBanner, CompanySwitcher, useBusinessList } from '@/components/company-switcher';
import { isCompanyWide, isSimple, useMe, type Me } from '@/lib/hooks';

type NavItem = {
  href: string;
  label: string;
  /** Solo dueño y admin (administran toda la empresa). El encargado no los ve. */
  company?: boolean;
  /** Se ve también en modo sencillo. */
  simple?: boolean;
  /** Solo para quien administra la plataforma (alta de negocios). */
  platform?: boolean;
};

/** Menú corto: cada sección agrupa pantallas relacionadas, que salen como pestañas arriba. */
type NavLink = NavItem & { tabs?: NavItem[] };

const links: NavLink[] = [
  { href: '/dashboard', label: 'Hoy', simple: true },
  {
    href: '/cash',
    label: 'Caja',
    simple: true,
    tabs: [
      { href: '/cash', label: 'Día', simple: true },
      { href: '/expenses', label: 'Gastos', simple: true },
      { href: '/cuts', label: 'Cortes', simple: true },
    ],
  },
  {
    href: '/sales',
    label: 'Ventas',
    simple: true,
    tabs: [
      { href: '/sales', label: 'Ventas', simple: true },
      { href: '/orders', label: 'Pedidos' },
    ],
  },
  {
    href: '/products',
    label: 'Productos',
    company: true,
    simple: true,
    tabs: [
      { href: '/products', label: 'Productos', company: true, simple: true },
      { href: '/supplies', label: 'Suministros', company: true },
    ],
  },
  {
    href: '/settings',
    label: 'Ajustes',
    simple: true,
    tabs: [
      { href: '/settings', label: 'Negocio', simple: true },
      { href: '/users', label: 'Usuarios', company: true },
    ],
  },
  { href: '/platform', label: 'Sistema', platform: true },
];

function canSee(item: NavItem, me: Me | null) {
  // Mientras carga se muestran solo las comunes, para no enseñar de más al encargado.
  // El admin de plataforma ve todo el panel en cualquier empresa.
  const simple = isSimple(me) && !me?.isPlatformAdmin;
  if (item.platform) return Boolean(me?.isPlatformAdmin);
  if (item.company && !isCompanyWide(me)) return false;
  return !simple || Boolean(item.simple);
}

function visibleLinks(me: Me | null) {
  return links.filter((link) => canSee(link, me));
}

/** Sección del menú a la que pertenece la página (ej. /expenses → Caja). */
function sectionOf(pathname: string) {
  return links.find((link) => link.href === pathname || link.tabs?.some((tab) => tab.href === pathname));
}

/** Pestañas de la sección actual (Caja: Día · Gastos · Cortes). Solo si hay más de una visible. */
function SectionTabs({ pathname, me }: { pathname: string; me: Me | null }) {
  const tabs = (sectionOf(pathname)?.tabs ?? []).filter((tab) => canSee(tab, me));
  if (tabs.length < 2) return null;
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-surface-secondary p-1 md:inline-flex" aria-label="Secciones">
      {tabs.map((tab) => {
        const active = tab.href === pathname;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-colors md:flex-none ${
              active ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

function roleText(me: Me | null) {
  if (!me) return '';
  if (me.role === 'owner') return 'Dueño';
  if (me.role === 'admin') return 'Admin';
  return 'Encargado de sucursal';
}

const tabLinks = [
  { href: '/dashboard', label: 'Hoy' },
  { href: '/cash', label: 'Caja' },
  { href: '/sales', label: 'Ventas' },
];

function linkActive(pathname: string, href: string) {
  return sectionOf(pathname)?.href === href;
}

function signOut() {
  goToLogin();
}

function SignOutButton({ me }: { me: Me | null }) {
  return (
    <div className="mt-auto border-t border-border pt-4">
      {me ? (
        <div className="mb-2 px-3">
          <div className="truncate text-sm font-medium text-foreground">{me.actingAs?.displayName ?? me.displayName}</div>
          <div className="text-xs text-muted">{me.actingAs ? 'Sistema (admin de plataforma)' : roleText(me)}</div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={signOut}
        className="w-full rounded-[10px] px-3 py-2.5 text-left text-sm font-medium text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
      >
        Cerrar sesión
      </button>
    </div>
  );
}

function NavLinks({
  pathname,
  me,
  onNavigate,
}: {
  pathname: string;
  me: Me | null;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1">
      {visibleLinks(me).map((link) => {
        const active = linkActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            className={`rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors ${
              active ? 'bg-brand-muted text-brand' : 'text-muted hover:bg-surface-secondary hover:text-foreground'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const me = useMe();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = sectionOf(pathname)?.label ?? 'Administración';
  const moreActive = !tabLinks.some((link) => linkActive(pathname, link.href));
  const sell = useSellMode();
  const businesses = useBusinessList(Boolean(me?.isPlatformAdmin));

  useEffect(() => {
    if (!getToken()) goToLogin();
  }, []);

  // Cierra el menú móvil al cambiar de página (ajuste de estado durante el render, sin efecto).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <div className="min-h-dvh bg-background text-foreground md:flex">
      <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-border bg-surface px-4 py-6 md:sticky md:top-0 md:flex md:h-dvh">
        <div className="mb-8 px-2">
          <div className="text-[11px] font-bold tracking-[0.18em] text-brand">ORDIO</div>
          {me?.isPlatformAdmin ? (
            <div className="mt-3">
              <CompanySwitcher me={me} list={businesses} />
            </div>
          ) : (
            <div className="mt-1 truncate text-base font-semibold text-foreground">
              {me?.organization?.name ?? 'Administración'}
            </div>
          )}
          {isSimple(me) ? <div className="mt-1 text-xs text-muted">Modo sencillo</div> : null}
        </div>
        {sell.available ? (
          <div className="mb-6">
            <ModeSwitch onSell={() => void sell.start()} busy={sell.busy} />
          </div>
        ) : null}
        <NavLinks pathname={pathname} me={me} />
        <SignOutButton me={me} />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <div className="text-[10px] font-bold tracking-[0.18em] text-brand">ORDIO</div>
          <div className="truncate text-base font-semibold">{current}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {sell.available ? (
            <button
              type="button"
              onClick={() => void sell.start()}
              disabled={sell.busy}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {sell.busy ? 'Abriendo…' : 'Vender'}
              <span aria-hidden="true">›</span>
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-border text-foreground"
            aria-label="Abrir menú"
            onClick={() => setMenuOpen(true)}
          >
            <span className="flex flex-col gap-1.5" aria-hidden="true">
              <span className="block h-0.5 w-5 rounded-full bg-foreground" />
              <span className="block h-0.5 w-5 rounded-full bg-foreground" />
              <span className="block h-0.5 w-5 rounded-full bg-foreground" />
            </span>
          </button>
        </div>
      </header>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Cerrar menú"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute right-0 top-0 flex h-full w-[min(20rem,88vw)] flex-col bg-surface px-4 py-5 shadow-xl pt-[max(1.25rem,env(safe-area-inset-top))]">
            <div className="mb-6 flex items-center justify-between px-2">
              <div>
                <div className="text-[11px] font-bold tracking-[0.18em] text-brand">ORDIO</div>
                <div className="mt-1 truncate text-sm text-muted">{me?.organization?.name ?? 'Menú'}</div>
              </div>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-muted"
                aria-label="Cerrar menú"
                onClick={() => setMenuOpen(false)}
              >
                ✕
              </button>
            </div>
            {me?.isPlatformAdmin ? (
              <div className="mb-5 px-2">
                <CompanySwitcher me={me} list={businesses} />
              </div>
            ) : null}
            {sell.available ? (
              <div className="mb-5">
                <ModeSwitch onSell={() => void sell.start()} busy={sell.busy} />
              </div>
            ) : null}
            <NavLinks pathname={pathname} me={me} onNavigate={() => setMenuOpen(false)} />
            <SignOutButton me={me} />
          </div>
        </div>
      ) : null}

      <main className="w-full min-w-0 flex-1 p-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:max-w-6xl md:p-8">
        {me ? <ActingBanner me={me} list={businesses} /> : null}
        <SectionTabs pathname={pathname} me={me} />
        {children}
      </main>
      {sell.picker}
      <ConfirmHost />

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {tabLinks.map((link) => {
            const active = linkActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-brand' : 'text-muted'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <button
            type="button"
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              moreActive ? 'text-brand' : 'text-muted'
            }`}
            onClick={() => setMenuOpen(true)}
          >
            Más
          </button>
        </div>
      </nav>
    </div>
  );
}
