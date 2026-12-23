import { expect, it } from "vitest";
import { NATIVE_REDIRECT, parseNativeCallback } from "./native-auth";

it("reads a single code on the registered callback", () => {
  expect(parseNativeCallback("app.abot.gym://auth/callback?code=test%2B1#")).toEqual({ code: "test+1" });
});

it("ignores unrelated links and ambiguous or empty callbacks", () => {
  for (const suffix of ["/other?code=test", "", "?code=%20", "?code=a&code=b", "#?code=a"]) {
    expect(parseNativeCallback(NATIVE_REDIRECT + suffix)).toBeNull();
  }
});

it("does not exchange a code or display external text on an OAuth error", () => {
  expect(parseNativeCallback(NATIVE_REDIRECT + "?error=denied&code=a&error_description=text")).toEqual({ code: null });
});
