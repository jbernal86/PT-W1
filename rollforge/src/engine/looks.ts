// Athlete looks: the data that describes how an athlete appears, the default looks and the upgrade path for looks
// stored by earlier versions. Pure data and functions (no three.js) so it is cheap to import and to unit-test.
import type { BodyParams } from './skeleton';

/** Largest height difference used when two athletes work together: 9 %, about 16 cm at 1.80 m. */
export const MAX_HEIGHT_RATIO = 1.09;
/**
 * The two bodies a demo is shown with. The movements are authored for partners of similar size: with a bigger difference grips and
 * chokes no longer land where the instruction says, so both heights are moved towards each other until the difference is small enough.
 * (Every demo is checked at this limit both ways round: npm run check:demos -- --bodies.)
 */
export function matchBodies(a: BodyParams, b: BodyParams): [BodyParams, BodyParams] {
  const ratio = a.height / b.height, over = Math.max(ratio, 1 / ratio) / MAX_HEIGHT_RATIO;
  if (over <= 1 + 1e-9) return [a, b];
  const k = Math.round(Math.sqrt(over) * 1e4) / 1e4, taller = ratio > 1;
  const to = (p: BodyParams, f: number) => ({ ...p, height: Math.round(p.height * f * 1e3) / 1e3 });
  return [to(a, taller ? 1 / k : k), to(b, taller ? k : 1 / k)];
}
import type { HairStyle, OutfitParams } from './bodySdf';

export type BeltRank = 'white' | 'blue' | 'purple' | 'brown' | 'black' | 'grey' | 'yellow' | 'orange' | 'green';

export const BELT_COLORS: Record<BeltRank, string> = {
  white: '#ece9e2', blue: '#1f4fd0', purple: '#6b2fb3', brown: '#6b4226', black: '#16161a',
  grey: '#8a8d93', yellow: '#e8c21a', orange: '#e9731c', green: '#1f8a3c',
};

export type Beard = 'none' | 'stubble' | 'short';

export interface AthleteLook {
  body: BodyParams;
  outfit: OutfitParams;
  skin: string;
  top: string;
  bottom: string;
  trim: string;
  hair: string;
  belt: BeltRank;
  stripes: number;
  /** facial hair, drawn in the shader (default none) */
  beard?: Beard;
  /** look format version. Absent on looks stored before faces and hair existed; see upgradeLook. */
  v?: number;
}

/** Current look format. Anything the app writes carries this so it is never mistaken for an untouched old default. */
export const LOOK_VERSION = 2;

/** Natural skin tones, light to deep. */
export const SKIN_TONES = ['#f1d3bd', '#e0b494', '#d3a077', '#c68e63', '#a06a43', '#875736', '#5a3620'];
/** Stylised neutral finishes (the original graphite mannequin and a lighter titanium). */
export const STYLISED_TONES = ['#3a3d45', '#8b8f98'];
/** Natural hair colours: black, dark brown, brown, light brown, auburn, blond, grey. */
export const HAIR_COLORS = ['#0c0c0e', '#2b1d14', '#4a3222', '#7a5230', '#8a3b1c', '#b9a27a', '#8d8f94'];
export const STYLISED_LABELS = ['Graphite', 'Titanium'];

export const HAIR_LABELS: Record<HairStyle, string> = {
  none: 'Bald', buzz: 'Buzz', short: 'Crop', textured: 'Textured', bun: 'Bun', ponytail: 'Ponytail', braids: 'Braids',
};

/** You: classic white gi. */
export const LOOK_A: AthleteLook = {
  body: { sex: 'm', height: 1.8, build: 0 },
  outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'short' },
  skin: '#e0b494', top: '#e9e6df', bottom: '#e9e6df', trim: '#3a3d45', hair: '#2b1d14', belt: 'blue', stripes: 2, beard: 'none', v: LOOK_VERSION,
};
/** Training partner: blue gi, different skin and hair, so the two read apart at a glance. */
export const LOOK_B: AthleteLook = {
  body: { sex: 'm', height: 1.8, build: 0 },
  outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'buzz' },
  skin: '#875736', top: '#1f4a9c', bottom: '#1f4a9c', trim: '#0f2a5e', hair: '#0c0c0e', belt: 'purple', stripes: 1, beard: 'stubble', v: LOOK_VERSION,
};

// ---- upgrade of looks stored by the first release ---------------------------------------------------------
// The first release shipped faceless graphite mannequins. A stored look that still has exactly those default
// colours (and no hair) was never customised, so it is moved to the new defaults. Anything the user changed is kept.
interface OldDefault { skin: string; top: string; bottom: string; trim: string; hair: string; next: AthleteLook }
const OLD_DEFAULTS: OldDefault[] = [
  { skin: '#3a3d45', top: '#1d1f24', bottom: '#1d1f24', trim: '#e11d2e', hair: '#0c0c0e', next: LOOK_A },
  { skin: '#8b8f98', top: '#e9e6df', bottom: '#e9e6df', trim: '#3a3d45', hair: '#2a2b30', next: LOOK_B },
];
const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b;

/**
 * Map a look that still equals one of the old defaults to the matching new default.
 * Keeps the user's belt, stripes, attire (and its sleeve / bottoms choice) and body. In no-gi the clothing colours
 * are kept too (they were already the no-gi defaults); only skin and hair change.
 * A look the user customised, or any look written by this version (v >= 2), is returned unchanged (same object).
 */
export function upgradeLook(look: AthleteLook): AthleteLook {
  if (!look || typeof look !== 'object' || (look.v ?? 1) >= LOOK_VERSION) return look;
  if (!look.outfit || (look.outfit.hair ?? 'none') !== 'none') return look;
  const old = OLD_DEFAULTS.find((o) => same(look.skin, o.skin) && same(look.top, o.top) && same(look.bottom, o.bottom) && same(look.trim, o.trim) && same(look.hair, o.hair));
  if (!old) return look;
  const n = old.next;
  const gi = look.outfit.attire === 'gi';
  return {
    ...look,
    outfit: { ...look.outfit, hair: n.outfit.hair },
    skin: n.skin, hair: n.hair, beard: n.beard,
    top: gi ? n.top : look.top, bottom: gi ? n.bottom : look.bottom, trim: gi ? n.trim : look.trim,
    v: LOOK_VERSION,
  };
}

/** Upgrade both looks of a stored profile. Returns the same object when nothing changes. */
export function upgradeProfileLooks<T extends { look?: AthleteLook; opponentLook?: AthleteLook }>(p: T): T {
  if (!p || typeof p !== 'object') return p;
  const look = p.look ? upgradeLook(p.look) : p.look;
  const opponentLook = p.opponentLook ? upgradeLook(p.opponentLook) : p.opponentLook;
  return look === p.look && opponentLook === p.opponentLook ? p : { ...p, look, opponentLook };
}

/** True for the grey mannequin finishes: the face is then drawn tone-on-tone, like a sculpture. */
export function isStylisedSkin(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  return Math.max(r, g, b) - Math.min(r, g, b) < 26;
}
