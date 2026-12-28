// Training environments. Everything is procedural (canvas textures + simple geometry):
// no downloaded assets, works offline, and stays subtle so the athletes read clearly.
// Each room is round (the camera looks from any side and sees the same room), the mats have thin seams only, the light
// falls off away from the middle, and nothing in the scenery competes with the two people.
import {
  BackSide, CanvasTexture, CylinderGeometry, Fog, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RepeatWrapping, SRGBColorSpace, Color, type Scene,
} from 'three';

/** Stored in profiles and backups: the ids stay, whatever the room is called. */
export type EnvironmentId = 'forge' | 'washitsu' | 'arena' | 'grid' | 'academy' | 'contrast';

export interface EnvSpec {
  id: EnvironmentId;
  name: string;
  blurb: string;
  background: string;
  /** the mat under the athletes (for swatches) */
  floor: string;
  /** the colour of the line round the fighting area, where the room has one (for swatches) */
  mark?: string;
  fog: [string, number, number] | null;
  /** key light colour / intensity, fill (hemisphere sky, ground, intensity), rim colour / intensity */
  key: [string, number];
  hemi: [string, string, number];
  rim: [string, number];
  exposure: number;
  /** athlete rim-fresnel strength */
  fresnel: number;
  /** cool fill light from the camera's side: [colour, intensity] */
  fill: [string, number];
  /** warm light wrap on skin past the terminator (0..1) */
  wrap: number;
  /** darkness of the soft contact shadows on the mat (0..1) */
  contact: number;
}

export const ENVIRONMENTS: EnvSpec[] = [
  { id: 'forge', name: 'Dark Academy', blurb: 'Low light, black mats, red boundary', background: '#08090b', floor: '#24262c', mark: '#7d1d25', fog: ['#08090b', 9, 24], key: ['#fff1e2', 2.7], hemi: ['#98a0b0', '#17181c', 0.75], rim: ['#e8ecf5', 2.8], exposure: 1.02, fresnel: 0.28, fill: ['#aab6c8', 0.55], wrap: 0.55, contact: 0.95 },
  { id: 'arena', name: 'Competition Mat', blurb: 'Blue fighting area under arena lights', background: '#05070c', floor: '#2a4166', mark: '#6b1d28', fog: ['#05070c', 12, 30], key: ['#ffffff', 2.5], hemi: ['#8fa0c8', '#0c0e16', 0.7], rim: ['#cfe0ff', 2.2], exposure: 1.0, fresnel: 0.2, fill: ['#b7c4de', 0.5], wrap: 0.5, contact: 0.95 },
  { id: 'grid', name: 'Charcoal Mat', blurb: 'Nothing but the mat and the athletes', background: '#121316', floor: '#34363b', fog: ['#121316', 6, 16], key: ['#ffffff', 2.5], hemi: ['#a7aebb', '#1b1c20', 0.85], rim: ['#ffffff', 1.8], exposure: 1.0, fresnel: 0.18, fill: ['#b8c2d2', 0.5], wrap: 0.5, contact: 0.9 },
  { id: 'washitsu', name: 'Traditional Dojo', blurb: 'Tatami, paper screens, warm light', background: '#17120d', floor: '#726b5c', fog: ['#17120d', 9, 26], key: ['#fff0dc', 2.3], hemi: ['#c4b9a4', '#241e19', 0.72], rim: ['#ffdcaa', 1.5], exposure: 1.0, fresnel: 0.14, fill: ['#c3cad8', 0.45], wrap: 0.5, contact: 0.9 },
  { id: 'contrast', name: 'Instructional Studio', blurb: 'Neutral, high contrast, easiest to read', background: '#d9dce0', floor: '#cfd2d7', fog: ['#d9dce0', 8, 20], key: ['#ffffff', 1.9], hemi: ['#ffffff', '#b9bdc4', 1.2], rim: ['#ffffff', 0.5], exposure: 0.94, fresnel: 0.04, fill: ['#e6ebf2', 0.3], wrap: 0.3, contact: 0.65 },
  { id: 'academy', name: 'Day Academy', blurb: 'Bright mats and white walls', background: '#c4c8ce', floor: '#8b96a8', fog: ['#c4c8ce', 10, 28], key: ['#fffaf0', 2.0], hemi: ['#ffffff', '#767c86', 1.05], rim: ['#ffffff', 0.7], exposure: 0.95, fresnel: 0.06, fill: ['#dfe6f0', 0.3], wrap: 0.35, contact: 0.7 },
];

