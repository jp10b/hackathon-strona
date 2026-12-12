import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUTH_MAX_AGE, authToken, isAuthorizedCookie, isEmailAllowed, readSession, sessionToken } from "./auth";

const KEYS = ["ADMIN_PASSWORD", "ALLOWED_EMAILS", "AUTH_SECRET", "SUPABASE_SECRET_KEY"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  process.env.AUTH_SECRET = "test-secret";
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("isEmailAllowed", () => {
  it("matches full addresses and whole domains, ignoring case", () => {
    const list = ["anna@szkola.pl", "@lo5.edu.pl"];
    expect(isEmailAllowed("Anna@Szkola.pl", list)).toBe(true);
    expect(isEmailAllowed("jan@lo5.edu.pl", list)).toBe(true);
    expect(isEmailAllowed("jan@szkola.pl", list)).toBe(false);
    expect(isEmailAllowed("jan@evil-lo5.edu.pl.example.com", list)).toBe(false);
  });

  it("lets every account in only when the list contains *", () => {
    expect(isEmailAllowed("ktokolwiek@gmail.com", ["*"])).toBe(true);
    expect(isEmailAllowed("ktokolwiek@gmail.com", [])).toBe(false);
  });

  it("lets every Google account in when ALLOWED_EMAILS is missing or empty", () => {
    expect(isEmailAllowed("ktokolwiek@gmail.com")).toBe(true);
    process.env.ALLOWED_EMAILS = " ";
    expect(isEmailAllowed("ktokolwiek@gmail.com")).toBe(true);
    process.env.ALLOWED_EMAILS = "anna@szkola.pl";
    expect(isEmailAllowed("ktokolwiek@gmail.com")).toBe(false);
  });
});

describe("session cookie", () => {
  it("round-trips the e-mail", async () => {
    const token = await sessionToken("Anna@Szkola.pl");
    expect(await readSession(token)).toEqual({ email: "anna@szkola.pl" });
  });

  it("rejects a tampered, expired or foreign-secret token", async () => {
    const token = await sessionToken("anna@szkola.pl", 1_000);
    expect(await readSession(token.replace("anna", "ewa"), 2_000)).toBeNull();
    expect(await readSession(token, 1_000 + AUTH_MAX_AGE * 1000 + 1)).toBeNull();
    process.env.AUTH_SECRET = "other-secret";
    expect(await readSession(token, 2_000)).toBeNull();
  });
});

describe("isAuthorizedCookie", () => {
  it("leaves the panel open when nothing is configured", async () => {
    expect(await isAuthorizedCookie(undefined)).toBe(true);
  });

  it("accepts a Google session only while the e-mail stays on the list", async () => {
    process.env.ALLOWED_EMAILS = "anna@szkola.pl";
    const token = await sessionToken("anna@szkola.pl");
    expect(await isAuthorizedCookie(undefined)).toBe(false);
    expect(await isAuthorizedCookie(token)).toBe(true);
    process.env.ALLOWED_EMAILS = "ewa@szkola.pl";
    expect(await isAuthorizedCookie(token)).toBe(false);
  });

  it("accepts any Google session next to the fallback password when there is no list", async () => {
    process.env.ADMIN_PASSWORD = "sekret";
    expect(await isAuthorizedCookie(await sessionToken("ktokolwiek@gmail.com"))).toBe(true);
    expect(await isAuthorizedCookie(undefined)).toBe(false);
  });

  it("still accepts the fallback password cookie", async () => {
    process.env.ADMIN_PASSWORD = "sekret";
    expect(await isAuthorizedCookie(await authToken("sekret"))).toBe(true);
    expect(await isAuthorizedCookie(await authToken("inne"))).toBe(false);
  });
});
