import { useSyncExternalStore } from 'react';
import {
  addItem,
  applyFreeRules,
  emptyOrder,
  orderFromServer,
  setItemQty,
  type LocalOrder,
} from './order-engine';
import { ensureDailyNumber, saveLocalCheck } from './local-checks';
import { kvGetJson, kvSetJson } from './kv';
import { loadCachedCatalog } from './catalog-cache';

/** Promociones del catálogo guardado (funciona sin internet). */
function withPromos(order: LocalOrder): LocalOrder {
  return applyFreeRules(order, loadCachedCatalog()?.products ?? []);
}

const TICKET_KEY = 'current_ticket';
const listeners = new Set<() => void>();

function readStored(): LocalOrder {
  const stored = kvGetJson<LocalOrder>(TICKET_KEY);
  if (stored?.id && Array.isArray(stored.items)) return stored;
  return emptyOrder();
}

let ticket = readStored();

function emit() {
  kvSetJson(TICKET_KEY, ticket);
  listeners.forEach((listener) => listener());
}

export function useTicket(): LocalOrder {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => listeners.delete(onStoreChange);
    },
    () => ticket,
  );
}

export function peekTicket(): LocalOrder {
  return ticket;
}

export function addProductToTicket(product: { id: string; name: string; priceCents: number }) {
  ticket = withPromos(addItem(ticket, product));
  emit();
}

export function setTicketItemQty(itemId: string, qty: number) {
  ticket = withPromos(setItemQty(ticket, itemId, qty));
  emit();
}

/** Nombre de la cuenta (ej. «Abraham»), si el negocio lo pide. */
export function setTicketName(name: string) {
  ticket = { ...ticket, tableLabel: name.slice(0, 40) || null };
  emit();
}

export function loadTicket(order: LocalOrder) {
  ticket = order;
  emit();
}

export function replaceTicket(order: LocalOrder) {
  ticket = order;
  emit();
}

export function loadTicketFromServer(data: Parameters<typeof orderFromServer>[0]) {
  ticket = orderFromServer(data);
  emit();
}

export function clearTicket() {
  ticket = emptyOrder();
  emit();
}

export function startNewTicket() {
  ticket = emptyOrder();
  emit();
}

export function parkCurrentTicket() {
  if (ticket.items.length === 0) {
    startNewTicket();
    return null;
  }
  const parked = ensureDailyNumber(ticket);
  saveLocalCheck(parked);
  startNewTicket();
  return parked;
}

export function resetTicketStore() {
  ticket = emptyOrder();
  emit();
}