/** A small seeded generator, so a room looks the same every time it is built. */
function noise(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat: [number, number] = [1, 1]) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(c: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, rand: () => number) {
  for (let i = 0; i < n; i++) {
    const v = rand();
    c.fillStyle = v < 0.5 ? `rgba(255,255,255,${alpha * v * 2})` : `rgba(0,0,0,${alpha * (v - 0.5) * 3})`;
    c.fillRect(rand() * w, rand() * h, 1.6, 1.6);
  }
}

type Weave = 'vinyl' | 'tatami' | 'plank';
interface Mat { seam: number; weave: Weave; grain: number }
/** metres covered by one tile of each floor */
const TILE: Record<Weave, number> = { vinyl: 2, tatami: 4, plank: 2 };

/**
 * A 4 m x 4 m tile of 1 m x 2 m tatami laid in pairs, each pair turned against its neighbours, the way a dojo floor is
 * laid. The straw runs the long way of each mat, so the two directions catch the light differently: that, not a ruled
 * line, is what tells the mats apart.
 */
function tatamiTile(m: Mat) {
  const rand = noise(11);
  return (c: CanvasRenderingContext2D, s: number) => {
    const half = s / 2;
    for (let i = 0; i < 4; i++) {
      const bx = (i % 2) * half, by = (i >> 1) * half, along = i === 0 || i === 3;
      for (let k = 0; k < 2; k++) {
        const x = along ? bx + (k * half) / 2 : bx, y = along ? by : by + (k * half) / 2;
        const w = along ? half / 2 : half, h = along ? half : half / 2;
        c.fillStyle = along ? '#ececec' : '#dedede';
        c.fillRect(x, y, w, h);
        for (let j = 0; j < (along ? w : h); j += 3) {
          c.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.07})`;
          if (along) c.fillRect(x + j, y, 1.2, h); else c.fillRect(x, y + j, w, 1.2);
        }
        // the cloth edge down both long sides
        c.fillStyle = `rgba(0,0,0,${m.seam})`;
        if (along) { c.fillRect(x, y, 3, h); c.fillRect(x + w - 3, y, 3, h); } else { c.fillRect(x, y, w, 3); c.fillRect(x, y + h - 3, w, 3); }
        c.fillStyle = `rgba(0,0,0,${m.seam * 0.5})`;
        if (along) c.fillRect(x, y, w, 1.5); else c.fillRect(x, y, 1.5, h);
      }
    }
    speckle(c, s, s, 12000, m.grain, rand);
  };
}

/** Dark boards running one way, their ends staggered. */
function plankTile(m: Mat) {
  const rand = noise(5);
  return (c: CanvasRenderingContext2D, s: number) => {
    const n = 10, w = s / n;
    for (let i = 0; i < n; i++) {
      const tone = 205 + Math.round(rand() * 45), end = rand() * s;
      c.fillStyle = `rgb(${tone},${tone},${tone})`;
      c.fillRect(i * w, 0, w, s);
      for (let k = 0; k < 7; k++) { c.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.06})`; c.fillRect(i * w + rand() * w, 0, 1, s); }
      c.fillStyle = `rgba(0,0,0,${m.seam})`;
      c.fillRect(i * w, 0, 1.5, s);
      c.fillRect(i * w, end, w, 1.5);
    }
    speckle(c, s, s, 5000, m.grain, rand);
  };
}

/**
 * A grey 2 m x 2 m tile of two 1 m x 2 m mats, tinted by the material colour. A seam is a thin shadow with a fainter
 * lit edge beside it, which reads as two mats pushed together and not as a drawn line.
 */
function matTile(m: Mat) {
  const rand = noise(7);
  return (c: CanvasRenderingContext2D, s: number) => {
    c.fillStyle = '#e6e6e6';
    c.fillRect(0, 0, s, s);
    speckle(c, s, s, 9000, m.grain, rand);
    const seam = (x: number, y: number, w: number, h: number) => {
      c.fillStyle = `rgba(0,0,0,${m.seam})`;
      c.fillRect(x, y, w, h);
      c.fillStyle = `rgba(255,255,255,${m.seam * 0.6})`;
      if (w < h) c.fillRect(x + w, y, 1.5, h); else c.fillRect(x, y + h, w, 1.5);
    };
    seam(0, 0, 2.5, s);
    seam(s / 2, 0, 2.5, s);
    seam(0, 0, s, 2.5);
  };
}

