import { describe, expect, it } from "vitest";
import { APP_TIMEZONE, addMonths } from "./time";
import { computeTaskProgress } from "./progress";

const windowStart = new Date("2026-12-29T10:00:00Z");

function dates(...values: string[]): Date[] {
  return values.map((value) => new Date(value));
}

describe("computeTaskProgress", () => {
  it("covers the window with calendar week periods including a partial last period", () => {
    const windowEnd = addMonths(windowStart, 1, APP_TIMEZONE);
    expect(windowEnd.toISOString()).toBe("2027-01-29T10:00:00.000Z");

    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd,
      now: windowStart,
      completions: [],
    });

    expect(progress.periods).toHaveLength(5);
    expect(progress.periods.map((period) => period.start.toISOString())).toEqual([
      "2026-12-27T22:00:00.000Z",
      "2027-01-03T22:00:00.000Z",
      "2027-01-10T22:00:00.000Z",
      "2027-01-17T22:00:00.000Z",
      "2027-01-24T22:00:00.000Z",
    ]);
    expect(progress.periods[4]!.end.toISOString()).toBe("2027-01-31T22:00:00.000Z");
  });

  it("reports the open current period without counting it in attainment", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: addMonths(windowStart, 1, APP_TIMEZONE),
      now: new Date("2026-12-31T12:00:00Z"),
      completions: dates("2026-12-30T10:00:00Z", "2026-12-31T09:00:00Z"),
    });

    expect(progress.periods.every((period) => !period.closed)).toBe(true);
    expect(progress.hit).toBe(0);
    expect(progress.expected).toBe(0);
    expect(progress.attainment).toBeNull();
    expect(progress.totalDone).toBe(2);
    expect(progress.current).toEqual({
      start: new Date("2026-12-27T22:00:00.000Z"),
      end: new Date("2027-01-03T22:00:00.000Z"),
      done: 2,
      target: 3,
    });
  });

  it("caps each closed period and excludes the open period", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: addMonths(windowStart, 1, APP_TIMEZONE),
      now: new Date("2027-01-20T12:00:00Z"),
      completions: dates(
        "2026-12-29T12:00:00Z",
        "2026-12-29T13:00:00Z",
        "2026-12-29T14:00:00Z",
        "2026-12-29T15:00:00Z",
        "2027-01-05T10:00:00Z",
        "2027-01-06T10:00:00Z",
        "2027-01-19T10:00:00Z",
      ),
    });

    expect(progress.periods.map((period) => period.closed)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(progress.periods.map((period) => period.done)).toEqual([4, 2, 0, 1, 0]);
    expect(progress.periods[0]!.capped).toBe(3);
    expect(progress.hit).toBe(5);
    expect(progress.expected).toBe(9);
    expect(progress.attainment).toBe(5 / 9);
    expect(progress.totalDone).toBe(7);
    expect(progress.current).toEqual({
      start: new Date("2027-01-17T22:00:00.000Z"),
      end: new Date("2027-01-24T22:00:00.000Z"),
      done: 1,
      target: 3,
    });
  });

  it("clamps monthly window ends and splits periods on Helsinki month boundaries", () => {
    const windowEnd = addMonths(windowStart, 2, APP_TIMEZONE);
    expect(windowEnd.toISOString()).toBe("2027-02-28T10:00:00.000Z");

    const progress = computeTaskProgress({
      cadence: "monthly",
      targetCount: 5,
      windowStart,
      windowEnd,
      now: new Date("2027-03-01T00:00:00Z"),
      completions: dates("2027-01-31T21:59:00Z", "2027-01-31T22:00:30Z"),
    });

    expect(progress.periods).toHaveLength(3);
    expect(progress.periods.map((period) => period.start.toISOString())).toEqual([
      "2026-11-30T22:00:00.000Z",
      "2026-12-31T22:00:00.000Z",
      "2027-01-31T22:00:00.000Z",
    ]);
    expect(progress.periods.map((period) => period.done)).toEqual([0, 1, 1]);
    expect(progress.hit).toBe(2);
    expect(progress.expected).toBe(15);
    expect(progress.totalDone).toBe(2);
    expect(progress.current).toBeNull();
  });

  it("closes every period once the window is over, even a partial final period", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: new Date("2027-01-06T10:00:00Z"),
      now: new Date("2027-01-07T10:00:00Z"),
      completions: dates("2026-12-30T10:00:00Z"),
    });

    expect(progress.periods).toHaveLength(2);
    expect(progress.periods[1]!.start.toISOString()).toBe("2027-01-03T22:00:00.000Z");
    expect(progress.periods[1]!.end.toISOString()).toBe("2027-01-10T22:00:00.000Z");
    expect(progress.periods.every((period) => period.closed)).toBe(true);
    expect(progress.current).toBeNull();
    expect(progress.hit).toBe(1);
    expect(progress.expected).toBe(6);
  });

  it("reopens the current period when the window is extended", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: new Date("2027-02-03T10:00:00Z"),
      now: new Date("2027-01-07T10:00:00Z"),
      completions: [],
    });

    expect(progress.periods).toHaveLength(6);
    expect(progress.periods.filter((period) => period.closed)).toHaveLength(1);
    expect(progress.current).toEqual({
      start: new Date("2027-01-03T22:00:00.000Z"),
      end: new Date("2027-01-10T22:00:00.000Z"),
      done: 0,
      target: 3,
    });
  });

  it("ignores completions outside the window", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: new Date("2027-01-29T10:00:00Z"),
      now: new Date("2027-02-05T10:00:00Z"),
      completions: dates(
        "2026-12-29T09:59:59Z",
        "2026-12-30T10:00:00Z",
        "2027-01-29T10:00:00Z",
        "2027-02-01T10:00:00Z",
      ),
    });

    expect(progress.periods.map((period) => period.done)).toEqual([1, 0, 0, 0, 0]);
    expect(progress.totalDone).toBe(1);
    expect(progress.hit).toBe(1);
    expect(progress.expected).toBe(15);
  });

  it("caps overachievement at the period target", () => {
    const progress = computeTaskProgress({
      cadence: "weekly",
      targetCount: 3,
      windowStart,
      windowEnd: new Date("2027-01-29T10:00:00Z"),
      now: new Date("2027-01-05T10:00:00Z"),
      completions: dates(
        "2026-12-30T08:00:00Z",
        "2026-12-30T09:00:00Z",
        "2026-12-30T10:00:00Z",
        "2026-12-30T11:00:00Z",
      ),
    });

    expect(progress.periods[0]).toMatchObject({ done: 4, target: 3, capped: 3, closed: true });
    expect(progress.hit).toBe(3);
    expect(progress.expected).toBe(3);
    expect(progress.attainment).toBe(1);
    expect(progress.totalDone).toBe(4);
  });
});
