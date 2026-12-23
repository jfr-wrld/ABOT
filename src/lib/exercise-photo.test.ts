import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { illustrations } from "@/data/exercise-illustrations";
import { loadExtendedLibrary } from "@/data/extended-library";
import { illustrationFrames, bundledThumb, hasPhoto, localPhoto, ownPhotos, remotePhotoOf } from "./exercise-photo";
import { SEED_EXERCISES } from "@/data/exercises";

const fedb = (id: string, images: string[]) => ({ id: `fedb-${id}`, media: images.length ? { motionUrls: images } : {} });

describe("hasPhoto", () => {
  it("is true for a seed exercise with its bundled photo and one with only a local illustration", () => {
    expect(hasPhoto(SEED_EXERCISES.find((e) => e.id === "bench-press-barbell")!)).toBe(true);
    expect(hasPhoto(SEED_EXERCISES.find((e) => e.id === "pike-push-up")!)).toBe(true);
  });

  it("needs images on a free-exercise-db row: no file ships for one without", () => {
    expect(hasPhoto(fedb("Ab_Roller", ["https://x/Ab_Roller/0.jpg"]))).toBe(true);
    expect(bundledThumb(fedb("Ab_Roller", ["https://x/Ab_Roller/0.jpg"]))).toBe("/thumbs/fedb/Ab_Roller.webp");
    expect(hasPhoto(fedb("Kettlebell_Halo", []))).toBe(false);
  });

  it("is false for Atlas and custom exercises", () => {
    expect(hasPhoto({ id: "atlas-chest-press-machine", media: {} })).toBe(false);
    expect(hasPhoto({ id: "custom-123", media: {} })).toBe(false);
  });
});

describe("the lifter's own photos", () => {
  const jpeg = "data:image/jpeg;base64,/9j/AAAA";
  it("count as a photo, start first, and never as a remote one", () => {
    const mine = { id: "custom-1", media: { motionUrls: [jpeg, jpeg.replace("AAAA", "BBBB")] } };
    expect(hasPhoto(mine)).toBe(true);
    expect(localPhoto(mine)).toBe(jpeg);
    expect(ownPhotos(mine)).toHaveLength(2);
    expect(remotePhotoOf(mine)).toBeUndefined();
  });
  it("leave dataset links alone", () => {
    expect(ownPhotos({ id: "x", media: { motionUrls: ["https://x/0.jpg"] } })).toEqual([]);
  });
});

it("ships all mapped poses against actual library IDs and respects personal photos", async () => {
  const catalog = [...SEED_EXERCISES, ...await loadExtendedLibrary()];
  const ids = new Set(catalog.map(ex => ex.id));
  expect([...illustrations.keys()].filter(id => !ids.has(id))).toEqual([]);
  for (const [id, [, count]] of illustrations) {
    const frames = illustrationFrames({ id, media: {} })!;
    expect(frames).toHaveLength(count);
    expect(existsSync("public" + localPhoto({ id, media: {} })), id).toBe(true);
    for (const url of frames) expect(existsSync("public" + url), url).toBe(true);
  }
  const mine = { id: "bench-press-barbell", media: { motionUrls: ["data:image/jpeg;base64,AAAA"] } };
  expect(illustrationFrames(mine)).toBeUndefined();
  expect(localPhoto(mine)).toBe(mine.media.motionUrls[0]);
  expect(catalog.filter(hasPhoto)).toHaveLength(958);
});
