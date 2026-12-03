'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { showBlocked } from '@/lib/blocked';
import { centsToInput, mxn, pesosToCents } from '@/lib/format';
import { useBranches } from '@/lib/hooks';
import { Alert, Button, EmptyState, Field, Input, PageHeader, Panel, Select, LoadError } from '@/components/ui';
import { askConfirm } from '@/components/confirm-dialog';

type Category = { id: string; name: string };
type Product = {
  id: string;
  name: string;
  priceCents: number;
  categoryId: string;
  isPinned?: boolean;
  options?: string[] | null;
  freeRule?: { every: number; categoryId: string } | null;
};

/** "Verde, Rojo, Negro" → ['Verde', 'Rojo', 'Negro'] (vacío = sin opciones). */
function parseOptions(text: string) {
  return text
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export default function ProductsPage() {
  const { branches, branchId, setBranchId, error: branchesError } = useBranches();
  const [loadError, setLoadError] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('35');
  const [categoryId, setCategoryId] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [optionsText, setOptionsText] = useState('');
  /** Promoción «1 gratis por cada N de una categoría». Vacío = sin promoción. */
  const [freeCategoryId, setFreeCategoryId] = useState('');
  const [freeEvery, setFreeEvery] = useState('5');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (id: string) => {
    const [p, c] = await Promise.all([
      api(`/admin/products?branchId=${id}`),
      api(`/admin/categories?branchId=${id}`),
    ]);
    setProducts(p);
    setCategories(c);
    setCategoryId((current) => (c.some((cat: Category) => cat.id === current) ? current : c[0]?.id ?? ''));
  }, []);

  useEffect(() => {
    // Carga en un callback (no dentro del efecto) para no encadenar renders.
    if (branchId) Promise.resolve(branchId).then((id) => load(id)).catch((err: Error) => setLoadError(err.message));
  }, [branchId, load]);

  function onBranchChange(id: string) {
    setBranchId(id);
    setEditingProductId(null);
    setEditingCategoryId(null);
    setCategoryName('');
  }

  function startEdit(p: Product) {
    setEditingProductId(p.id);
    setName(p.name);
    setPrice(centsToInput(p.priceCents));
    setCategoryId(p.categoryId);
    setIsPinned(Boolean(p.isPinned));
    setOptionsText((p.options ?? []).join(', '));
    setFreeCategoryId(p.freeRule?.categoryId ?? '');
    setFreeEvery(String(p.freeRule?.every ?? 5));
    setError('');
    // En el celular el formulario queda arriba: se lleva la vista ahí para que se note.
    document.getElementById('product-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function cancelEdit() {
    setEditingProductId(null);
    setName('');
    setPrice('35');
    setIsPinned(false);
    setOptionsText('');
    setFreeCategoryId('');
    setFreeEvery('5');
  }

  async function togglePin(p: Product) {
    setError('');
    try {
      await api(`/admin/products/${p.id}?branchId=${branchId}`, {
        method: 'PUT',
        body: JSON.stringify({ categoryId: p.categoryId, name: p.name, priceCents: p.priceCents, isPinned: !p.isPinned }),
      });
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    }
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!branchId) {
      showBlocked('No se puede agregar un producto: primero crea una sucursal en Ajustes.', setError);
      return;
    }
    if (!categoryId) {
      showBlocked(
        'No se puede agregar un producto: esta sucursal no tiene categorías. Crea una categoría primero.',
        setError,
      );
      return;
    }
    const priceCents = pesosToCents(price);
    if (priceCents == null) {
      showBlocked('Escribe un precio válido, por ejemplo 35 o 35.50.', setError);
      return;
    }
    try {
      const options = parseOptions(optionsText);
      const every = Number.parseInt(freeEvery, 10);
      if (freeCategoryId && !(every >= 1)) {
        showBlocked('Escribe cada cuántos sale gratis, por ejemplo 5.', setError);
        return;
      }
      const freeRule = freeCategoryId ? { every, categoryId: freeCategoryId } : null;
      const body = { categoryId, name, priceCents, isPinned, options: options.length ? options : null, freeRule };
      if (editingProductId) {
        await api(`/admin/products/${editingProductId}?branchId=${branchId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
      } else {
        await api(`/admin/products?branchId=${branchId}`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      setName('');
      setPrice('35');
      setOptionsText('');
      setFreeCategoryId('');
      setFreeEvery('5');
      setEditingProductId(null);
      setIsPinned(false);
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    }
  }

  async function saveCategory(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!branchId) {
      showBlocked('No se puede agregar una categoría: primero crea una sucursal en Ajustes.', setError);
      return;
    }
    try {
      const body = { name: categoryName };
      if (editingCategoryId) {
        await api(`/admin/categories/${editingCategoryId}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        await api(`/admin/categories?branchId=${branchId}`, { method: 'POST', body: JSON.stringify(body) });
      }
      setCategoryName('');
      setEditingCategoryId(null);
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    }
  }

  async function removeCategory(c: Category) {
    const count = products.filter((p) => p.categoryId === c.id).length;
    if (count) {
      showBlocked(
        `No se puede borrar «${c.name}» porque tiene ${count} ${count === 1 ? 'producto' : 'productos'}. Bórralos o cámbialos de categoría primero.`,
        setError,
      );
      return;
    }
    if (!(await askConfirm({ title: `¿Borrar la categoría «${c.name}»?`, message: 'Ya no saldrá en la caja.', confirmLabel: 'Borrar', tone: 'danger' }))) return;
    setError('');
    try {
      await api(`/admin/categories/${c.id}`, { method: 'DELETE' });
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    }
  }

  async function removeProduct(p: Product) {
    if (!(await askConfirm({ title: `¿Borrar el producto «${p.name}»?`, message: 'Ya no saldrá en la caja. Las ventas pasadas se conservan.', confirmLabel: 'Borrar', tone: 'danger' }))) return;
    setError('');
    try {
      await api(`/admin/products/${p.id}`, { method: 'DELETE' });
      await load(branchId);
    } catch (err) {
      showBlocked((err as Error).message, setError);
    }
  }

  return (
    <div>
      <PageHeader
        title="Productos"
        description="Arma categorías y el catálogo. Marca Frecuente para que salga primero en la caja."
      />
      {loadError || branchesError ? <LoadError message={loadError || branchesError} /> : null}
      {branches.length > 1 ? (
        <Field label="Sucursal">
          <Select value={branchId} onChange={(e) => onBranchChange(e.target.value)}>
            {branches.length === 0 ? <option value="">Sin sucursales — créalas en Ajustes</option> : null}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Categorías</h2>
      <form onSubmit={saveCategory} className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
        <Field label={editingCategoryId ? 'Editar categoría' : 'Nueva categoría'}>
          <Input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Bebidas" required />
        </Field>
        <div className="flex items-end gap-2">
          <Button type="submit">
            {editingCategoryId ? 'Guardar' : 'Agregar'}
          </Button>
          {editingCategoryId ? (
            <Button type="button" variant="secondary" onClick={() => { setEditingCategoryId(null); setCategoryName(''); }}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>
      <Panel className="overflow-hidden mb-8">
        {categories.length === 0 ? (
          <EmptyState title="Sin categorías" description="Agrega al menos una para poder crear productos." />
        ) : (
          <ul>
            {categories.map((c, i) => (
              <li key={c.id} className={`flex items-center justify-between px-4 py-3 ${i > 0 ? 'border-t border-border' : ''}`}>
                <span className="font-medium">{c.name}</span>
                <span className="whitespace-nowrap">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2"
                    onClick={() => {
                      setEditingCategoryId(c.id);
                      setCategoryName(c.name);
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="h-8 px-2"
                    onClick={() => removeCategory(c)}
                  >
                    Borrar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Catálogo</h2>
      <form
        id="product-form"
        onSubmit={saveProduct}
        className={`mb-6 grid scroll-mt-24 grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_7rem_auto_auto] ${
          editingProductId ? 'rounded-xl border border-brand/40 bg-brand-muted/40 p-4' : ''
        }`}
      >
        {editingProductId ? (
          <p className="text-sm font-semibold text-brand sm:col-span-5">
            Editando «{products.find((x) => x.id === editingProductId)?.name}»
          </p>
        ) : null}
        <Field label="Categoría">
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.length === 0 ? <option value="">Sin categorías</option> : null}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nombre">
          <Input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Precio">
          <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        </Field>
        <div className="sm:order-last sm:col-span-5">
          <Field label="Opciones a elegir (opcional, separadas por coma)">
            <Input
              placeholder="Ej. Verde, Rojo, Negro"
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
            />
          </Field>
          <p className="mt-1 text-xs text-muted">
            En la caja, al tocar el producto pregunta cuál y lo pone en la comanda y el ticket.
          </p>
        </div>
        <div className="sm:order-last sm:col-span-5">
          <span className="mb-1 block text-sm font-medium text-muted">Promoción (opcional)</span>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Sale gratis 1 por cada</span>
            <Input
              value={freeEvery}
              onChange={(e) => setFreeEvery(e.target.value.replace(/[^0-9]/g, ''))}
              inputMode="numeric"
              className="w-16! text-center"
              disabled={!freeCategoryId}
              aria-label="Cada cuántos"
            />
            <span>de</span>
            <Select value={freeCategoryId} onChange={(e) => setFreeCategoryId(e.target.value)} className="w-auto! min-w-48">
              <option value="">— sin promoción —</option>
              {categories
                .filter((c) => c.id !== categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </div>
          <p className="mt-1 text-xs text-muted">
            Ej. Consomé: 1 gratis por cada 5 de «Tacos». Se cobra normal y la caja lo pone en $0 sola al llegar a 5.
          </p>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm font-medium text-muted sm:pb-0 sm:self-end sm:h-10">
          <input
            type="checkbox"
            checked={isPinned}
            onChange={(e) => setIsPinned(e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          Frecuente
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit">
            {editingProductId ? 'Guardar' : 'Agregar'}
          </Button>
          {editingProductId ? (
            <Button type="button" variant="secondary" onClick={cancelEdit}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      <Panel className="overflow-hidden">
        {!branchId ? (
          <EmptyState title="Sin sucursal" description="Crea una sucursal en Ajustes." />
        ) : products.length === 0 ? (
          <EmptyState title="Sin productos" description="Agrega el primero con el formulario de arriba." />
        ) : (
          <>
            {/* Celular: tarjetas con los botones a la vista (la tabla escondía Editar a la derecha). */}
            <ul className="md:hidden">
              {products.map((p) => (
                <li key={p.id} className={`border-t border-border px-4 py-3 first:border-t-0 ${editingProductId === p.id ? 'bg-brand-muted/40' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-xs text-muted">{categories.find((c) => c.id === p.categoryId)?.name ?? '—'}</p>
                      {p.options?.length ? <p className="text-xs text-muted">{p.options.join(' · ')}</p> : null}
                      {p.freeRule ? (
                        <p className="text-xs text-success">
                          1 gratis por cada {p.freeRule.every} de {categories.find((c) => c.id === p.freeRule!.categoryId)?.name ?? '—'}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 tabular font-semibold">{mxn(p.priceCents)}</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <Button type="button" variant="secondary" className="h-10 flex-1" onClick={() => startEdit(p)}>
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant={p.isPinned ? 'primary' : 'secondary'}
                      className="h-10 flex-1"
                      onClick={() => void togglePin(p)}
                    >
                      {p.isPinned ? '★ Frecuente' : 'Fijar'}
                    </Button>
                    <Button type="button" variant="danger" className="h-10 px-3" onClick={() => removeProduct(p)}>
                      Borrar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            <table className="hidden w-full text-sm md:table">
              <thead className="bg-surface-secondary text-muted text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Nombre</th>
                  <th className="px-4 py-3 font-medium">Categoría</th>
                  <th className="px-4 py-3 font-medium text-right">Precio</th>
                  <th className="px-4 py-3 font-medium">Caja</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className={`border-t border-border ${editingProductId === p.id ? 'bg-brand-muted/40' : ''}`}>
                    <td className="px-4 py-3 font-medium">
                      {p.name}
                      {p.options?.length ? <div className="text-xs font-normal text-muted">{p.options.join(' · ')}</div> : null}
                      {p.freeRule ? (
                        <div className="text-xs font-normal text-success">
                          1 gratis por cada {p.freeRule.every} de {categories.find((c) => c.id === p.freeRule!.categoryId)?.name ?? '—'}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted">{categories.find((c) => c.id === p.categoryId)?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-right tabular">{mxn(p.priceCents)}</td>
                    <td className="px-4 py-3">
                      <Button type="button" variant={p.isPinned ? 'primary' : 'ghost'} className="h-8 px-2" onClick={() => void togglePin(p)}>
                        {p.isPinned ? 'Frecuente' : 'Fijar'}
                      </Button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button type="button" variant="ghost" className="h-8 px-2" onClick={() => startEdit(p)}>
                        Editar
                      </Button>
                      <Button type="button" variant="danger" className="h-8 px-2" onClick={() => removeProduct(p)}>
                        Borrar
                      </Button>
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
