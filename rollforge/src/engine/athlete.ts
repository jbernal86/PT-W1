// Athlete = generated skinned body mesh + material + solved skeleton.
import {
  Bone, BufferAttribute, BufferGeometry, Color, Group, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh, Vector3,
} from 'three';
import { BONES, BONE_INDEX, buildRig, type BodyParams, type Rig } from './skeleton';
import { bodyKey, buildBody, type OutfitParams } from './bodySdf';
import { generateBodyMesh, type BodyMesh } from './mesher';
import { newSolved, type SolvedAthlete } from './pose';

export type BeltRank = 'white' | 'blue' | 'purple' | 'brown' | 'black' | 'grey' | 'yellow' | 'orange' | 'green';

export const BELT_COLORS: Record<BeltRank, string> = {
  white: '#ece9e2', blue: '#1f4fd0', purple: '#6b2fb3', brown: '#6b4226', black: '#16161a',
  grey: '#8a8d93', yellow: '#e8c21a', orange: '#e9731c', green: '#1f8a3c',
};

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
}

export const SKIN_TONES = ['#f1d3bd', '#e0b494', '#c68e63', '#a06a43', '#70452a', '#4a2c1b'];

export const LOOK_A: AthleteLook = {
  body: { sex: 'm', height: 1.8, build: 0 },
  outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'none' },
  skin: '#3a3d45', top: '#1d1f24', bottom: '#1d1f24', trim: '#e11d2e', hair: '#0c0c0e', belt: 'blue', stripes: 2,
};
export const LOOK_B: AthleteLook = {
  body: { sex: 'm', height: 1.8, build: 0 },
  outfit: { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'none' },
  skin: '#8b8f98', top: '#e9e6df', bottom: '#e9e6df', trim: '#3a3d45', hair: '#2a2b30', belt: 'purple', stripes: 1,
};

// ---- body mesh generation (worker + cache) -------------------------------------------------
const cache = new Map<string, Promise<BodyMesh>>();
let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (m: BodyMesh) => void>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./bodyWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; mesh: BodyMesh }>) => {
      pending.get(e.data.id)?.(e.data.mesh);
      pending.delete(e.data.id);
    };
    return worker;
  } catch {
    return null;
  }
}

export function requestBodyMesh(params: BodyParams, outfit: OutfitParams, voxel: number): Promise<BodyMesh> {
  const key = bodyKey(params, outfit, voxel);
  let p = cache.get(key);
  if (!p) {
    const w = getWorker();
    p = w
      ? new Promise<BodyMesh>((res) => {
          const id = ++seq;
          pending.set(id, res);
          w.postMessage({ id, params, outfit, voxel });
        })
      : Promise.resolve().then(() => generateBodyMesh(buildBody(params, outfit), voxel));
    cache.set(key, p);
    if (cache.size > 10) cache.delete(cache.keys().next().value!);
  }
  return p;
}

// ---- material ----------------------------------------------------------------------------------
export interface AthleteUniforms {
  uSkin: { value: Color }; uTop: { value: Color }; uBottom: { value: Color }; uTrim: { value: Color };
  uRank: { value: Color }; uHair: { value: Color }; uBar: { value: Color }; uStripe: { value: Color };
  uStripes: { value: number }; uRim: { value: Color }; uRimPower: { value: number };
  uHi: { value: Float32Array }; uHiColor: { value: Color }; uGi: { value: number };
}