export function buildEnvironment(id: EnvironmentId): Group {
  const g = new Group();
  const vinyl: Mat = { seam: 0.34, weave: 'vinyl', grain: 0.05 };

  /** A piece of floor, `w` x `d` metres around (x, z). Seams line up between pieces. */
  const floor = (color: string, w: number, d: number, m: Mat = vinyl, x = 0, z = 0, y = 0, rough = 0.86) => {
    const t = TILE[m.weave], px = m.weave === 'tatami' ? 1024 : 512;
    const tex = canvasTex(px, px, (m.weave === 'tatami' ? tatamiTile : m.weave === 'plank' ? plankTile : matTile)(m), [w / t, d / t]);
    tex.offset.set((x - w / 2) / t, -(z + d / 2) / t);
    const mesh = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ map: tex, color, roughness: rough, metalness: 0 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  /** A flat painted line or band on the floor around the middle: a square of half-width `half`, `width` metres wide. */
  const square = (color: string, half: number, width: number, y = 0.0015) => {
    const mat = new MeshStandardMaterial({ color, roughness: 0.85 });
    for (const [w, d, x, z] of [[2 * half + width, width, 0, -half], [2 * half + width, width, 0, half], [width, 2 * half - width, -half, 0], [width, 2 * half - width, half, 0]]) {
      const mesh = new Mesh(new PlaneGeometry(w, d), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      g.add(mesh);
    }
  };
  /** the pool of light: the mat darkens away from the middle */
  const pool = (color: string, strength: number, radius = 9) => {
    const tex = canvasTex(256, 256, (c, s) => {
      const grad = c.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s / 2);
      const rgb = new Color(color).getStyle().replace('rgb(', '').replace(')', '');
      grad.addColorStop(0, `rgba(${rgb},0)`);
      grad.addColorStop(0.45, `rgba(${rgb},${strength * 0.45})`);
      grad.addColorStop(1, `rgba(${rgb},${strength})`);
      c.fillStyle = grad;
      c.fillRect(0, 0, s, s);
    });
    const mesh = new Mesh(new PlaneGeometry(radius * 2, radius * 2), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.0025;
    mesh.renderOrder = -1;
    g.add(mesh);
  };
  /** the walls: one picture wrapped around, `tile` metres wide and `h` tall, repeated all the way round */
  const walls = (h: number, tile: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, radius = 11.5) => {
    const around = Math.max(1, Math.round((2 * Math.PI * radius) / tile));
    const tex = canvasTex(512, 512, draw, [around, 1]);
    const mesh = new Mesh(new CylinderGeometry(radius, radius, h, 72, 1, true), new MeshBasicMaterial({ map: tex, side: BackSide }));
    mesh.position.y = h / 2;
    g.add(mesh);
  };
  /** fill a horizontal band of a wall picture, heights in metres from the floor */
  const band = (c: CanvasRenderingContext2D, w: number, H: number, wallH: number, from: number, to: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(0, H - (to / wallH) * H, w, ((to - from) / wallH) * H);
  };
  const vertical = (c: CanvasRenderingContext2D, x: number, H: number, wallH: number, from: number, to: number, width: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, H - (to / wallH) * H, width, ((to - from) / wallH) * H);
  };
  /** the wall fades into the dark above, so it has no hard top edge */
  const fade = (c: CanvasRenderingContext2D, w: number, H: number, color: string) => {
    const grad = c.createLinearGradient(0, 0, 0, H * 0.55);
    const rgb = new Color(color).getStyle().replace('rgb(', '').replace(')', '');
    grad.addColorStop(0, `rgba(${rgb},1)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, H * 0.55);
  };

  if (id === 'forge') {
    floor('#2b2d34', 28, 28);
    square('#7d1d25', 3.1, 0.07);
    pool('#08090b', 0.82);
    walls(5, 3, (c, w, h) => {
      band(c, w, h, 5, 0, 5, '#14151a');
      band(c, w, h, 5, 0, 1.5, '#1d1f25'); // wall pads
      for (let i = 0; i < 4; i++) vertical(c, (i * w) / 4, h, 5, 0, 1.5, 3, '#0c0d10');
      band(c, w, h, 5, 1.5, 1.55, '#2c2f37');
      vertical(c, w * 0.5 - 14, h, 5, 1.9, 4.2, 28, '#1b1d23'); // one quiet pilaster per bay
      fade(c, w, h, '#08090b');
    });
  } else if (id === 'arena') {
    floor('#1f222a', 28, 28);
    floor('#4a6aa8', 6.4, 6.4, vinyl, 0, 0, 0.001);
    square('#d8dbe2', 3.2, 0.06, 0.002);
    square('#6b1d28', 4.1, 0.5);
    pool('#05070c', 0.8);
    walls(6, 8, (c, w, h) => {
      band(c, w, h, 6, 0, 6, '#090c14');
      band(c, w, h, 6, 0, 0.9, '#141a28'); // barrier boards
      band(c, w, h, 6, 0.9, 0.94, '#38415a');
      for (let i = 0; i < 4; i++) vertical(c, (i * w) / 4, h, 6, 0, 0.9, 3, '#080a10');
      // far lamps: small soft points high up
      for (let i = 0; i < 6; i++) {
        const x = ((i + 0.5) * w) / 6, y = h - (3.6 / 6) * h;
        const grad = c.createRadialGradient(x, y, 0, x, y, 13);
        grad.addColorStop(0, 'rgba(214,228,255,0.85)');
        grad.addColorStop(1, 'rgba(214,228,255,0)');
        c.fillStyle = grad;
        c.fillRect(x - 13, y - 13, 26, 26);
      }
    });
  } else if (id === 'washitsu') {
    // an 8 m square of pale tatami set into a dark board floor
    floor('#3d2b1e', 28, 28, { seam: 0.5, weave: 'plank', grain: 0.05 }, 0, 0, 0, 0.6);
    floor('#80796a', 8, 8, { seam: 0.42, weave: 'tatami', grain: 0.06 }, 0, 0, 0.001, 0.95);
    square('#251a12', 4.06, 0.12, 0.002);
    pool('#17120d', 0.8);
    walls(4.2, 1.8, (c, w, h) => {
      band(c, w, h, 4.2, 0, 4.2, '#20170f');
      band(c, w, h, 4.2, 0, 0.55, '#2e2014'); // wooden skirting
      band(c, w, h, 4.2, 0.55, 2.35, '#8d7d60'); // paper
      for (let i = 0; i <= 3; i++) vertical(c, Math.min(w - 7, (i * w) / 3), h, 4.2, 0.55, 2.35, 7, '#3a2a1a');
      for (const y of [0.55, 1.15, 1.75, 2.33]) band(c, w, h, 4.2, y, y + 0.045, '#3a2a1a');
      vertical(c, 0, h, 4.2, 0, 2.6, 16, '#2a1d11'); // post
      band(c, w, h, 4.2, 2.35, 2.62, '#35251a'); // lintel
      fade(c, w, h, '#17120d');
    }, 10.5);
  } else if (id === 'grid') {
    floor('#3b3e45', 28, 28, { seam: 0.3, weave: 'vinyl', grain: 0.06 });
    pool('#121316', 0.92, 7);
  } else if (id === 'academy') {
    floor('#9aa0ab', 28, 28, { seam: 0.22, weave: 'vinyl', grain: 0.045 });
    floor('#7488ab', 6.4, 6.4, { seam: 0.22, weave: 'vinyl', grain: 0.045 }, 0, 0, 0.001);
    pool('#b4b9c1', 0.55);
    walls(5, 4, (c, w, h) => {
      band(c, w, h, 5, 0, 5, '#dfe1e5');
      band(c, w, h, 5, 0, 1.45, '#3d434e'); // wall pads
      for (let i = 0; i < 4; i++) vertical(c, (i * w) / 4, h, 5, 0, 1.45, 3, '#2a2e37');
      vertical(c, w * 0.3, h, 5, 2.1, 3.6, w * 0.4, '#eef4fb'); // a window
      vertical(c, w * 0.5 - 2, h, 5, 2.1, 3.6, 4, '#c3c8d0');
      fade(c, w, h, '#c4c8ce');
    });
  } else {
    // a seamless sweep: nothing but a floor that turns into the background
    floor('#e2e4e8', 28, 28, { seam: 0.09, weave: 'vinyl', grain: 0.025 }, 0, 0, 0, 1);
    pool('#d9dce0', 0.9, 8);
  }
  return g;
}

export function applyEnvAtmosphere(scene: Scene, spec: EnvSpec) {
  scene.background = new Color(spec.background);
  scene.fog = spec.fog ? new Fog(spec.fog[0], spec.fog[1], spec.fog[2]) : null;
}
