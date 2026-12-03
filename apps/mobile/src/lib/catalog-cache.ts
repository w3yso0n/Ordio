import { kvGetJson, kvSetJson } from './kv';
import { saveDeviceContext } from './local-checks';

export type CatalogProduct = {
  id: string;
  name: string;
  priceCents: number;
  categoryId: string;
  isPinned: boolean;
  /** Opciones a elegir al tocarlo (ej. Verde, Rojo, Negro). */
  options?: string[];
};

export type CatalogCategory = { id: string; name: string };

export type CachedCatalog = {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  /** Nombre del negocio y la sucursal para el ticket. */
  business?: { name: string | null; branchName: string | null } | null;
};

const KEY = 'catalog';

export function loadCachedCatalog(): CachedCatalog | null {
  return kvGetJson<CachedCatalog>(KEY);
}

export function saveCachedCatalog(catalog: CachedCatalog) {
  kvSetJson(KEY, catalog);
  if (catalog.business?.name || catalog.business?.branchName) {
    saveDeviceContext({
      businessName: catalog.business.name ?? undefined,
      branchName: catalog.business.branchName ?? undefined,
    });
  }
}

export function parseCatalogSnapshot(data: {
  products?: Array<{
    id: string;
    name: string;
    priceCents: number;
    categoryId: string;
    isPinned?: boolean;
    isActive?: boolean;
    options?: string[] | null;
  }>;
  categories?: Array<{ id: string; name: string; isActive?: boolean }>;
  business?: { name: string | null; branchName: string | null } | null;
}): CachedCatalog {
  return {
    business: data.business ?? null,
    products: (data.products ?? [])
      .filter((p) => p.isActive !== false)
      .map((p) => ({
        id: p.id,
        name: p.name,
        priceCents: p.priceCents,
        categoryId: p.categoryId,
        isPinned: Boolean(p.isPinned),
        options: Array.isArray(p.options) && p.options.length ? p.options : undefined,
      })),
    categories: (data.categories ?? [])
      .filter((c) => c.isActive !== false)
      .map((c) => ({ id: c.id, name: c.name })),
  };
}

export function patchCachedPin(productId: string, isPinned: boolean) {
  const current = loadCachedCatalog();
  if (!current) return;
  saveCachedCatalog({
    ...current,
    products: current.products.map((item) => (item.id === productId ? { ...item, isPinned } : item)),
  });
}

export type CachedCashier = { id: string; displayName: string; pinHash?: string | null };

const CASHIERS_KEY = 'cashiers';

export function loadCachedCashiers(): CachedCashier[] {
  return kvGetJson<CachedCashier[]>(CASHIERS_KEY) ?? [];
}

export function saveCachedCashiers(cashiers: Array<{ id: string; displayName: string; pinHash?: string | null }>) {
  kvSetJson(
    CASHIERS_KEY,
    cashiers.map((c) => ({ id: c.id, displayName: c.displayName, pinHash: c.pinHash ?? null })),
  );
}
