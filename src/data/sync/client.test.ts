import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./supabase", () => ({
  SUPABASE_ENV: { url: "https://test.supabase.co", anonKey: "test-key" },
  isCloudSyncConfigured: () => true,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => {
    // Auth finishes before a later startup consumer reads the callback URL.
    window.location.search = "";
    return {};
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { location: { search: "?code=test-code" } });
});
afterEach(() => vi.unstubAllGlobals());

it("retains an OAuth return consumed by another startup consumer, once only", async () => {
  const { getSupabase, takeAuthReturn } = await import("./client");
  await getSupabase();
  expect(window.location.search).toBe("");
  expect(takeAuthReturn()).toBe(true);
  await getSupabase();
  expect(takeAuthReturn()).toBe(false);
});

it("does not report a return for a regular signed-in page load", async () => {
  window.location.search = "";
  const { getSupabase, takeAuthReturn } = await import("./client");
  await getSupabase();
  expect(takeAuthReturn()).toBe(false);
});
