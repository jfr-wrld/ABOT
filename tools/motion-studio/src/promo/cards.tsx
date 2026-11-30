import { useEffect, useRef, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import { renderStory, STORY_HEIGHT, STORY_WIDTH, type StoryFonts, type StoryPhoto, type StoryPresetId } from "@/lib/story-exporter";
import { renderStreakCard } from "@/lib/streak-card";
import { waitForFonts } from "../fonts";
import { storyData, streakData } from "./data";

/** Fonts for the app's painters, loaded once for every card on screen. */
function useStoryFonts() {
  const [fonts, setFonts] = useState<StoryFonts | null>(null);
  useEffect(() => waitForFonts(setFonts), []);
  return fonts;
}

let photoPromise: Promise<StoryPhoto> | null = null;
/**
 * The background photo: the app's own bench press image, set large and soft like a photo shot
 * with a shallow depth of field (the source is small, so it is never shown sharp).
 */
function loadPhoto(): Promise<StoryPhoto> {
  if (!photoPromise)
    photoPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = STORY_WIDTH;
        c.height = STORY_HEIGHT;
        const g = c.getContext("2d")!;
        const s = Math.max(c.width / img.width, c.height / img.height) * 1.08;
        g.filter = "blur(26px) saturate(1.05)";
        g.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
        const grey = document.createElement("canvas");
        grey.width = c.width;
        grey.height = c.height;
        const gg = grey.getContext("2d")!;
        gg.filter = "grayscale(1)";
        gg.drawImage(c, 0, 0);
        resolve({ layer: (grayscale: boolean) => (grayscale ? grey : c) });
      };
      img.onerror = reject;
      img.src = staticFile("app-thumbs/bench-press-barbell.webp");
    });
  return photoPromise;
}

function usePhoto() {
  const [photo, setPhoto] = useState<StoryPhoto | null>(null);
  useEffect(() => {
    const h = delayRender("Loading the story photo");
    loadPhoto()
      .then(setPhoto)
      .finally(() => continueRender(h));
  }, []);
  return photo;
}

/** A workout story card, drawn by the app's painter at `time` seconds of its motion. */
export function StoryCard({ preset, time, withPhoto }: { preset: StoryPresetId; time: number; withPhoto: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useStoryFonts();
  const photo = usePhoto();
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !fonts || (withPhoto && !photo)) return;
    renderStory(ctx, storyData, { preset, photo: withPhoto ? photo : null, overlay: 0.45, grayscale: false, hideWatermark: false }, fonts, time);
  });
  return <canvas ref={ref} width={STORY_WIDTH} height={STORY_HEIGHT} style={{ width: "100%", height: "100%", display: "block" }} />;
}

/** The week streak card, Volt Flame theme, at `time` seconds of its motion. */
export function StreakCard({ time }: { time: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useStoryFonts();
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx && fonts) renderStreakCard(ctx, streakData, { theme: "volt-flame", hideWatermark: false }, fonts, time);
  });
  return <canvas ref={ref} width={STORY_WIDTH} height={STORY_HEIGHT} style={{ width: "100%", height: "100%", display: "block" }} />;
}
