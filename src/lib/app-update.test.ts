import { describe, expect, it, vi } from "vitest";
import { AUTO_CHECK_MS, changelogLines, checkDue, checkForUpdate, compareBuild, parseRelease, putOff } from "./app-update";

const request = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/core", () => ({ CapacitorHttp: { request } }));

const release = {
  tag_name: "abot-130",
  name: "ABOT 1.0.130",
  body: "Dock in liquid glass",
  published_at: "2026-11-10T08:00:00Z",
  assets: [{ name: "abot-1.0.130.apk", browser_download_url: "https://github.com/jfr-wrld/ABOT/releases/download/abot-130/abot-1.0.130.apk" }],
};

const rel = (channel: "apk" | "abot", n: number) => ({
  ...release,
  tag_name: `${channel}-${n}`,
  body: `Build ${n}`,
  assets: [{ name: `abot-1.0.${n}.apk`, browser_download_url: `https://github.com/jfr-wrld/ABOT/releases/download/${channel}-${n}/abot-1.0.${n}.apk` }],
});

describe("app updates", () => {
  it("takes the APK only from this repository's release for that tag", () => {
    const url = (u: string) => ({ ...release, assets: [{ name: "abot-1.0.130.apk", browser_download_url: u }] });
    expect(parseRelease(url("https://github.com/attacker/ABOT/releases/download/abot-130/abot-1.0.130.apk"))).toBeNull();
    expect(parseRelease(url("https://github.com/jfr-wrld/ABOT/releases/download/abot-129/abot-1.0.130.apk"))).toBeNull();
    expect(parseRelease(url("https://github.com/jfr-wrld/ABOT/releases/download/abot-130/../x/evil.apk"))).toBeNull();
    expect(parseRelease(url("http://github.com/jfr-wrld/ABOT/releases/download/abot-130/abot-1.0.130.apk"))).toBeNull();
  });

  it("never offers an apk- release: that channel was signed with the old public debug key", () => {
    // Security audit 2026-11-13: the apk- channel is retired, even if such a release reappears.
    expect(parseRelease(rel("apk", 170))).toBeNull();
    const list = [rel("apk", 999), rel("abot", 226)].map(parseRelease).filter((r) => r !== null);
    expect(compareBuild(list, 220)).toMatchObject({ kind: "available", release: { build: 226 } });
  });

  it("reads an APK release: build, version, download link", () => {
    expect(parseRelease(release)).toMatchObject({ build: 130, version: "1.0.130", apkUrl: release.assets[0]!.browser_download_url });
    expect(parseRelease({ ...release, tag_name: "v2" })).toBeNull();
    expect(parseRelease({ ...release, assets: [] })).toBeNull();
    expect(parseRelease(null)).toBeNull();
  });

  it("offers only a bigger build", () => {
    const r = parseRelease(release);
    expect(compareBuild(r, 129).kind).toBe("available");
    expect(compareBuild(r, 130).kind).toBe("current");
    expect(compareBuild(null, 1).kind).toBe("none");
  });

  it("no release yet, a failed request and a good answer", async () => {
    const res = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect(await checkForUpdate(1, res(404, {}))).toEqual({ kind: "none" });
    expect(await checkForUpdate(1, res(500, {}))).toEqual({ kind: "error" });
    expect((await checkForUpdate(120, res(200, [release]))).kind).toBe("available");
    expect(await checkForUpdate(1, (async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toEqual({ kind: "error" });
  });

  it.each([403, 429])("uses the published tag when REST returns %i", async status => {
    const url = "https://github.com/jfr-wrld/ABOT/releases/tag/abot-386";
    request.mockResolvedValueOnce({ status: 200, url });
    const result = await checkForUpdate(385, async () => new Response(null, { status }));
    expect(request).toHaveBeenCalledWith(expect.objectContaining({
      method: "HEAD", url: "https://github.com/jfr-wrld/ABOT/releases/latest",
    }));
    expect(result).toMatchObject({ kind: "available", release: {
      build: 386, apkUrl: "https://github.com/jfr-wrld/ABOT/releases/download/abot-386/abot-1.0.386.apk",
    } });
  });

  it("does not offer a downgrade if the API is unreachable", async () => {
    request.mockResolvedValueOnce({ status: 200, url: "https://github.com/jfr-wrld/ABOT/releases/tag/abot-385" });
    expect(await checkForUpdate(386, async () => { throw new Error("offline"); })).toEqual({ kind: "current", build: 386 });
  });

  it.each(["other/ABOT/releases/tag/abot-400", "jfr-wrld/ABOT/releases/tag/apk-400",
    "jfr-wrld/ABOT/releases/tag/abot-400/other"])("rejects unexpected redirect %s", async path => {
    request.mockResolvedValueOnce({ status: 200, url: "https://github.com/" + path });
    expect(await checkForUpdate(385, async () => new Response(null, { status: 403 }))).toEqual({ kind: "error" });
  });

  it("finds the newest abot- release behind older apk- ones, in GitHub's order", async () => {
    const list = [...Array.from({ length: 10 }, (_, i) => rel("apk", 170 - i)), rel("abot", 180), rel("abot", 176)];
    let asked = "";
    const fetcher = (async (url: string) => {
      asked = url;
      return new Response(JSON.stringify(list), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await checkForUpdate(176, fetcher);
    expect(asked).toContain("per_page=30");
    expect(r).toMatchObject({ kind: "available", release: { build: 180 } });
  });

  it("gathers every newer build into the changelog, newest first", () => {
    const at = (n: number) => parseRelease(rel("abot", n))!;
    const r = compareBuild([at(128), at(130), at(129), at(127)], 128);
    expect(r.kind).toBe("available");
    if (r.kind !== "available") return;
    expect(r.release.build).toBe(130);
    expect(r.changes.map((c) => c.build)).toEqual([130, 129]);
  });

  it("turns release notes into changelog lines", () => {
    expect(changelogLines("## What's new\n- Streak flame\n* Workout bar shortcuts\n\n1. Faster updates\n")).toEqual([
      "What's new",
      "Streak flame",
      "Workout bar shortcuts",
      "Faster updates",
    ]);
  });

  it("asks GitHub again on return at most every 30 minutes, and Later waits a day for that build", () => {
    expect(checkDue(null, 0)).toBe(true);
    expect(checkDue(0, AUTO_CHECK_MS - 1)).toBe(false);
    expect(checkDue(0, AUTO_CHECK_MS)).toBe(true);
    expect(putOff({ build: 130, until: 1000 }, 130, 500)).toBe(true);
    expect(putOff({ build: 130, until: 1000 }, 131, 500)).toBe(false);
    expect(putOff({ build: 130, until: 1000 }, 130, 1000)).toBe(false);
  });
});
