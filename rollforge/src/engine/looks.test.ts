import { describe, expect, it } from 'vitest';
import { ATTENTION_COLORS, ATTENTION_DISTANCE, BELT_COLORS, HAIR_COLORS, LOOK_A, LOOK_B, LOOK_VERSION, SKIN_TONES, STYLISED_TONES, isStylisedSkin, matchBodies, attentionColor, okLab, upgradeLook, upgradeProfileLooks, type AthleteLook } from './looks';

// the default looks exactly as the first release stored them
const OLD_A = {
  body: { sex: 'm', height: 1.8, build: 0 }, outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'none' },
  skin: '#3a3d45', top: '#1d1f24', bottom: '#1d1f24', trim: '#e11d2e', hair: '#0c0c0e', belt: 'blue', stripes: 2,
} as AthleteLook;
const OLD_B = {
  body: { sex: 'm', height: 1.8, build: 0 }, outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'none' },
  skin: '#8b8f98', top: '#e9e6df', bottom: '#e9e6df', trim: '#3a3d45', hair: '#2a2b30', belt: 'purple', stripes: 1,
} as AthleteLook;

describe('default looks', () => {
  it('are told apart at a glance: different gi, skin and hair', () => {
    expect(LOOK_A.top).not.toBe(LOOK_B.top);
    expect(LOOK_A.skin).not.toBe(LOOK_B.skin);
    expect(LOOK_A.outfit.hair).not.toBe(LOOK_B.outfit.hair);
    expect(LOOK_A.top).toBe('#e9e6df');
    expect(LOOK_B.top).toBe('#1f4a9c');
  });
  it('use a real skin tone and a listed hair color, and carry the current version', () => {
    for (const l of [LOOK_A, LOOK_B]) {
      expect(SKIN_TONES).toContain(l.skin);
      expect(HAIR_COLORS).toContain(l.hair);
      expect(isStylisedSkin(l.skin)).toBe(false);
      expect(l.v).toBe(LOOK_VERSION);
    }
  });
  it('keep graphite as an explicit stylised choice', () => {
    expect(STYLISED_TONES).toContain('#3a3d45');
    for (const t of STYLISED_TONES) expect(isStylisedSkin(t)).toBe(true);
    for (const t of SKIN_TONES) expect(isStylisedSkin(t)).toBe(false);
  });
});

describe('upgradeLook', () => {
  it('maps the untouched old defaults to the new ones', () => {
    const a = upgradeLook(OLD_A);
    expect(a).toMatchObject({ skin: LOOK_A.skin, top: LOOK_A.top, bottom: LOOK_A.bottom, trim: LOOK_A.trim, hair: LOOK_A.hair, v: LOOK_VERSION });
    expect(a.outfit.hair).toBe(LOOK_A.outfit.hair);
    const b = upgradeLook(OLD_B);
    expect(b).toMatchObject({ skin: LOOK_B.skin, top: LOOK_B.top, bottom: LOOK_B.bottom, trim: LOOK_B.trim, hair: LOOK_B.hair, beard: LOOK_B.beard, v: LOOK_VERSION });
    expect(b.outfit.hair).toBe(LOOK_B.outfit.hair);
  });
  it('keeps belt, stripes, attire and body', () => {
    const mine: AthleteLook = { ...OLD_A, belt: 'white', stripes: 0, body: { sex: 'f', height: 1.62, build: -0.7 }, outfit: { ...OLD_A.outfit, sleeves: 'long', bottoms: 'spats' } };
    const up = upgradeLook(mine);
    expect(up.belt).toBe('white');
    expect(up.stripes).toBe(0);
    expect(up.body).toEqual({ sex: 'f', height: 1.62, build: -0.7 });
    expect(up.outfit).toEqual({ attire: 'gi', sleeves: 'long', bottoms: 'spats', hair: LOOK_A.outfit.hair });
    expect(up.skin).toBe(LOOK_A.skin);
  });
  it('keeps no-gi clothing colors and only gives the athlete skin and hair', () => {
    const nogi: AthleteLook = { ...OLD_A, outfit: { ...OLD_A.outfit, attire: 'nogi' } };
    const up = upgradeLook(nogi);
    expect(up.outfit.attire).toBe('nogi');
    expect([up.top, up.bottom, up.trim]).toEqual([OLD_A.top, OLD_A.bottom, OLD_A.trim]);
    expect(up.skin).toBe(LOOK_A.skin);
    expect(up.outfit.hair).toBe(LOOK_A.outfit.hair);
  });
  it('is case-insensitive about stored colors', () => {
    expect(upgradeLook({ ...OLD_A, skin: '#3A3D45', trim: '#E11D2E' }).skin).toBe(LOOK_A.skin);
  });
  it('does not touch a customized look', () => {
    const cases: AthleteLook[] = [
      { ...OLD_A, skin: '#c68e63' },
      { ...OLD_A, top: '#1f4a9c', bottom: '#1f4a9c', trim: '#0f2a5e' },
      { ...OLD_A, trim: '#f3f4f5' },
      { ...OLD_A, hair: '#7a5230' },
      { ...OLD_A, outfit: { ...OLD_A.outfit, hair: 'bun' } },
      { ...OLD_B, skin: '#3a3d45' },
    ];
    for (const c of cases) expect(upgradeLook(c)).toBe(c);
  });
  it('does not touch a look written by this version, even one that chose graphite on a black gi', () => {
    const chosen: AthleteLook = { ...OLD_A, v: LOOK_VERSION };
    expect(upgradeLook(chosen)).toBe(chosen);
    expect(upgradeLook(LOOK_A)).toBe(LOOK_A);
    expect(upgradeLook(LOOK_B)).toBe(LOOK_B);
  });
  it('is idempotent', () => {
    const once = upgradeLook(OLD_A);
    expect(upgradeLook(once)).toBe(once);
  });
  it('survives junk', () => {
    expect(upgradeLook(undefined as unknown as AthleteLook)).toBeUndefined();
    const noOutfit = { skin: '#3a3d45' } as AthleteLook;
    expect(upgradeLook(noOutfit)).toBe(noOutfit);
  });
});

