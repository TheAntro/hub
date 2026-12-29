import { describe, expect, it } from "vitest";
import {
  APP_TIMEZONE,
  addDays,
  addMonths,
  startOfMonth,
  startOfWeek,
  tzOffsetMs,
  zonedParts,
} from "./time";

describe("time calendar math", () => {
  it("reports Helsinki UTC offsets across DST transitions", () => {
    expect(tzOffsetMs(new Date("2027-01-15T12:00:00Z"), APP_TIMEZONE)).toBe(7_200_000);
    expect(tzOffsetMs(new Date("2027-07-15T12:00:00Z"), APP_TIMEZONE)).toBe(10_800_000);
    expect(tzOffsetMs(new Date("2027-03-28T00:59:59Z"), APP_TIMEZONE)).toBe(7_200_000);
    expect(tzOffsetMs(new Date("2027-03-28T01:00:00Z"), APP_TIMEZONE)).toBe(10_800_000);
  });

  it("extracts local parts in Helsinki", () => {
    expect(zonedParts(new Date("2027-03-28T01:00:00Z"), APP_TIMEZONE)).toEqual({
      year: 2027,
      month: 3,
      day: 28,
      hour: 4,
      minute: 0,
      second: 0,
    });
  });

  it("finds Monday 00:00 local as start of week", () => {
    expect(startOfWeek(new Date("2026-12-30T10:00:00Z"), APP_TIMEZONE).toISOString()).toBe(
      "2026-12-27T22:00:00.000Z",
    );
    expect(startOfWeek(new Date("2027-03-29T12:00:00Z"), APP_TIMEZONE).toISOString()).toBe(
      "2027-03-28T21:00:00.000Z",
    );
  });

  it("finds the first of the month at 00:00 local", () => {
    expect(startOfMonth(new Date("2026-12-29T10:00:00Z"), APP_TIMEZONE).toISOString()).toBe(
      "2026-11-30T22:00:00.000Z",
    );
  });

  it("adds days on the local wall clock across DST", () => {
    expect(
      addDays(new Date("2027-03-21T22:00:00Z"), 7, APP_TIMEZONE).toISOString(),
    ).toBe("2027-03-28T21:00:00.000Z");
  });

  it("adds negative days across month boundaries", () => {
    expect(
      addDays(new Date("2027-03-01T10:00:00Z"), -1, APP_TIMEZONE).toISOString(),
    ).toBe("2027-02-28T10:00:00.000Z");
  });

  it("adds months preserving local time across DST", () => {
    expect(
      addMonths(new Date("2026-12-29T08:00:00Z"), 3, APP_TIMEZONE).toISOString(),
    ).toBe("2027-03-29T07:00:00.000Z");
  });

  it("clamps the day to the end of the target month", () => {
    expect(
      addMonths(new Date("2027-01-31T10:00:00Z"), 1, APP_TIMEZONE).toISOString(),
    ).toBe("2027-02-28T10:00:00.000Z");
    expect(
      addMonths(new Date("2027-01-31T12:00:00Z"), 1, APP_TIMEZONE).toISOString(),
    ).toBe("2027-02-28T12:00:00.000Z");
    expect(
      addMonths(new Date("2027-08-31T09:00:00Z"), 6, APP_TIMEZONE).toISOString(),
    ).toBe("2028-02-29T10:00:00.000Z");
  });
});
