/**
 * Barbell plate loading: which plates go on each sleeve for a target weight.
 *
 * Per side: weightPerSide = (target - bar) / 2. Plates come
 * in pairs; a size is available in any number unless `pairs` caps it (pairs[i] for inventory[i],
 * so 2 pairs of 20s put at most two 20s on each sleeve). Whatever
 * the plates cannot make is returned as `remainder` (total, both sides), so the lifter sees how
 * close the bar gets. Arithmetic runs in integer grams, so 1.25 kg steps never drift.
 */

export type PlateUnit = "kg" | "lbs";

export interface PlateCount {
  /** Plate weight in the calculator's unit. */
  plate: number;
  /** Plates of this size on ONE sleeve. */
  count: number;
}

export interface PlateLoad {
  /** Heaviest first: the order they go on, from the collar out. */
  perSide: PlateCount[];
  /** Plates on one sleeve, in the unit. */
  perSideWeight: number;
  /** Bar plus both sleeves: what is actually on the bar. */
  loaded: number;
  /** Target minus loaded; 0 when the target is met exactly. Never negative. */
  remainder: number;
  /** The target is lighter than the empty bar. */
  belowBar: boolean;
}

/** Default inventories and bar presets, per unit. */
export const PLATE_SETS: Record<PlateUnit, { plates: number[]; bars: { weight: number; label: string }[]; step: number }> = {
  kg: {
    plates: [25, 20, 15, 10, 5, 2.5, 1.25],
    bars: [
      { weight: 20, label: "Olympic bar" },
      { weight: 15, label: "Women's / short bar" },
      { weight: 10, label: "EZ-curl bar" },
      { weight: 0, label: "Plate-loaded machine" },
    ],
    step: 2.5,
  },
  lbs: {
    plates: [45, 35, 25, 10, 5, 2.5],
    bars: [
      { weight: 45, label: "Olympic bar" },
      { weight: 35, label: "Women's / short bar" },
      { weight: 25, label: "EZ-curl bar" },
      { weight: 0, label: "Plate-loaded machine" },
    ],
    step: 5,
  },
};

const G = 1000;
const grams = (w: number) => Math.round(w * G);

export function calculatePlates(target: number, bar: number, inventory: number[], pairs: (number | undefined)[] = []): PlateLoad {
  const cap = new Map<number, number>();
  inventory.forEach((p, i) => {
    const n = pairs[i];
    if (n !== undefined && Number.isFinite(n) && n >= 0) cap.set(grams(p), Math.floor(n));
  });
  const sizes = [...new Set(inventory.filter((p) => Number.isFinite(p) && p > 0).map(grams))].sort((a, b) => b - a);
  const targetG = Math.max(0, grams(target));
  const barG = Math.max(0, grams(bar));
  if (targetG < barG) {
    return { perSide: [], perSideWeight: 0, loaded: bar, remainder: 0, belowBar: true };
  }
  let left = Math.floor((targetG - barG) / 2);
  let perSide: PlateCount[] = [];
  for (const size of sizes) {
    const count = Math.min(Math.floor(left / size), cap.get(size) ?? Infinity);
    if (count > 0) {
      perSide.push({ plate: size / G, count });
      left -= count * size;
    }
  }
  if (left > 0) {
    const memo = new Map<string, { weight: number; plates: PlateCount[] }>();
    const best = (i: number, remaining: number): { weight: number; plates: PlateCount[] } => {
      if (i === sizes.length || remaining === 0) return { weight: 0, plates: [] };
      const key = `${i}:${remaining}`;
      const cached = memo.get(key);
      if (cached) return cached;
      const size = sizes[i]!;
      let result = { weight: 0, plates: [] as PlateCount[] };
      const max = Math.min(Math.floor(remaining / size), cap.get(size) ?? Infinity);
      for (let count = max; count >= 0; count--) {
        const rest = best(i + 1, remaining - count * size);
        const weight = count * size + rest.weight;
        if (weight > result.weight) result = { weight, plates: [...(count ? [{ plate: size / G, count }] : []), ...rest.plates] };
        if (weight === remaining) break;
      }
      memo.set(key, result);
      return result;
    };
    perSide = best(0, Math.floor((targetG - barG) / 2)).plates;
  }
  const sideG = perSide.reduce((s, p) => s + grams(p.plate) * p.count, 0);
  const loadedG = barG + 2 * sideG;
  return {
    perSide,
    perSideWeight: sideG / G,
    loaded: loadedG / G,
    remainder: Math.max(0, targetG - loadedG) / G,
    belowBar: false,
  };
}

/** Every plate on one sleeve in loading order (collar out), for drawing. */
export function sleeveStack(load: PlateLoad): number[] {
  return load.perSide.flatMap(({ plate, count }) => Array.from({ length: count }, () => plate));
}

/**
 * IWF-inspired colours for the dark theme, by rank in the kg set; lbs plates take the colour of
 * the same rank (45 lb as 25 kg, and so on). `edge` outlines plates that would vanish on black.
 */
export const PLATE_COLORS: { fill: string; edge?: string; name: string }[] = [
  { fill: "#c8102e", name: "Red" },
  { fill: "#1f4fa3", name: "Blue" },
  { fill: "#e0a100", name: "Yellow" },
  { fill: "#2e7d32", name: "Green" },
  { fill: "#f2efe8", name: "White" },
  { fill: "#1d1b17", edge: "#8a8478", name: "Black" },
  { fill: "#8a8478", edge: "#b3ada0", name: "Grey" },
];

export function plateColor(plate: number, unit: PlateUnit) {
  const rank = PLATE_SETS[unit].plates.indexOf(plate);
  return PLATE_COLORS[rank >= 0 ? rank : PLATE_COLORS.length - 1];
}

/** Drawing size of a plate relative to a full-size bumper: [height 0..1, thickness in units]. */
export function plateShape(plate: number, unit: PlateUnit): { height: number; thickness: number } {
  const rank = PLATE_SETS[unit].plates.indexOf(plate);
  // Bumpers (the four heaviest) share the 450 mm diameter; change plates get smaller.
  const heights = [1, 1, 1, 1, 0.56, 0.47, 0.38];
  const thickness = [26, 22, 19, 15, 10, 8, 6];
  const r = rank >= 0 ? rank : heights.length - 1;
  return { height: heights[r], thickness: thickness[r] };
}
