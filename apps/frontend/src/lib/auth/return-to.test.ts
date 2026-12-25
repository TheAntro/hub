import { describe, expect, it } from "vitest";
import { sanitizeReturnTo } from "./return-to";

describe("sanitizeReturnTo", () => {
  it.each(["/app", "/app/settings", "/app?tab=1", "/"])(
    "keeps the same-origin path %s",
    (value) => {
      expect(sanitizeReturnTo(value)).toBe(value);
    },
  );

  it.each([
    "https://evil.example/app",
    "http://evil.example/app",
    "javascript:alert(1)",
    "//evil.example/app",
    "/\\evil.example/app",
    "/app\\..\\evil",
    "/%2F%2Fevil.example/app",
    "/%5Cevil.example/app",
    "/%252F%252Fevil.example/app",
    "/app%0d%0aLocation:%20https://evil.example",
    "",
    "   ",
  ])("rejects the unsafe target %s", (value) => {
    expect(sanitizeReturnTo(value)).toBe("/app");
  });

  it("falls back to /app for missing values", () => {
    expect(sanitizeReturnTo(undefined)).toBe("/app");
    expect(sanitizeReturnTo(null)).toBe("/app");
  });
});
