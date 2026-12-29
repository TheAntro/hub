import type { Cadence } from "@/lib/db/schema";
import {
  APP_TIMEZONE,
  addDays,
  addMonths,
  startOfMonth,
  startOfWeek,
} from "./time";

export interface TaskProgressInput {
  cadence: Cadence;
  targetCount: number;
  windowStart: Date;
  windowEnd: Date;
  now: Date;
  completions: Date[];
}

export interface PeriodProgress {
  start: Date;
  end: Date;
  done: number;
  target: number;
  capped: number;
  closed: boolean;
}

export interface CurrentPeriodProgress {
  start: Date;
  end: Date;
  done: number;
  target: number;
}

export interface TaskProgress {
  totalDone: number;
  hit: number;
  expected: number;
  attainment: number | null;
  current: CurrentPeriodProgress | null;
  periods: PeriodProgress[];
}

function firstPeriodStart(instant: Date, cadence: Cadence): Date {
  return cadence === "weekly"
    ? startOfWeek(instant, APP_TIMEZONE)
    : startOfMonth(instant, APP_TIMEZONE);
}

function nextPeriodStart(start: Date, cadence: Cadence): Date {
  return cadence === "weekly"
    ? addDays(start, 7, APP_TIMEZONE)
    : addMonths(start, 1, APP_TIMEZONE);
}

export function computeTaskProgress(input: TaskProgressInput): TaskProgress {
  const { cadence, targetCount, windowStart, windowEnd, now, completions } = input;
  const windowStartMs = windowStart.getTime();
  const windowEndMs = windowEnd.getTime();
  const nowMs = now.getTime();
  const completionTimes = completions
    .map((completion) => completion.getTime())
    .filter((time) => time >= windowStartMs && time < windowEndMs);

  const periods: PeriodProgress[] = [];
  let start = firstPeriodStart(windowStart, cadence);
  while (start.getTime() < windowEndMs) {
    const end = nextPeriodStart(start, cadence);
    const startMs = start.getTime();
    const endMs = end.getTime();
    const done = completionTimes.filter((time) => time >= startMs && time < endMs).length;
    const capped = Math.min(done, targetCount);
    const closed = endMs <= nowMs || nowMs >= windowEndMs;
    periods.push({ start, end, done, target: targetCount, capped, closed });
    start = end;
  }

  let hit = 0;
  let expected = 0;
  let totalDone = 0;
  for (const period of periods) {
    totalDone += period.done;
    if (period.closed) {
      hit += period.capped;
      expected += period.target;
    }
  }

  const activePeriod =
    nowMs >= windowStartMs && nowMs < windowEndMs
      ? periods.find((period) => period.start.getTime() <= nowMs && nowMs < period.end.getTime())
      : undefined;

  return {
    totalDone,
    hit,
    expected,
    attainment: expected > 0 ? hit / expected : null,
    current: activePeriod
      ? {
          start: activePeriod.start,
          end: activePeriod.end,
          done: activePeriod.done,
          target: activePeriod.target,
        }
      : null,
    periods,
  };
}
