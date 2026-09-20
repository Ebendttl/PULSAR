// Deterministic "pulse signature" art derived from an on-chain ID.
// Same ID -> same artwork, forever, on every device. No storage needed.

/** FNV-1a: tiny, fast, well-distributed 32-bit hash. */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 PRNG seeded from the hash, for reproducible sequences. */
export function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Palettes drawn from Lagos at dusk: harmattan haze, Atlantic teal,
// adire indigo, palm-oil orange, Eko neon.
const PALETTES: [string, string, string][] = [
  ["#ff6b2c", "#ffb36b", "#2a0f05"],
  ["#7cf7d4", "#2fb59a", "#03201a"],
  ["#8b7cff", "#c6bdff", "#120b33"],
  ["#ff4f8b", "#ffa3c2", "#2b0716"],
  ["#ffc24b", "#fff0c2", "#2b1d02"],
  ["#4fb3ff", "#bfe3ff", "#04192b"],
  ["#e8ff5a", "#f6ffc2", "#1e2402"],
];

export interface Signature {
  primary: string;
  secondary: string;
  deep: string;
  rings: number;
  beamAngle: number;
  beamWidth: number;
  stars: { x: number; y: number; r: number; o: number }[];
  wobble: number;
}

export function signature(id: string): Signature {
  const random = rng(hash32(id));
  const [primary, secondary, deep] = PALETTES[Math.floor(random() * PALETTES.length)];
  return {
    primary,
    secondary,
    deep,
    rings: 3 + Math.floor(random() * 5),
    beamAngle: Math.round(random() * 180),
    beamWidth: 4 + random() * 10,
    wobble: random(),
    stars: Array.from({ length: 28 }, () => ({
      x: random() * 100,
      y: random() * 100,
      r: random() * 0.5 + 0.1,
      o: random() * 0.6 + 0.15,
    })),
  };
}
