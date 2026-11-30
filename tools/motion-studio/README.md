# ABOT Motion Studio

Remotion Studio over the app's own story painters, for designing the motion of the share videos.
Design time only: nothing here ships in the app. The phone makes its MP4s with
`src/lib/video-export.ts` from the very same painters, so what plays here is what the phone encodes.

```bash
cd tools/motion-studio
npm install
npm run studio
```

- **Compositions:** `Workout/workout-<layout>` (the 8 layouts) and `Streak/streak`. Each is
  1080x1920 at 30 fps, 7 s.
- **Props**, editable in Studio's right panel:
  - the layout or streak theme;
  - the sample (a full day, one lift, many records, four weeks);
  - the @handle;
  - the watermark.
- **Where the motion lives:** change it in `src/lib/story-motion.ts` (beats and timings),
  `src/lib/story-exporter.ts` (workout layouts) and `src/lib/streak-card.ts` (streak). Studio
  redraws as you save.
- **Review sheets:** `npm run frames` (or `npm run frames -- workout-arcade`) renders frames at
  0, 1, 2, 3, 4.5, 6 and 6.7 s to `out/frames/`.
  - On a machine that cannot download Remotion's browser, set `REMOTION_BROWSER` to an
    installed Chrome or Chromium.
- **Licence:** ABOT uses Remotion under its free licence (an individual or a team of at most 3).
  Renders are test renders (`--is-production=false`) and pass no licence key.

## Promo film (`Promo/abot-promo`)

The product introduction, 1080x1920 at 60 fps, 87 s, cut to the voice-over: four problems,
then ABOT answering each (libraries, last week's weight, +2.5 kg steps and volume, the rest
timer, Progress, phase macros, offline and the web, backup, import and export, appearance,
sharing to a Story) and the close. Put the voice-over at `public/promo/vo.mp3`; its line times
and the film's clock are in `src/promo/timeline.json`. It plays real ABOT screens on the sample data; the story and
streak cards and the macros come from the app's own code (`src/promo/data.ts`).

```bash
npm run dev                               # in the repo root, another terminal
node scripts/promo-capture.mjs            # screens and boxes into public/promo/ (git-ignored)
node scripts/promo-capture-2.mjs          # program library, phase setup, workout summary
node scripts/promo-capture-3.mjs          # Data & backup, Appearance in three colours (see its note)
node scripts/promo-sfx.mjs                # the sound effects, public/promo/sfx.wav
npx remotion render src/index.ts abot-promo out/abot-promo.mp4 --codec=h264 --crf=17 --is-production=false
```

- Review stills as one sheet: `node scripts/promo-stills.mjs sheet.png 3.5 14.4 27` (seconds).
- Timing lives in `src/promo/Promo.tsx` (the camera keys and each scene's times); the cue times
  in `scripts/promo-sfx.mjs` follow it.
- Saira Semi Condensed (OFL 1.1, the app's figure face) is in `public/promo-fonts/`.
