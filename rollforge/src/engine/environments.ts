// Training environments. Everything is procedural (canvas textures + simple geometry):
// no downloaded assets, works offline, and stays subtle so the athletes read clearly.
import {
  BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, Fog, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RepeatWrapping, SRGBColorSpace, type Scene,
} from 'three';

export type EnvironmentId = 'forge' | 'washitsu' | 'arena' | 'grid' | 'academy' | 'contrast';

export interface EnvSpec {
  id: EnvironmentId;
  name: string;
  blurb: string;
  background: string;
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
  { id: 'forge', name: 'Forge Dojo', blurb: 'Dark cinematic dojo', background: '#07080a', fog: ['#07080a', 7, 20], key: ['#fff1e2', 2.7], hemi: ['#8f97a6', '#141518', 0.62], rim: ['#e8ecf5', 3.0], exposure: 1.0, fresnel: 0.3, fill: ['#aab6c8', 0.5], wrap: 0.55, contact: 0.95 },
  { id: 'washitsu', name: 'Washitsu', blurb: 'Traditional Japanese dojo', background: '#1a140e', fog: ['#1a140e', 9, 24], key: ['#ffe2bd', 2.1], hemi: ['#c9b38f', '#2a2018', 0.75], rim: ['#ffd9a0', 1.3], exposure: 1.0, fresnel: 0.14, fill: ['#b9c3d6', 0.45], wrap: 0.5, contact: 0.85 },
  { id: 'arena', name: 'Arena', blurb: 'Competition arena', background: '#04060b', fog: ['#04060b', 12, 30], key: ['#ffffff', 2.4], hemi: ['#7f95c8', '#0a0c14', 0.6], rim: ['#6fb4ff', 2.2], exposure: 1.0, fresnel: 0.2, fill: ['#8fa8d8', 0.5], wrap: 0.5, contact: 0.95 },
  { id: 'grid', name: 'Technical Mat', blurb: 'Minimal measured grid', background: '#101216', fog: ['#101216', 9, 22], key: ['#ffffff', 2.4], hemi: ['#9aa3b2', '#15171b', 0.8], rim: ['#ffffff', 1.4], exposure: 1.0, fresnel: 0.16, fill: ['#a9b6c9', 0.45], wrap: 0.5, contact: 0.85 },
  { id: 'academy', name: 'Academy', blurb: 'Bright daytime academy', background: '#cfd3d8', fog: ['#cfd3d8', 10, 28], key: ['#fffaf0', 2.0], hemi: ['#ffffff', '#8a8f98', 1.1], rim: ['#ffffff', 0.6], exposure: 0.95, fresnel: 0.06, fill: ['#dfe6f0', 0.3], wrap: 0.35, contact: 0.6 },
  { id: 'contrast', name: 'Studio White', blurb: 'High-contrast instructional', background: '#eef0f2', fog: null, key: ['#ffffff', 1.9], hemi: ['#ffffff', '#c9ccd1', 1.3], rim: ['#ffffff', 0.4], exposure: 0.92, fresnel: 0.04, fill: ['#e6ebf2', 0.25], wrap: 0.3, contact: 0.5 },
];

function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat: [number, number]) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  draw(c, size);
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function speckle(c: CanvasRenderingContext2D, s: number, n: number, alpha: number, light = true) {
  for (let i = 0; i < n; i++) {
    const v = Math.random();
    c.fillStyle = light ? `rgba(255,255,255,${alpha * v})` : `rgba(0,0,0,${alpha * v})`;
    c.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
  }
}

/** Mat tiles: one texture tile = 2 m x 2 m containing two 1 m x 2 m mats. */
function matTexture(base: string, seam: string, repeat: number, noise = 0.05) {
  return canvasTex(512, (c, s) => {
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    speckle(c, s, 5000, noise, true);
    speckle(c, s, 5000, noise, false);
    c.strokeStyle = seam;
    c.lineWidth = 3;
    c.strokeRect(0, 0, s, s);
    c.beginPath();
    c.moveTo(s / 2, 0);
    c.lineTo(s / 2, s);
    c.stroke();
  }, [repeat, repeat]);
}

