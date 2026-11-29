import { DEFAULT_TIME_ZONE, formatMxn } from '@ordio/shared';

/** Pesos con signo, a partir de centavos. */
export function mxn(cents: number | null | undefined) {
  return formatMxn(cents ?? 0);
}

/** Fecha y hora en la zona del negocio, sin importar la del navegador. */
export function dateTime(iso: string | Date) {
  return new Date(iso).toLocaleString('es-MX', { timeZone: DEFAULT_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' });
}

export function timeOnly(iso: string | Date) {
  return new Date(iso).toLocaleTimeString('es-MX', { timeZone: DEFAULT_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
}

/** null si no es un monto válido (ej. "500" o "500.50"). Vacío cuenta como 0. */
export function pesosToCents(value: string): number | null {
  const clean = value.replace(/[$\s]/g, '').replace(',', '.');
  if (clean === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** Centavos al texto que va en un input de pesos ("1250.50"). */
export function centsToInput(cents: number | null | undefined) {
  return ((cents ?? 0) / 100).toFixed(2);
}
