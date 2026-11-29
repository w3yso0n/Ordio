/** Local calendar date with a 5:00 cutoff so the madrugada still counts as the previous service day. */
export const BUSINESS_DAY_CUTOFF_HOUR = 5;

export function businessDateIso(
  now: Date = new Date(),
  timeZone = 'America/Mexico_City',
): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');
  let year = get('year');
  let month = get('month');
  let day = get('day');
  const hour = get('hour');
  if (hour < BUSINESS_DAY_CUTOFF_HOUR) {
    const prev = new Date(Date.UTC(year, month - 1, day) - 24 * 60 * 60 * 1000);
    year = prev.getUTCFullYear();
    month = prev.getUTCMonth() + 1;
    day = prev.getUTCDate();
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const DEFAULT_TIME_ZONE = 'America/Mexico_City';

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/** Fecha y hora de pared en `timeZone` (mes 1-12). */
export function zonedParts(date: Date, timeZone = DEFAULT_TIME_ZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

function offsetMs(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Instante UTC de las 00:00 locales de ese día de calendario en `timeZone`. */
export function zonedMidnight(year: number, month: number, day: number, timeZone = DEFAULT_TIME_ZONE): Date {
  const guess = Date.UTC(year, month - 1, day);
  let result = guess - offsetMs(new Date(guess), timeZone);
  // Segunda pasada por si el offset cambia entre la suposición y el resultado (horario de verano).
  result = guess - offsetMs(new Date(result), timeZone);
  return new Date(result);
}

export function zonedStartOfDay(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): Date {
  const p = zonedParts(now, timeZone);
  return zonedMidnight(p.year, p.month, p.day, timeZone);
}

export function zonedStartOfMonth(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): Date {
  const p = zonedParts(now, timeZone);
  return zonedMidnight(p.year, p.month, 1, timeZone);
}
