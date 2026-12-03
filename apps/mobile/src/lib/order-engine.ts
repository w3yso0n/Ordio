import { randomUUID } from './uuid';
import { recalculateOrderTotals, type OrderItemInput } from '@ordio/shared';

export type LocalOrderItem = OrderItemInput & { lineTotalCents: number; sentQty: number };

export type LocalOrder = {
  id: string;
  dailyNumber: number | null;
  tableLabel: string | null;
  items: LocalOrderItem[];
  subtotalCents: number;
  totalCents: number;
  createdAt: string;
};

export function emptyOrder(): LocalOrder {
  const totals = recalculateOrderTotals([]);
  return { id: randomUUID(), dailyNumber: null, tableLabel: null, createdAt: new Date().toISOString(), ...totals, items: [] };
}

export function orderFromServer(data: {
  id: string;
  dailyNumber: number | null;
  tableLabel: string | null;
  totalCents: number;
  createdAt?: string;
  items: Array<{
    id: string;
    productId: string | null;
    nameSnapshot: string;
    unitPriceCents: number;
    qty: number;
    sentQty: number;
    note: string | null;
    lineTotalCents: number;
  }>;
}): LocalOrder {
  const items = data.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    nameSnapshot: item.nameSnapshot,
    unitPriceCents: item.unitPriceCents,
    qty: item.qty,
    sentQty: item.sentQty,
    note: item.note,
    lineTotalCents: item.lineTotalCents,
  }));
  const totals = recalculateOrderTotals(items);
  return {
    id: data.id,
    dailyNumber: data.dailyNumber,
    tableLabel: data.tableLabel,
    createdAt: data.createdAt ?? new Date().toISOString(),
    ...totals,
    items: totals.items.map((item) => ({ ...item, sentQty: item.sentQty ?? 0 })),
  };
}

export function pendingKitchenQty(order: LocalOrder): number {
  return order.items.reduce((sum, item) => sum + Math.max(0, item.qty - item.sentQty), 0);
}

export function addItem(
  order: LocalOrder,
  product: { id: string; name: string; priceCents: number },
): LocalOrder {
  // Misma opción (Aguachile · Verde) se suma; otra opción va en su propia línea.
  const existing = order.items.find(
    (item) => item.productId === product.id && item.nameSnapshot === product.name && !item.note,
  );
  const items = existing
    ? order.items.map((item) =>
        item.id === existing.id ? { ...item, qty: item.qty + 1 } : item,
      )
    : [
        ...order.items,
        {
          id: randomUUID(),
          productId: product.id,
          nameSnapshot: product.name,
          unitPriceCents: product.priceCents,
          qty: 1,
          sentQty: 0,
          note: null,
        },
      ];
  const totals = recalculateOrderTotals(items);
  return {
    ...order,
    ...totals,
    items: totals.items.map((item) => ({
      ...item,
      sentQty: items.find((row) => row.id === item.id)?.sentQty ?? 0,
    })),
  };
}

export function setItemQty(order: LocalOrder, itemId: string, qty: number): LocalOrder {
  const nextQty = Math.max(0, Math.floor(qty));
  const items =
    nextQty === 0
      ? order.items.filter((item) => item.id !== itemId)
      : order.items.map((item) => (item.id === itemId ? { ...item, qty: nextQty } : item));
  const totals = recalculateOrderTotals(items);
  return {
    ...order,
    ...totals,
    items: totals.items.map((item) => ({
      ...item,
      sentQty: items.find((row) => row.id === item.id)?.sentQty ?? 0,
    })),
  };
}

/** Sufijo de la línea que va gratis por promoción (ej. «Consomé (gratis)»). */
export const FREE_SUFFIX = ' (gratis)';

type PromoProduct = { id: string; name: string; priceCents: number; categoryId: string; freeRule?: { every: number; categoryId: string } };

/**
 * Promociones «1 gratis por cada N» (ej. un consomé gratis por cada 5 tacos).
 * Con 4 tacos + 1 consomé se cobra el consomé; al agregar el 5º taco, un consomé pasa a $0 en su propia línea.
 * Si se quitan tacos, vuelve a cobrarse. Lo ya enviado a cocina se conserva.
 */
export function applyFreeRules(order: LocalOrder, catalog: PromoProduct[]): LocalOrder {
  const promos = catalog.filter((p) => p.freeRule);
  if (promos.length === 0) return order;
  const categoryOf = new Map(catalog.map((p) => [p.id, p.categoryId]));
  let items: LocalOrderItem[] = order.items;
  let changed = false;

  for (const promo of promos) {
    const rule = promo.freeRule!;
    const freeName = promo.name + FREE_SUFFIX;
    const lines = items.filter((item) => item.productId === promo.id && !item.note);
    if (lines.length === 0) continue;
    const counted = items
      .filter((item) => item.productId && item.productId !== promo.id && categoryOf.get(item.productId) === rule.categoryId)
      .reduce((sum, item) => sum + item.qty, 0);
    const totalQty = lines.reduce((sum, item) => sum + item.qty, 0);
    const totalSent = lines.reduce((sum, item) => sum + item.sentQty, 0);
    const freeQty = Math.min(Math.floor(counted / rule.every), totalQty);
    const paidQty = totalQty - freeQty;

    const paidLine = lines.find((item) => item.nameSnapshot !== freeName);
    const freeLine = lines.find((item) => item.nameSnapshot === freeName);
    const currentFree = freeLine?.qty ?? 0;
    if (currentFree === freeQty && lines.length <= 2 && (paidLine?.qty ?? 0) === paidQty && (freeLine?.unitPriceCents ?? 0) === 0) continue;

    const paidSent = Math.min(totalSent, paidQty);
    const next: LocalOrderItem[] = [];
    if (paidQty > 0) {
      next.push({
        ...(paidLine ?? { id: randomUUID(), productId: promo.id, note: null, lineTotalCents: 0 }),
        nameSnapshot: paidLine?.nameSnapshot ?? promo.name,
        unitPriceCents: paidLine?.unitPriceCents ?? promo.priceCents,
        qty: paidQty,
        sentQty: paidSent,
      } as LocalOrderItem);
    }
    if (freeQty > 0) {
      next.push({
        ...(freeLine ?? { id: randomUUID(), productId: promo.id, note: null, lineTotalCents: 0 }),
        nameSnapshot: freeName,
        unitPriceCents: 0,
        qty: freeQty,
        sentQty: Math.min(totalSent - paidSent, freeQty),
      } as LocalOrderItem);
    }
    const firstIndex = items.findIndex((item) => lines.includes(item));
    const rest = items.filter((item) => !lines.includes(item));
    items = [...rest.slice(0, firstIndex), ...next, ...rest.slice(firstIndex)];
    changed = true;
  }

  if (!changed) return order;
  const totals = recalculateOrderTotals(items);
  return {
    ...order,
    ...totals,
    items: totals.items.map((item) => ({ ...item, sentQty: items.find((row) => row.id === item.id)?.sentQty ?? 0 })),
  };
}