describe('upgradeProfileLooks', () => {
  it('upgrades both looks and leaves the rest of the profile alone', () => {
    const p = { id: 'me', name: 'x', look: { ...OLD_A, belt: 'white' as const, stripes: 0 }, opponentLook: OLD_B };
    const up = upgradeProfileLooks(p);
    expect(up.name).toBe('x');
    expect(up.look.skin).toBe(LOOK_A.skin);
    expect(up.look.belt).toBe('white');
    expect(up.opponentLook.top).toBe(LOOK_B.top);
  });
  it('returns the same object when there is nothing to do', () => {
    const p = { look: LOOK_A, opponentLook: { ...OLD_B, skin: '#c68e63' } };
    expect(upgradeProfileLooks(p)).toBe(p);
    const empty = {};
    expect(upgradeProfileLooks(empty)).toBe(empty);
  });
});

describe('matchBodies', () => {
  const at = (height: number, sex: 'm' | 'f' = 'm', build = 0.3) => ({ sex, height, build });
  it('leaves partners of the same height exactly as chosen', () => {
    const a = at(1.8), b = at(1.8, 'f', -0.5);
    expect(matchBodies(a, b)[0]).toBe(a);
    expect(matchBodies(a, b)[1]).toBe(b);
  });
  it('shows both at the height in the middle and keeps build and body type, whoever is taller', () => {
    for (const [x, y] of [[1.5, 2.05], [2.05, 1.5], [1.7, 1.8]] as const) {
      const [a, b] = matchBodies(at(x), at(y, 'f', -0.5));
      expect(a.height).toBe(b.height);
      expect(a.height).toBeCloseTo((x + y) / 2, 3);
      expect(a).toMatchObject({ sex: 'm', build: 0.3 });
      expect(b).toMatchObject({ sex: 'f', build: -0.5 });
    }
  });
  it('gives the same answer when applied twice', () => {
    const once = matchBodies(at(1.5), at(2.05));
    expect(matchBodies(...once)).toEqual(once);
  });
});

describe('the colour that marks what a step is about', () => {
  const dressed = (top: string, bottom: string) => ({ ...LOOK_A, top, bottom });
  const apart = (x: string, y: string) => Math.hypot(...okLab(x).map((v, i) => v - okLab(y)[i]));
  it('is not worn by either athlete', () => {
    for (const looks of [[LOOK_A, LOOK_B], [dressed('#16171a', '#c4202c'), LOOK_B], [dressed('#f2c200', '#f2c200'), LOOK_B], [dressed('#2ee6f2', '#ffd21f'), LOOK_B]]) {
      const mark = attentionColor(...looks);
      expect(ATTENTION_COLORS).toContain(mark);
      for (const l of looks) for (const c of [l.top, l.bottom, BELT_COLORS[l.belt]]) expect(apart(mark, c)).toBeGreaterThanOrEqual(ATTENTION_DISTANCE);
    }
  });
  it('is yellow unless someone wears yellow', () => {
    expect(attentionColor(LOOK_A, LOOK_B)).toBe('#ffd21f');
    expect(attentionColor(dressed('#f2c200', '#16171a'), LOOK_B)).not.toBe('#ffd21f');
    expect(attentionColor(undefined)).toBe('#ffd21f');
  });
});
