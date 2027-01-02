"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { useSyncStore } from "@/store/useSyncStore";
import { getSupabase } from "@/data/sync/client";
import { SUPABASE_ENV, isCloudSyncConfigured } from "@/data/sync/supabase";
import { lastRep, previewFrames } from "@/lib/vision/preview";
import type { Report } from "@/lib/vision/recording";
import type { Movement } from "@/lib/vision/tracker";

export function VisionCoach({ report, exercise, url }: { report: Report; exercise: Movement; url: string }) {
  const t = useT();
  const user = useSyncStore(s => s.switchTo ? null : s.userId);
  const [frames, setFrames] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [reply, setReply] = useState<{ observation: string; cue: string }>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const selected = lastRep(report);
  if (!selected || !isCloudSyncConfigured()) return null;
  const { times, number } = selected;

  function cancel() {
    active.current?.abort();
    active.current = null;
    setFrames(undefined);
    setBusy(false);
    setError(undefined);
  }
  async function run() {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setBusy(true);
    setError(undefined);
    const timeout = setTimeout(() => {
      if (active.current === controller) {
        cancel();
        setError(t("AI unavailable. Local results are unchanged."));
      }
    },35000);
    try {
      if (!frames) {
        const images = await previewFrames(url, times, signal);
        if (!signal.aborted) setFrames(images);
        return;
      }
      if (!user) { setError(t("Sign in before recording to use AI feedback.")); return; }
      const { data: { session } } = await (await getSupabase()).auth.getSession();
      if (signal.aborted) return;
      if (!session || session.user.id !== user || useSyncStore.getState().switchTo) throw new Error("session");
      const response = await fetch(SUPABASE_ENV.url + "/functions/v1/vision-review", {
        method: "POST", signal, redirect: "error", cache: "no-store",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ENV.anonKey!, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ consent:"mistral-zai-v1", exercise, lang:t.lang, frames }),
      });
      if (response.status === 429) {
        setError(t("AI is busy. Try again later."));
        return;
      }
      if (!response.ok) throw new Error("review");
      const data = await response.json();
      if (typeof data.observation !== "string" || typeof data.cue !== "string") throw new Error("format");
      if (!signal.aborted) {
        setReply(data);
        setFrames(undefined);
      }
    } catch {
      if (!signal.aborted) setError(t("AI unavailable. Local results are unchanged."));
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return <section aria-label="AI Coach" className="my-3 border-t border-line pt-2 text-sm">
    <p className="font-bold">AI Coach · {t("Rep {n}", { n:number })}</p>
    {reply ? <div className="mt-2 space-y-2" role="status">
      <p>{reply.observation}</p>
      <p className="font-semibold">{reply.cue}</p>
      <p className="text-xs text-text-muted">{t("Three stills cannot establish safe form.")}</p>
    </div> : <>
      {frames && <>
        <div className="my-2 grid grid-cols-3 gap-1">
          {frames.map((frame,i) => <figure key={i}>
            <div role="img" aria-label={t("Frame {n}",{n:i+1})} className="aspect-square rounded-lg bg-black bg-contain bg-center bg-no-repeat" style={{backgroundImage:"url("+frame+")"}} />
            <figcaption className="num text-center text-xs">{(times[i]/1000).toFixed(2)} s</figcaption>
          </figure>)}
        </div>
        <p className="text-xs text-text-muted">{t("Supabase sends these 3 images, exercise and language to Mistral. If that fails, Z.ai may receive the same data. Faces and surroundings may be visible. The video stays on your device.")}</p>
      </>}
      <div className="flex flex-wrap items-center justify-between gap-1">
        {!user && frames ? <p className="my-2 text-xs">{t("Sign in before recording to use AI feedback.")}</p> :
          <button type="button" className="min-h-11 font-semibold text-accent-text" disabled={busy} onClick={run}>
            {busy ? t("Working…") : frames ? t("Send 3 images") : t("Preview images locally")}
          </button>}
        {(frames || busy) && <button type="button" className="min-h-11" onClick={cancel}>{t("Cancel")}</button>}
      </div>
      {error && <p role="alert" className="text-xs">{error}</p>}
    </>}
  </section>;
}
