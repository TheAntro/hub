import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { getFetchState } from "astro/hono";
import { attachSessionCookies } from "./bridge";

vi.mock("astro/hono", () => ({
  getFetchState: vi.fn(),
}));

const mockedGetFetchState = vi.mocked(getFetchState);

interface FakeState {
  response: Response | undefined;
  cookies: { headers: () => Iterable<string> };
}

function mockState(state: FakeState): void {
  mockedGetFetchState.mockReturnValue(state as never);
}

describe("attachSessionCookies", () => {
  beforeEach(() => {
    mockedGetFetchState.mockReset();
  });

  it("appends session cookies to a Hono-only response", async () => {
    mockState({
      response: undefined,
      cookies: {
        headers: () => [
          "hub-session=abc; Path=/; HttpOnly; SameSite=Lax",
          "other=1; Path=/",
        ],
      },
    });
    const app = new Hono();
    app.use(attachSessionCookies);
    app.get("/", (c) => c.text("ok"));

    const response = await app.request("https://app.test/");
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([
      "hub-session=abc; Path=/; HttpOnly; SameSite=Lax",
      "other=1; Path=/",
    ]);
  });

  it("skips appending when Astro already produced the response", async () => {
    const astroResponse = new Response("<html>ok</html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    });
    mockState({
      response: astroResponse,
      cookies: {
        headers: () => ["hub-session=abc; Path=/; HttpOnly; SameSite=Lax"],
      },
    });
    const app = new Hono();
    app.use(attachSessionCookies);
    app.get("/", () => astroResponse);

    const response = await app.request("https://app.test/");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