export function buildEnvironment(id: EnvironmentId): Group {
  const g = new Group();
  const floorSize = 28;
  const addFloor = (mat: MeshStandardMaterial) => {
    const m = new Mesh(new PlaneGeometry(floorSize, floorSize), mat);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const wall = (w: number, h: number, color: string, z: number, rough = 0.9) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ color, roughness: rough }));
    m.position.set(0, h / 2, z);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  if (id === 'forge') {
    addFloor(new MeshStandardMaterial({ map: matTexture('#1b1c20', '#0b0c0e', floorSize / 2, 0.035), roughness: 0.82, metalness: 0.0 }));
    wall(30, 7, '#0c0d10', -7.5);
    // titanium slats and a single ember line
    for (let i = -6; i <= 6; i++) {
      const s = new Mesh(new BoxGeometry(0.12, 5.2, 0.08), new MeshStandardMaterial({ color: '#23252b', roughness: 0.45, metalness: 0.7 }));
      s.position.set(i * 1.15, 2.6, -7.4);
      g.add(s);
    }
    const ember = new Mesh(new BoxGeometry(14, 0.035, 0.02), new MeshBasicMaterial({ color: '#ff2a2f' }));
    ember.position.set(0, 1.25, -7.34);
    g.add(ember);
  } else if (id === 'washitsu') {
    const tex = canvasTex(512, (c, s) => {
      c.fillStyle = '#7d855e';
      c.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 3) {
        c.fillStyle = `rgba(40,50,20,${0.05 + Math.random() * 0.07})`;
        c.fillRect(0, y, s, 1);
      }
      c.fillStyle = '#1d1a14';
      c.fillRect(0, 0, s, 10);
      c.fillRect(0, s - 10, s, 10);
      c.fillRect(0, 0, 5, s);
      c.fillRect(s - 5, 0, 5, s);
    }, [floorSize / 1.8, floorSize / 0.9]);
    addFloor(new MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    wall(30, 6, '#d9cdb4', -7.5, 1);
    // shoji screens: timber grid over paper
    const timber = new MeshStandardMaterial({ color: '#3a2716', roughness: 0.7 });
    for (let i = -8; i <= 8; i++) {
      const v = new Mesh(new BoxGeometry(0.06, 3.2, 0.06), timber);
      v.position.set(i * 0.9, 1.6, -7.44);
      g.add(v);
    }
    for (let j = 0; j <= 4; j++) {
      const h = new Mesh(new BoxGeometry(14.5, 0.06, 0.06), timber);
      h.position.set(0, j * 0.8, -7.44);
      g.add(h);
    }
    const beam = new Mesh(new BoxGeometry(30, 0.28, 0.2), timber);
    beam.position.set(0, 3.4, -7.4);
    g.add(beam);
  } else if (id === 'arena') {
    const tex = canvasTex(512, (c, s) => {
      c.fillStyle = '#0b0d12';
      c.fillRect(0, 0, s, s);
      const u = s / 28;
      c.fillStyle = '#a98b2b';
      c.fillRect(s / 2 - 5 * u, s / 2 - 5 * u, 10 * u, 10 * u);
      c.fillStyle = '#1b3f82';
      c.fillRect(s / 2 - 4 * u, s / 2 - 4 * u, 8 * u, 8 * u);
      speckle(c, s, 6000, 0.04);
    }, [1, 1]);
    addFloor(new MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    // distant light rig
    for (let i = -3; i <= 3; i++) {
      const l = new Mesh(new CircleGeometry(0.16, 16), new MeshBasicMaterial({ color: '#dfeaff' }));
      l.position.set(i * 2.2, 5.4 + Math.abs(i) * -0.12, -10);
      g.add(l);
    }
    const stand = new Mesh(new BoxGeometry(34, 2.2, 0.4), new MeshStandardMaterial({ color: '#0a0c12', roughness: 1 }));
    stand.position.set(0, 1.1, -11);
    g.add(stand);
  } else if (id === 'grid') {
    const tex = canvasTex(512, (c, s) => {
      c.fillStyle = '#1b1e24';
      c.fillRect(0, 0, s, s);
      c.strokeStyle = 'rgba(255,255,255,0.07)';
      c.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        c.beginPath(); c.moveTo((i * s) / 4, 0); c.lineTo((i * s) / 4, s); c.stroke();
        c.beginPath(); c.moveTo(0, (i * s) / 4); c.lineTo(s, (i * s) / 4); c.stroke();
      }
      c.strokeStyle = 'rgba(255,255,255,0.22)';
      c.lineWidth = 2;
      c.strokeRect(0, 0, s, s);
    }, [floorSize, floorSize]);
    addFloor(new MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    const ring = new Mesh(new CylinderGeometry(3, 3, 0.004, 96, 1, true), new MeshBasicMaterial({ color: '#e11d2e' }));
    ring.position.y = 0.003;
    ring.scale.y = 3;
    g.add(ring);
  } else if (id === 'academy') {
    addFloor(new MeshStandardMaterial({ map: matTexture('#9da3ab', '#7d838c', floorSize / 2, 0.04), roughness: 0.9 }));
    wall(30, 6, '#e9eaec', -7.5, 1);
    const pad = new Mesh(new BoxGeometry(30, 1.5, 0.12), new MeshStandardMaterial({ color: '#2a2d33', roughness: 0.9 }));
    pad.position.set(0, 0.75, -7.42);
    g.add(pad);
  } else {
    addFloor(new MeshStandardMaterial({ color: new Color('#e4e6e9'), roughness: 1 }));
  }
  return g;
}

export function applyEnvAtmosphere(scene: Scene, spec: EnvSpec) {
  scene.background = new Color(spec.background);
  scene.fog = spec.fog ? new Fog(spec.fog[0], spec.fog[1], spec.fog[2]) : null;
}
