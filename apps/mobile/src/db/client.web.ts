/**
 * Almacenamiento de la caja en navegador (iPhone / Safari).
 *
 * Misma API que `client.native.ts` (SQLite), pero sobre `localStorage`: es síncrono como
 * SQLite y persiste entre recargas. En una web app añadida a la pantalla de inicio de iOS
 * los datos no se borran por inactividad como en una pestaña normal de Safari.
 */

const KV_PREFIX = 'ordio:kv:';
const QUEUE_KEY = 'ordio:sync_queue';
const memory = new Map<string, string>();

type QueueRow = {
  id: string;
  operation: string;
  idempotencyKey: string;
  payload: string;
  status: 'pending' | 'done';
  attempts: number;
  lastError: string | null;
  createdAt: number;
};

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function rawGet(key: string): string | null {
  const store = storage();
  if (!store) return memory.get(key) ?? null;
  try {
    return store.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function rawSet(key: string, value: string) {
  const store = storage();
  if (!store) {
    memory.set(key, value);
    return;
  }
  try {
    store.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
}

export function kvGet(key: string): string | null {
  return rawGet(KV_PREFIX + key);
}

export function kvSet(key: string, value: string) {
  rawSet(KV_PREFIX + key, value);
}

function readQueue(): QueueRow[] {
  const raw = rawGet(QUEUE_KEY);
  if (!raw) return [];
  try {
    const rows = JSON.parse(raw);
    return Array.isArray(rows) ? (rows as QueueRow[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(rows: QueueRow[]) {
  rawSet(QUEUE_KEY, JSON.stringify(rows));
}

function updateRow(id: string, patch: (row: QueueRow) => QueueRow) {
  writeQueue(readQueue().map((row) => (row.id === id ? patch(row) : row)));
}

export function queueInsert(row: { id: string; operation: string; idempotencyKey: string; payload: string }) {
  const rows = readQueue();
  rows.push({ ...row, status: 'pending', attempts: 0, lastError: null, createdAt: Date.now() });
  writeQueue(rows);
}

export function queuePendingCount(): number {
  return readQueue().filter((row) => row.status === 'pending').length;
}

export function queuePending(): Array<{ id: string; payload: string }> {
  return readQueue()
    .filter((row) => row.status === 'pending')
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .map((row) => ({ id: row.id, payload: row.payload }));
}

export function queueFail(id: string, error: string) {
  updateRow(id, (row) => ({ ...row, attempts: row.attempts + 1, lastError: error }));
}

export function queueUpdatePayload(id: string, payload: string) {
  updateRow(id, (row) => ({ ...row, payload }));
}

/** En nativo la fila queda como `done`; aquí se borra para no llenar el almacenamiento del navegador. */
export function queueDone(id: string) {
  writeQueue(readQueue().filter((row) => row.id !== id));
}

export function queueClear() {
  writeQueue([]);
}
