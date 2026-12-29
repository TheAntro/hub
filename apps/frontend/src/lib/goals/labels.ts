import type { Cadence } from "@/lib/db/schema";
import { APP_TIMEZONE, addDays, daysInMonth, zonedParts, type ZonedParts } from "./time";

const DAY_MS = 86_400_000;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

function dayNumber(parts: ZonedParts): number {
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
}

export function cadenceLabel(cadence: Cadence, targetCount: number): string {
  return `${targetCount}x / ${cadence === "weekly" ? "week" : "month"}`;
}

export function attainmentLabel(attainment: number | null): string {
  return attainment === null ? "—" : `${Math.round(attainment * 100)}%`;
}

export function windowLabel(endDate: string, now: Date): string {
  const end = new Date(endDate);
  const nowParts = zonedParts(now, APP_TIMEZONE);
  const endParts = zonedParts(end, APP_TIMEZONE);

  if (end.getTime() <= now.getTime()) {
    const days = dayNumber(nowParts) - dayNumber(endParts);
    return days === 0 ? "ended today" : `ended ${plural(days, "day")} ago`;
  }

  let months = (endParts.year - nowParts.year) * 12 + (endParts.month - nowParts.month);
  const isEndOfMonth = endParts.day === daysInMonth(endParts.year, endParts.month);
  if (endParts.day < nowParts.day && !isEndOfMonth) {
    months -= 1;
  }
  if (months >= 1) {
    return `${plural(months, "month")} left`;
  }

  const days = Math.max(1, dayNumber(endParts) - dayNumber(nowParts));
  return `${plural(days, "day")} left`;
}

export function periodLabel(start: string, cadence: Cadence): string {
  const startDate = new Date(start);
  const startParts = zonedParts(startDate, APP_TIMEZONE);
  if (cadence === "monthly") {
    return `${LONG_MONTHS[startParts.month - 1]} ${startParts.year}`;
  }
  const endParts = zonedParts(addDays(startDate, 6, APP_TIMEZONE), APP_TIMEZONE);
  return `${SHORT_MONTHS[startParts.month - 1]} ${startParts.day} - ${SHORT_MONTHS[endParts.month - 1]} ${endParts.day}`;
}

export function dateLabel(iso: string): string {
  const parts = zonedParts(new Date(iso), APP_TIMEZONE);
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function timestampLabel(iso: string): string {
  const parts = zonedParts(new Date(iso), APP_TIMEZONE);
  const hours = String(parts.hour).padStart(2, "0");
  const minutes = String(parts.minute).padStart(2, "0");
  return `${dateLabel(iso)}, ${hours}:${minutes}`;
}
