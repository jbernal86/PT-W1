// Athlete looks: the data that describes how an athlete appears, the default looks and the upgrade path for looks
// stored by earlier versions. Pure data and functions (no three.js) so it is cheap to import and to unit-test.
import type { BodyParams } from './skeleton';

/**
 * The two bodies a demo is shown with: build and sex as chosen, both at the height halfway between the two.
 * Grips and chokes are places on a body. With different heights they stop landing where the instruction says, and a movement that was
 * checked for one pair would be a different, unchecked movement for another.
 */
export function matchBodies(a: BodyParams, b: BodyParams): [BodyParams, BodyParams] {
  if (a.height === b.height) return [a, b];
  const height = Math.round(((a.height + b.height) / 2) * 1e3) / 1e3;
  return [{ ...a, height }, { ...b, height }];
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

/**
 * How the athletes are drawn. Performance is the athletes as they look; technical colours each athlete in one hue of its
 * own, so it is plain whose limb is whose; anatomy shows the frame inside a see-through body.
 * A viewing choice, not part of a look: it is kept with the view preferences (app/viewPrefs.ts).
 */
export const VISUAL_MODES = ['performance', 'technical', 'anatomy'] as const;
export type VisualMode = (typeof VISUAL_MODES)[number];
export const VISUAL_LABELS: Record<VisualMode, string> = { performance: 'Performance', technical: 'Technical', anatomy: 'Anatomy' };
export const VISUAL_HINTS: Record<VisualMode, string> = {
  performance: 'As the athletes look.',
  technical: 'One colour per athlete, so it is plain whose limb is whose: orange and blue, hands and feet paler.',
  anatomy: 'Bones, joints and the way each limb travels, inside a see-through body.',
};
/** The hue each athlete keeps in the technical and anatomy views: A warm, B cool, apart for every kind of colour sight. */
export const IDENTITY = { A: '#e9752a', B: '#2f7fe0' } as const;
export const IDENTITY_NAMES = { A: 'orange', B: 'blue' } as const;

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

// ---- the colour that says "look here" -----------------------------------------------------------------------
// Athletes keep their own colours; what a step is about is marked around them in a colour neither of them wears.

/** Signal yellow first; cyan and then lime when somebody is already in yellow. */
export const ATTENTION_COLORS = ['#ffd21f', '#2ee6f2', '#a6ff3d'] as const;

/** Lightness and the two colour axes of a `#rrggbb` colour (OKLab), where equal distances look about equally different. */
export function okLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (x: string, y: string) => { const a = okLab(x), b = okLab(y); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
/** how different from every garment a marking colour has to be to count as not worn */
export const ATTENTION_DISTANCE = 0.13;

export function attentionColor(...looks: (AthleteLook | undefined)[]): string {
  const worn = looks.flatMap((l) => (l ? [l.top, l.bottom, BELT_COLORS[l.belt]] : [])).filter((c) => /^#[0-9a-f]{6}$/i.test(c ?? ''));
  const nearest = (c: string) => (worn.length ? Math.min(...worn.map((w) => apart(c, w))) : 1);
  return ATTENTION_COLORS.find((c) => nearest(c) >= ATTENTION_DISTANCE) ?? [...ATTENTION_COLORS].sort((x, y) => nearest(y) - nearest(x))[0];
}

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
