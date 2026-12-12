import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE, sessionToken } from "./lib/auth";
import { proxy } from "./proxy";

const BASE = "http://localhost:3000";

async function visit(path: string, loggedIn: boolean) {
  const request = new NextRequest(`${BASE}${path}`);
  if (loggedIn) request.cookies.set(AUTH_COOKIE, await sessionToken("anna@szkola.pl"));
  return (await proxy(request)).headers.get("location");
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("ADMIN_PASSWORD", "");
  vi.stubEnv("ALLOWED_EMAILS", "*");
});
afterEach(() => vi.unstubAllEnvs());

describe("proxy /login", () => {
  it("sends a logged-in user straight to the panel or the requested page", async () => {
    expect(await visit("/login", true)).toBe(`${BASE}/dashboard`);
    expect(await visit("/login?next=%2Fsala%2F1", true)).toBe(`${BASE}/sala/1`);
  });

  it("never redirects outside the app or back to the form", async () => {
    for (const next of ["//evil.com", "/\\evil.com", "https://evil.com", "/login"]) {
      expect(await visit(`/login?next=${encodeURIComponent(next)}`, true)).toBe(`${BASE}/dashboard`);
    }
  });

  it("shows the form without a session and lets the Google return finish", async () => {
    expect(await visit("/login", false)).toBeNull();
    expect(await visit("/login?code=abc", true)).toBeNull();
    expect(await visit("/dashboard", false)).toBe(`${BASE}/login`);
  });
});
