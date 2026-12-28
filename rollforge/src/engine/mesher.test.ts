import { describe, expect, it } from 'vitest';
import { bodyKey, buildBody, HAIR_STYLES, hairline, type OutfitParams } from './bodySdf';
import { generateBodyMesh, warpPoint } from './mesher';

const GI: OutfitParams = { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'short' };
const BODY = { sex: 'm' as const, height: 1.8, build: 0 };

describe('body mesh', () => {
  const model = buildBody(BODY, GI);
  const mesh = generateBodyMesh(model, 0.016);
  const n = mesh.position.length / 3;

  it('is watertight: no open edges (two sheets may share an edge where thin parts touch)', () => {
    const edges = new Map<number, number>();
    for (let i = 0; i < mesh.index.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const a = mesh.index[i + e], b = mesh.index[i + ((e + 1) % 3)];
        const k = a < b ? a * n + b : b * n + a;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
    let open = 0, shared = 0;
    for (const c of edges.values()) { if (c === 4) shared++; else if (c !== 2) open++; }
    expect(open).toBe(0);
    expect(shared).toBeLessThan(edges.size * 0.005);
  });

  it('has finite positions, unit normals and normalized skin weights', () => {
    for (let i = 0; i < n; i++) {
      const nx = mesh.normal[i * 3], ny = mesh.normal[i * 3 + 1], nz = mesh.normal[i * 3 + 2];
      expect(Number.isFinite(mesh.position[i * 3] + mesh.position[i * 3 + 1] + mesh.position[i * 3 + 2])).toBe(true);
      expect(Math.abs(Math.hypot(nx, ny, nz) - 1)).toBeLessThan(1e-3);
      const w = mesh.skinWeight[i * 4] + mesh.skinWeight[i * 4 + 1] + mesh.skinWeight[i * 4 + 2] + mesh.skinWeight[i * 4 + 3];
      expect(Math.abs(w - 1)).toBeLessThan(1e-3);
    }
  });

  it('carries four garment and four extra values per vertex, with cavity in 0..1', () => {
    expect(mesh.garment.length).toBe(n * 4);
    expect(mesh.extra.length).toBe(n * 4);
    for (let i = 0; i < n; i++) {
      const cav = mesh.extra[i * 4 + 2];
      expect(cav).toBeGreaterThanOrEqual(0);
      expect(cav).toBeLessThanOrEqual(1);
    }
  });

  it('spends extra resolution on the head and the hands', () => {
    // vertices per unit of height: the head band against a band of the chest
    let head = 0, chest = 0;
    for (let i = 0; i < n; i++) {
      const y = mesh.position[i * 3 + 1];
      if (y > 1.62 && y < 1.74) head++;
      else if (y > 1.25 && y < 1.37 && Math.abs(mesh.position[i * 3]) < 0.2) chest++;
    }
    // the chest is about three times the girth of the head, so an even grid would give it far more vertices
    expect(head).toBeGreaterThan(chest);
  });

  it('stands on the mat and is the height asked for', () => {
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) { const y = mesh.position[i * 3 + 1]; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    expect(lo).toBeGreaterThan(-0.02);
    expect(lo).toBeLessThan(0.02);
    expect(hi).toBeGreaterThan(1.76);
    expect(hi).toBeLessThan(1.86);
  });
});

describe('grid lenses', () => {
  it('leave points outside every lens where they are and are monotonic through one', () => {
    const { lenses } = buildBody(BODY, GI);
    expect(lenses.length).toBeGreaterThan(0);
    const out = [0, 0, 0];
    warpPoint(lenses, 0.05, 1.0, 0.02, out);
    expect(out[0]).toBeCloseTo(0.05, 9);
    expect(out[1]).toBeCloseTo(1.0, 9);
    expect(out[2]).toBeCloseTo(0.02, 9);
    let prev = -1e9;
    for (let y = 1.3; y <= 2.2; y += 0.01) {
      warpPoint(lenses, 0, y, 0, out);
      expect(out[1]).toBeGreaterThan(prev);
      prev = out[1];
    }
  });
});

describe('gi collar', () => {
  const model = buildBody(BODY, GI);
  const at = (x: number, y: number, z: number) => { const o = new Float32Array(7); const k = model.rig.s; model.fields(x * k, y * k, z * k, o); return o; };
  it('is cloth all the way round the neck', () => {
    for (const [x, y, z] of [[0, 1.546, -0.1], [0.055, 1.542, -0.074], [0.08, 1.533, -0.03], [-0.08, 1.533, -0.03]]) expect(at(x, y, z)[0]).toBeGreaterThan(0);
    expect(at(0, 1.5, 0.05)[0]).toBeLessThan(0); // the throat stays bare
  });
  it('gives the shader no cliff in the lapel distance (it showed as a dotted line across the shoulder)', () => {
    for (let x = 0.03; x < 0.2; x += 0.004) for (let z = -0.06; z < 0.03; z += 0.004) expect(Math.abs(at(x, 1.48, z)[6] - at(x, 1.48, z + 0.004)[6])).toBeLessThan(0.061);
  });
});

describe('hair', () => {
  it('every style builds, and each changes the mesh cache key', () => {
    const keys = new Set<string>();
    for (const hair of HAIR_STYLES) {
      const m = buildBody(BODY, { ...GI, hair });
      expect(m.prims.length).toBeGreaterThan(100);
      keys.add(bodyKey(BODY, { ...GI, hair }, 0.01));
    }
    expect(keys.size).toBe(HAIR_STYLES.length);
  });
  it('the hairline keeps the face, the ears and the neck clear', () => {
    expect(hairline(0, 1.79, 0.0)).toBeGreaterThan(0); // crown
    expect(hairline(0, 1.74, -0.09)).toBeGreaterThan(0); // back of the head
    expect(hairline(0, 1.69, 0.09)).toBeLessThan(0); // between the eyes
    expect(hairline(0.076, 1.672, -0.007)).toBeLessThan(0); // ear
    expect(hairline(0, 1.56, -0.05)).toBeLessThan(0); // neck
  });
});