function makeMaterial(): { material: MeshStandardMaterial; uniforms: AthleteUniforms } {
  const uniforms: AthleteUniforms = {
    uSkin: { value: new Color() }, uTop: { value: new Color() }, uBottom: { value: new Color() }, uTrim: { value: new Color() },
    uRank: { value: new Color() }, uHair: { value: new Color() }, uBar: { value: new Color('#101012') }, uStripe: { value: new Color('#f4f4f4') },
    uStripes: { value: 0 }, uRim: { value: new Color('#ffffff') }, uRimPower: { value: 0.18 },
    uHi: { value: new Float32Array(BONES.length) }, uHiColor: { value: new Color('#ff2a3c') }, uGi: { value: 1 },
  };
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aG; attribute vec2 aX;
uniform float uHi[${BONES.length}];
varying vec4 vG; varying vec2 vX; varying vec3 vRest; varying float vHi;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vG = aG; vX = aX; vRest = position;
#ifdef USE_SKINNING
vHi = skinWeight.x * uHi[int(skinIndex.x)] + skinWeight.y * uHi[int(skinIndex.y)] + skinWeight.z * uHi[int(skinIndex.z)] + skinWeight.w * uHi[int(skinIndex.w)];
#else
vHi = 0.0;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkin, uTop, uBottom, uTrim, uRank, uHair, uBar, uStripe, uRim, uHiColor;
uniform float uStripes, uRimPower, uGi;
varying vec4 vG; varying vec2 vX; varying vec3 vRest; varying float vHi;
float rfCloth;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float aa = 0.0012;
  vec3 col = uSkin;
  col = mix(col, uHair, smoothstep(-aa, aa, vX.x));
  float inBottom = smoothstep(-aa, aa, vG.y);
  float inTop = smoothstep(-aa, aa, vG.x);
  col = mix(col, uBottom, inBottom);
  col = mix(col, uTop, inTop);
  rfCloth = max(inBottom, inTop);
  col = mix(col, uTrim, smoothstep(-aa, aa, vG.w) * rfCloth);
  float inRank = smoothstep(-aa, aa, vG.z);
  vec3 rank = uRank;
  if (vX.y >= 0.0) {
    rank = uBar;
    float u = vX.y;
    for (int i = 0; i < 4; i++) {
      if (float(i) < uStripes) {
        float c = 0.2 + float(i) * 0.2;
        rank = mix(rank, uStripe, smoothstep(0.065, 0.045, abs(u - c)));
      }
    }
  }
  col = mix(col, rank, inRank);
  rfCloth = max(rfCloth, inRank);
  // woven fabric micro-pattern (gi pearl weave / jersey knit)
  float f = mix(1400.0, 620.0, uGi);
  float weave = sin(vRest.x * f) * sin(vRest.y * f) * sin(vRest.z * f);
  col *= 1.0 + rfCloth * weave * mix(0.03, 0.075, uGi);
  diffuseColor.rgb = col;
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(0.62, mix(0.7, 0.92, uGi), rfCloth);`)
      .replace('#include <opaque_fragment>', `{
  float fres = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);
  outgoingLight += uRim * fres * uRimPower;
  outgoingLight = mix(outgoingLight, uHiColor * (0.5 + 1.1 * fres), clamp(vHi, 0.0, 1.0) * (0.3 + 0.5 * fres));
}
#include <opaque_fragment>`);
  };
  return { material, uniforms };
}

// ---- Athlete --------------------------------------------------------------------------------------
const LIMB_GROUPS: Record<string, string[]> = {
  armL: ['upperArmL', 'forearmL', 'handL', 'fingerAL', 'fingerBL', 'fingerCL', 'thumbAL', 'thumbBL'],
  armR: ['upperArmR', 'forearmR', 'handR', 'fingerAR', 'fingerBR', 'fingerCR', 'thumbAR', 'thumbBR'],
  handL: ['handL', 'fingerAL', 'fingerBL', 'fingerCL', 'thumbAL', 'thumbBL'],
  handR: ['handR', 'fingerAR', 'fingerBR', 'fingerCR', 'thumbAR', 'thumbBR'],
  legL: ['thighL', 'shinL', 'footL', 'toeL'],
  legR: ['thighR', 'shinR', 'footR', 'toeR'],
  footL: ['footL', 'toeL'], footR: ['footR', 'toeR'],
  hips: ['pelvis'], torso: ['spine1', 'spine2'], head: ['head', 'neck'],
};
export const HIGHLIGHT_PARTS = [...Object.keys(LIMB_GROUPS), ...BONES];

export class Athlete {
  readonly group = new Group();
  readonly solved: SolvedAthlete;
  rig: Rig;
  look: AthleteLook;
  mesh: SkinnedMesh | null = null;
  private bones: Bone[] = [];
  private skeleton: Skeleton;
  private material: MeshStandardMaterial;
  readonly uniforms: AthleteUniforms;
  private token = 0;
  private opacity = 1;
  private hiTarget = new Float32Array(BONES.length);
  ready: Promise<void> = Promise.resolve();

  constructor(look: AthleteLook, private voxel = 0.0075) {
    this.look = look;
    this.rig = buildRig(look.body);
    this.solved = newSolved(this.rig);
    const m = makeMaterial();
    this.material = m.material;
    this.uniforms = m.uniforms;
    for (const b of BONES) {
      const bone = new Bone();
      bone.name = b;
      this.bones.push(bone);
      this.group.add(bone);
    }
    this.skeleton = new Skeleton(this.bones, BONES.map((b) => new Matrix4().makeTranslation(-this.rig.rest[b][0], -this.rig.rest[b][1], -this.rig.rest[b][2])));
    this.applyLookColors();
    this.ready = this.rebuild();
  }

