import { describe, expect, it } from "vitest";
import {
  attainmentLabel,
  cadenceLabel,
  dateLabel,
  periodLabel,
  timestampLabel,
  windowLabel,
} from "./labels";

describe("goal labels", () => {
  it("formats cadence chips", () => {
    expect(cadenceLabel("weekly", 3)).toBe("3x / week");
    expect(cadenceLabel("monthly", 4)).toBe("4x / month");
  });

  it("formats attainment percentages and placeholders", () => {
    expect(attainmentLabel(null)).toBe("—");
    expect(attainmentLabel(0)).toBe("0%");
    expect(attainmentLabel(2 / 3)).toBe("67%");
    expect(attainmentLabel(1)).toBe("100%");
  });

  it("formats remaining window time in Helsinki", () => {
    const now = new Date("2026-12-29T10:00:00.000Z");
    expect(windowLabel("2027-03-29T07:00:00.000Z", now)).toBe("3 months left");
    expect(windowLabel("2027-01-10T10:00:00.000Z", now)).toBe("12 days left");
    expect(windowLabel("2026-12-25T10:00:00.000Z", now)).toBe("ended 4 days ago");
    expect(windowLabel("2027-01-29T10:00:00.000Z", now)).toBe("1 month left");
    expect(windowLabel("2027-02-28T10:00:00.000Z", now)).toBe("2 months left");
    expect(windowLabel("2026-12-29T09:00:00.000Z", now)).toBe("ended today");
  });

  it("counts Helsinki calendar days across DST changes", () => {
    const now = new Date("2027-03-25T10:00:00.000Z");
    expect(windowLabel("2027-04-02T10:00:00.000Z", now)).toBe("8 days left");
    expect(windowLabel("2027-03-20T10:00:00.000Z", now)).toBe("ended 5 days ago");
  });

  it("formats weekly periods across year boundaries", () => {
    expect(periodLabel("2026-12-27T22:00:00.000Z", "weekly")).toBe("Dec 28 - Jan 3");
  });

  it("formats weekly periods across DST changes", () => {
    expect(periodLabel("2027-03-28T21:00:00.000Z", "weekly")).toBe("Mar 29 - Apr 4");
  });

  it("formats monthly periods", () => {
    expect(periodLabel("2026-11-30T22:00:00.000Z", "monthly")).toBe("December 2026");
    expect(periodLabel("2027-02-28T22:00:00.000Z", "monthly")).toBe("March 2027");
  });

  it("formats completion timestamps in Helsinki", () => {
    expect(dateLabel("2026-12-29T10:05:00.000Z")).toBe("Dec 29, 2026");
    expect(timestampLabel("2026-12-29T10:05:00.000Z")).toBe("Dec 29, 2026, 12:05");
    expect(timestampLabel("2027-03-28T01:30:00.000Z")).toBe("Mar 28, 2027, 04:30");
  });
});
