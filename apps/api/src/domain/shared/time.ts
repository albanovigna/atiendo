export type LocalDateTime = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

/**
 * Converts a wall-clock time in an IANA zone to a UTC Date.
 * Argentina has no DST, but the loop still handles zones that do.
 */
export function zonedTimeToUtc(local: LocalDateTime, timeZone: string): Date {
  const guess = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, 0);
  const offset = zoneOffset(guess, timeZone);
  const corrected = guess - offset;
  const correctedOffset = zoneOffset(corrected, timeZone);
  return new Date(corrected - (correctedOffset - offset));
}

function zoneOffset(utcMillis: number, timeZone: string): number {
  const parts = readZonedParts(new Date(utcMillis), timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - utcMillis;
}

export function readZonedParts(date: Date, timeZone: string): LocalDateTime & { second: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function formatSlotLabel(date: Date, timeZone: string): string {
  const label = new Intl.DateTimeFormat('es-AR', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return label.replace(',', '');
}

export function addLocalDays(now: Date, days: number, timeZone: string): LocalDateTime {
  const parts = readZonedParts(now, timeZone);
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
    hour: 0,
    minute: 0,
  };
}

export function weekdayIndex(local: LocalDateTime): number {
  return new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay();
}
