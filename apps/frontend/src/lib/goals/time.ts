export const APP_TIMEZONE = "Europe/Helsinki";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface LocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timezone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timezone, formatter);
  }
  return formatter;
}

function partValue(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const part = parts.find((candidate) => candidate.type === type);
  return Number(part?.value ?? 0);
}

export function zonedParts(instant: Date, timezone: string): ZonedParts {
  const parts = formatterFor(timezone).formatToParts(instant);
  return {
    year: partValue(parts, "year"),
    month: partValue(parts, "month"),
    day: partValue(parts, "day"),
    hour: partValue(parts, "hour"),
    minute: partValue(parts, "minute"),
    second: partValue(parts, "second"),
  };
}

export function tzOffsetMs(instant: Date, timezone: string): number {
  const parts = zonedParts(instant, timezone);
  return (
    Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) -
    instant.getTime()
  );
}

export function zonedToUtc(parts: LocalDateTime, timezone: string): Date {
  const naive = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  let timestamp = naive - tzOffsetMs(new Date(naive), timezone);
  timestamp = naive - tzOffsetMs(new Date(timestamp), timezone);
  return new Date(timestamp);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(instant: Date, days: number, timezone: string): Date {
  const parts = zonedParts(instant, timezone);
  return zonedToUtc({ ...parts, day: parts.day + days }, timezone);
}

export function addMonths(instant: Date, months: number, timezone: string): Date {
  const parts = zonedParts(instant, timezone);
  const totalMonths = parts.year * 12 + (parts.month - 1) + months;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12 + 1;
  const day = Math.min(parts.day, daysInMonth(year, month));
  return zonedToUtc({ ...parts, year, month, day }, timezone);
}

export function startOfWeek(instant: Date, timezone: string): Date {
  const parts = zonedParts(instant, timezone);
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const mondayIndex = (weekday + 6) % 7;
  return zonedToUtc(
    {
      year: parts.year,
      month: parts.month,
      day: parts.day - mondayIndex,
      hour: 0,
      minute: 0,
      second: 0,
    },
    timezone,
  );
}

export function startOfMonth(instant: Date, timezone: string): Date {
  const parts = zonedParts(instant, timezone);
  return zonedToUtc(
    {
      year: parts.year,
      month: parts.month,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
    },
    timezone,
  );
}