  setVoxel(v: number) {
    if (v === this.voxel) return;
    this.voxel = v;
    this.ready = this.rebuild();
  }

  setLook(look: AthleteLook): Promise<void> {
    const prev = this.look;
    this.look = look;
    this.applyLookColors();
    const geoChanged = bodyKey(prev.body, prev.outfit, 1) !== bodyKey(look.body, look.outfit, 1);
    if (geoChanged) {
      this.rig = buildRig(look.body);
      this.solved.rig = this.rig;
      this.skeleton.boneInverses = BONES.map((b) => new Matrix4().makeTranslation(-this.rig.rest[b][0], -this.rig.rest[b][1], -this.rig.rest[b][2]));
      this.ready = this.rebuild();
    }
    return this.ready;
  }

  private applyLookColors() {
    const u = this.uniforms, l = this.look;
    u.uSkin.value.set(l.skin);
    u.uTop.value.set(l.top);
    u.uBottom.value.set(l.bottom);
    u.uTrim.value.set(l.trim);
    u.uHair.value.set(l.hair);
    u.uRank.value.set(BELT_COLORS[l.belt]);
    u.uBar.value.set(l.belt === 'black' ? '#c8102e' : '#101012');
    u.uStripes.value = l.stripes;
    u.uGi.value = l.outfit.attire === 'gi' ? 1 : 0;
  }

  private async rebuild() {
    const token = ++this.token;
    const data = await requestBodyMesh(this.look.body, this.look.outfit, this.voxel);
    if (token !== this.token) return;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(data.position, 3));
    g.setAttribute('normal', new BufferAttribute(data.normal, 3));
    g.setAttribute('skinIndex', new BufferAttribute(data.skinIndex, 4));
    g.setAttribute('skinWeight', new BufferAttribute(data.skinWeight, 4));
    g.setAttribute('aG', new BufferAttribute(data.garment, 4));
    g.setAttribute('aX', new BufferAttribute(data.extra, 2));
    g.setIndex(new BufferAttribute(data.index, 1));
    const mesh = new SkinnedMesh(g, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(this.skeleton, new Matrix4());
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.mesh = mesh;
    this.group.add(mesh);
    this.sync();
  }

  /** Push the solved transforms into the three.js bones. */
  sync() {
    const s = this.solved;
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(s.pos[i]);
      this.bones[i].quaternion.copy(s.quat[i]);
    }
    this.group.updateMatrixWorld(true);
  }

  setHighlight(parts: string[] | undefined) {
    this.hiTarget.fill(0);
    for (const p of parts ?? []) for (const b of LIMB_GROUPS[p] ?? [p]) if (BONE_INDEX[b] !== undefined) this.hiTarget[BONE_INDEX[b]] = 1;
  }

  /** Ease highlight + opacity toward their targets. Returns true while still animating. */
  tick(dt: number): boolean {
    let moving = false;
    const hi = this.uniforms.uHi.value;
    const k = Math.min(1, dt * 9);
    for (let i = 0; i < hi.length; i++) {
      const d = this.hiTarget[i] - hi[i];
      if (Math.abs(d) > 0.004) { hi[i] += d * k; moving = true; } else hi[i] = this.hiTarget[i];
    }
    const mo = this.material.opacity;
    if (Math.abs(mo - this.opacity) > 0.004) {
      this.material.opacity = mo + (this.opacity - mo) * k;
      moving = true;
    } else this.material.opacity = this.opacity;
    const transparent = this.material.opacity < 0.995;
    if (transparent !== this.material.transparent) {
      this.material.transparent = transparent;
      this.material.depthWrite = !transparent;
      this.material.needsUpdate = true;
      if (this.mesh) this.mesh.castShadow = !transparent;
    }
    return moving;
  }

  setFaded(f: boolean) {
    this.opacity = f ? 0.14 : 1;
  }

  bonePos(bone: string, out = new Vector3()): Vector3 {
    return out.copy(this.solved.pos[BONE_INDEX[bone]]);
  }

  dispose() {
    this.token++;
    this.mesh?.geometry.dispose();
    this.material.dispose();
  }
}
