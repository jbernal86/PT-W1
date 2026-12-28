// Athlete = generated skinned body mesh + material + solved skeleton.
import {
  BackSide, Bone, BufferAttribute, BufferGeometry, Color, Group, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector2, Vector3, Vector4,
} from 'three';
import { BONES, BONE_INDEX, SKIN_BONES, SKIN_HELPERS, buildRig, type BodyParams, type Rig } from './skeleton';
import { bodyKey, buildBody, FACE, HAIR_STYLES, type OutfitParams } from './bodySdf';
import { SKIN_GLSL } from './skinShader';
import { generateBodyMesh, type BodyMesh } from './mesher';
import { newSolved, type SolvedAthlete } from './pose';
import { BELT_COLORS, isStylisedSkin, type AthleteLook, type VisualMode } from './looks';
import { Anatomy } from './anatomyView';

export { BELT_COLORS, HAIR_COLORS, HAIR_LABELS, LOOK_A, LOOK_B, LOOK_VERSION, SKIN_TONES, STYLISED_TONES, upgradeLook, upgradeProfileLooks } from './looks';
export type { AthleteLook, Beard, BeltRank } from './looks';

// ---- body mesh generation (worker + cache) -------------------------------------------------
const cache = new Map<string, Promise<BodyMesh>>();
/** null when there are no workers to be had: the bodies are then built on the main thread */
let pool: { w: Worker; busy: number }[] | null | undefined;
let seq = 0;
interface Job { params: BodyParams; outfit: OutfitParams; voxel: number; done: (m: BodyMesh) => void }
const pending = new Map<number, Job>();
const build = (j: Pick<Job, 'params' | 'outfit' | 'voxel'>) => generateBodyMesh(buildBody(j.params, j.outfit), j.voxel);

/** Two athletes are asked for together, so a device with cores to spare builds them side by side. */
export const workerCount = (cores: number | undefined) => ((cores ?? 2) >= 4 ? 2 : 1);

/** The least busy worker, started when first needed. */
function getWorker(): { w: Worker; busy: number } | null {
  if (pool === null || typeof Worker === 'undefined') return (pool = null);
  pool ??= [];
  const idle = pool.find((x) => x.busy === 0);
  if (idle) return idle;
  if (pool.length >= workerCount(typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency)) return pool.reduce((a, x) => (x.busy < a.busy ? x : a));
  // a browser that refuses or loses a worker still gets its athletes, just built on the main thread
  const giveUp = () => {
    for (const x of pool ?? []) x.w.terminate();
    pool = null;
    const jobs = [...pending.values()];
    pending.clear();
    for (const j of jobs) setTimeout(() => j.done(build(j)), 0);
  };
  try {
    const slot = { w: new Worker(new URL('./bodyWorker.ts', import.meta.url), { type: 'module' }), busy: 0 };
    slot.w.onmessage = (e: MessageEvent<{ id: number; mesh: BodyMesh }>) => {
      slot.busy--;
      pending.get(e.data.id)?.done(e.data.mesh);
      pending.delete(e.data.id);
    };
    slot.w.onerror = slot.w.onmessageerror = giveUp;
    pool.push(slot);
    return slot;
  } catch {
    giveUp();
    return null;
  }
}

export function requestBodyMesh(params: BodyParams, outfit: OutfitParams, voxel: number): Promise<BodyMesh> {
  const key = bodyKey(params, outfit, voxel);
  let p = cache.get(key);
  if (!p) {
    const slot = getWorker();
    p = slot
      ? new Promise<BodyMesh>((res) => {
          const id = ++seq;
          pending.set(id, { params, outfit, voxel, done: res });
          slot.busy++;
          slot.w.postMessage({ id, params, outfit, voxel });
        })
      : Promise.resolve().then(() => build({ params, outfit, voxel }));
    cache.set(key, p);
    if (cache.size > 10) cache.delete(cache.keys().next().value!);
  }
  return p;
}

// ---- material ----------------------------------------------------------------------------------
// One MeshStandardMaterial for the whole athlete. Everything that needs a crisp edge at any mesh resolution is
// drawn in the fragment shader: garments from the interpolated signed-distance fields (vG / vX), and the face,
// stitching and weave analytically from the rest-space position (vRest / uScale = the 1.80 m reference figure).
export interface AthleteUniforms {
  uSkin: { value: Color }; uTop: { value: Color }; uBottom: { value: Color }; uTrim: { value: Color };
  uRank: { value: Color }; uHair: { value: Color }; uBar: { value: Color }; uStripe: { value: Color };
  uStripes: { value: number }; uRim: { value: Color }; uRimPower: { value: number };
  /** how strongly each bone is marked, 0 to 1; read by the outline, never by the athlete's own colours */
  uHi: { value: Float32Array }; uGi: { value: number };
  uBrow: { value: Color }; uIris: { value: Color }; uLip: { value: Color };
  uScale: { value: number }; uHairStyle: { value: number }; uBeard: { value: number }; uFemale: { value: number }; uInk: { value: number };
  /** [shoulder x, shoulder y, trouser cuff y, jacket hem y] in reference units */
  uRigA: { value: Vector4 };
  /** x of the ankle in reference units (the toes are drawn relative to it) */
  uFootX: { value: number };
  /** view-space direction toward the key light, and the strength of the warm wrap it gives skin */
  uKeyDir: { value: Vector3 }; uWrap: { value: number };
  /** how far each joint is bent, 0 straight to 1 closed: [elbow L, elbow R, knee L, knee R] and [hip L, hip R]; drives the cloth folds */
  uBend: { value: Vector4 }; uBendHip: { value: Vector2 };
  /** 0 performance, 1 technical, 2 anatomy; and the athlete's identity colour for the last two */
  uVis: { value: number }; uIdent: { value: Color };
}

const f4 = (n: number) => n.toFixed(4);
const FACE_GLSL = `
#define EYE_X ${f4(FACE.eyeX)}
#define EYE_Y ${f4(FACE.eyeY)}
#define EYE_W ${f4(FACE.eyeHalfW)}
#define BROW_Y ${f4(FACE.browY)}
#define MOUTH_Y ${f4(FACE.mouthY)}
#define MOUTH_W ${f4(FACE.mouthHalfW)}
`;

function makeMaterial(): { material: MeshStandardMaterial; uniforms: AthleteUniforms } {
  const uniforms: AthleteUniforms = {
    uSkin: { value: new Color() }, uTop: { value: new Color() }, uBottom: { value: new Color() }, uTrim: { value: new Color() },
    uRank: { value: new Color() }, uHair: { value: new Color() }, uBar: { value: new Color('#101012') }, uStripe: { value: new Color('#f4f4f4') },
    uStripes: { value: 0 }, uRim: { value: new Color('#ffffff') }, uRimPower: { value: 0.18 },
    uHi: { value: new Float32Array(SKIN_BONES.length) }, uGi: { value: 1 },
    uBrow: { value: new Color() }, uIris: { value: new Color('#3a2414') }, uLip: { value: new Color() },
    uScale: { value: 1 }, uHairStyle: { value: 0 }, uBeard: { value: 0 }, uFemale: { value: 0 }, uInk: { value: 1 },
    uRigA: { value: new Vector4(0.198, 1.452, 0.169, 0.838) }, uFootX: { value: 0.1 },
    uKeyDir: { value: new Vector3(0.35, 0.8, 0.48).normalize() }, uWrap: { value: 0.5 },
    uBend: { value: new Vector4() }, uBendHip: { value: new Vector2() },
    uVis: { value: 0 }, uIdent: { value: new Color('#ffffff') },
  };
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aG; attribute vec4 aX;
varying vec4 vG; varying vec4 vX; varying vec3 vRest;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vG = aG; vX = aX; vRest = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkin, uTop, uBottom, uTrim, uRank, uHair, uBar, uStripe, uRim, uBrow, uIris, uLip, uKeyDir, uIdent;
uniform float uVis;
uniform float uStripes, uRimPower, uGi, uScale, uHairStyle, uBeard, uFemale, uInk, uWrap;
uniform vec4 uRigA, uBend;
uniform vec2 uBendHip;
uniform float uFootX;
varying vec4 vG; varying vec4 vX; varying vec3 vRest;
float rfFoldH, rfCloth, rfSkin, rfGloss, rfHair, rfBump, rfFace;
float rfSkinRough;
${FACE_GLSL}
float rfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rfNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rfHash(i), rfHash(i + vec2(1.0, 0.0)), f.x), mix(rfHash(i + vec2(0.0, 1.0)), rfHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float rfHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float rfNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(mix(mix(rfHash3(i), rfHash3(i + o.yxx), f.x), mix(rfHash3(i + o.xyx), rfHash3(i + o.yyx), f.x), f.y),
             mix(mix(rfHash3(i + o.xxy), rfHash3(i + o.yxy), f.x), mix(rfHash3(i + o.xyy), rfHash3(i + o.yyy), f.x), f.y), f.z);
}
// cloth folds: rounded ridges with narrow valleys, long across the first axis of q. 0 in a valley, 1 on a ridge
float rfRidge(vec3 q) {
  float v = 2.0 * rfNoise3(q) - 1.0;
  float n = (sqrt(v * v + 0.02) - 0.1414) * 1.15;                              // the valley is narrow but round: a sharp one breaks up into dots
  n = min(n, 1.0);
  return 1.0 - (1.0 - n) * (1.0 - n);
}
float rfBell(float d, float w) { d /= w; return exp(-d * d); }
// Height of the folds in meters. They gather where cloth really gathers: in the crook of a bent elbow, knee or hip,
// above the cuffs, over the belt; a tight rash guard keeps only a hint of them.
// arm and top are soft weights: a hard switch between two regions would show as a line of broken pixels.
float rfFolds(vec3 p, float ax, float along, float arm, float top) {
  float L = smoothstep(-0.02, 0.02, p.x);
  float h = 0.0;
  float ampT = mix(0.22, 1.0, uGi), ampB = mix(0.55, 1.0, uGi);
  if (arm * top > 0.002) {
    float bend = mix(uBend.y, uBend.x, L);
    float crook = rfBell(along - 0.3, 0.075) * smoothstep(-0.05, 0.02, p.z);
    float back = rfBell(along - 0.3, 0.05) * (1.0 - smoothstep(-0.04, 0.0, p.z));
    float u = along + 0.4 * p.z * clamp((0.3 - along) / 0.06, -1.0, 1.0) + 0.1 * p.y;   // folds fan out from the crook
    float a = rfRidge(vec3(u * 32.0, p.y * 11.0, p.z * 13.0)) * (0.0046 * bend * crook + 0.0008);
    a += rfRidge(vec3(u * 17.0 + 7.0, p.y * 9.0, p.z * 9.0)) * 0.0028 * (1.0 - 0.8 * back * bend);
    a += rfRidge(vec3(along * 30.0, p.y * 14.0, p.z * 14.0 + 3.0)) * 0.0024 * rfBell(along - 0.43, 0.05) * uGi;
    h += a * arm * top * ampT;
  }
  if ((1.0 - arm) * top > 0.002) {
    float waist = rfBell(p.y - 1.1, 0.075), pit = rfBell(length(vec2(ax - uRigA.x + 0.03, p.y - uRigA.y + 0.09)), 0.1);
    float yq = p.y + 0.55 * ax;                                                 // pulled from the armpit toward the knot
    float a = rfRidge(vec3(p.x * 22.0, p.y * 9.0, p.z * 22.0)) * 0.0046 * waist;
    a += rfRidge(vec3(yq * 17.0, p.x * 8.0, p.z * 8.0 + 5.0)) * (0.0018 + 0.0034 * pit);
    a += rfRidge(vec3(p.x * 18.0 + 3.0, p.y * 6.0, p.z * 18.0)) * 0.0034 * (1.0 - smoothstep(0.96, 1.02, p.y));
    h += a * (1.0 - arm) * top * ampT;
  }
  if (top < 0.998) {
    float knee = mix(uBend.w, uBend.z, L), hip = mix(uBendHip.y, uBendHip.x, L);
    float crook = rfBell(p.y - 0.5, 0.085) * (1.0 - smoothstep(-0.03, 0.03, p.z));
    float groin = rfBell(p.y - 0.9 + 0.35 * (ax - 0.09), 0.075) * smoothstep(-0.02, 0.05, p.z);
    float u = p.y + 0.45 * p.z * clamp((p.y - 0.5) / 0.08, -1.0, 1.0) + 0.3 * (ax - 0.12);
    float taut = 1.0 - 0.8 * knee * rfBell(p.y - 0.5, 0.09) * smoothstep(0.0, 0.05, p.z);   // the cloth is stretched over a bent kneecap
    float a = rfRidge(vec3(u * 28.0, ax * 12.0, p.z * 12.0)) * (0.0056 * knee * crook + 0.0048 * hip * groin + 0.0006 * taut);
    a += rfRidge(vec3(u * 11.0 + 11.0, ax * 8.0, p.z * 8.0)) * 0.0038 * taut;
    a += rfRidge(vec3((p.y + 0.5 * ax) * 21.0, ax * 14.0, p.z * 14.0 + 9.0)) * 0.0028 * rfBell(p.y - uRigA.z - 0.06, 0.045) * uGi;
    h += a * (1.0 - top) * ampB;
  }
  return h;
}
// an anti-aliased line of half-width w around d = 0 that fades out instead of shimmering once it is thinner than a pixel
float rfHlMin(float a, float b) {
  float h = max(0.014 - abs(a - b), 0.0) / 0.014;
  return min(a, b) - h * h * 0.0035;
}
// scalp region (matches hairline() in bodySdf.ts): positive on the scalp
float rfHairline(vec3 p, float lift) {
  float ax = abs(p.x);
  float front = (p.y - 1.759 - lift) * 0.508 - (p.z - 0.0775) * 0.861 - 0.01 * smoothstep(0.03, 0.058, ax) * smoothstep(1.7, 1.74, p.y);
  float nape = p.y - 1.616 - 6.5 * ax * ax + max(0.0, p.z + 0.02) * 0.9;
  float ear = ax > 0.05 ? length(vec2((p.y - 1.672) * 0.82, p.z + 0.012)) - 0.0315 : 1.0;
  return rfHlMin(front, rfHlMin(nape, ear));
}
// 1 while a pattern of this period (meters) is comfortably resolved, 0 before it can alias
float rfFade(float period, float px) { return clamp(period / px * 0.25 - 0.75, 0.0, 1.0); }
float rfLine(float d, float w, float px) { return (1.0 - smoothstep(w, w + px, abs(d))) * clamp(2.6 * w / px, 0.0, 1.0); }
${SKIN_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 p = vRest / uScale;                 // rest position on the 1.80 m reference figure
  float ax = abs(p.x);
  float px = clamp(0.75 * max(length(dFdx(p)), length(dFdy(p))), 0.00003, 0.03);   // meters per pixel
  float aa = clamp(px * uScale, 0.0005, 0.004);
  float cav = vX.z;
  vec3 col = uSkin;
  rfSkin = 1.0; rfGloss = 0.0; rfHair = 0.0; rfBump = 0.0; rfFace = 0.0; rfFoldH = 0.0; rfSkinRough = 0.6;

  // ---- face: eyes, brows, lips and facial hair painted on the sculpt ------------------------------------
  if (p.y > 1.555 && p.y < 1.74 && p.z > -0.04) {
    float faceM = smoothstep(0.036, 0.05, p.z);
    float fpx = min(px, 0.0026);
    // a little warmth in the cheeks and ears
    vec2 ck = vec2(ax - 0.043, p.y - 1.653);
    float blush = 0.55 * exp(-dot(ck, ck) / 0.00042) * faceM + 0.5 * smoothstep(0.07, 0.082, ax);
    col = mix(col, col * vec3(1.07, 0.86, 0.83), blush * uInk * 0.5);
    // painted form: soft plane shading, so the face still reads under flat frontal light
    float sh = 0.0;
    vec2 so = vec2((ax - 0.0305) / 0.023, (p.y - 1.6935) / 0.0135);                 // eye socket under the brow
    vec2 si = vec2((ax - 0.0125) / 0.0065, (p.y - 1.6905) / 0.011);                 // inner corner beside the bridge
    sh += 0.2 * exp(-dot(so, so)) + 0.2 * exp(-dot(si, si));
    float nt = clamp((1.698 - p.y) / 0.046, 0.0, 1.0);                              // 0 at the nasion, 1 at the tip
    float nside = (ax - mix(0.0085, 0.0125, nt * nt)) / 0.0036;                     // side planes of the bridge
    sh += 0.17 * exp(-nside * nside) * smoothstep(1.647, 1.656, p.y) * (1.0 - smoothstep(1.692, 1.704, p.y));
    vec2 nu = vec2(p.x / 0.013, (p.y - 1.6388) / 0.0032);                           // under the nose
    vec2 nn = vec2((ax - 0.0074) / 0.0038, (p.y - 1.6434 - 0.12 * (ax - 0.0074)) / 0.0014);                 // nostrils
    sh += 0.34 * exp(-dot(nu, nu));
    float nost = exp(-dot(nn, nn));
    float al = (length(vec2(ax - 0.0095, (p.y - 1.647) * 1.2)) - 0.0082) / 0.0015;  // crease round the wing of the nose
    sh += 0.42 * exp(-al * al) * smoothstep(0.012, 0.015, ax) * smoothstep(1.6405, 1.6445, p.y) * (1.0 - smoothstep(1.653, 1.658, p.y));
    sh += 0.1 * exp(-p.x * p.x / 0.00001) * smoothstep(1.6235, 1.628, p.y) * (1.0 - smoothstep(1.637, 1.643, p.y));   // philtrum
    vec2 lm = vec2(p.x / 0.015, (p.y - 1.6005) / 0.004);                            // groove under the lower lip
    vec2 mc = vec2((ax - MOUTH_W - 0.001) / 0.0028, (p.y - MOUTH_Y) / 0.0026);      // corners of the mouth
    vec2 ch = vec2((ax - 0.05) / 0.017, (p.y - 1.628) / 0.022);                     // plane under the cheek bone
    sh += 0.2 * exp(-dot(lm, lm)) + 0.22 * exp(-dot(mc, mc)) + 0.13 * exp(-dot(ch, ch));
    col = mix(col, col * mix(vec3(0.4), vec3(0.42, 0.27, 0.24), uInk), min(sh, 0.7) * faceM);
    col = mix(col, col * mix(vec3(0.3), vec3(0.24, 0.13, 0.11), uInk), 0.75 * nost * faceM);
    // the sides of the head fall away from the light
    col *= 1.0 - 0.1 * (1.0 - smoothstep(0.01, 0.065, p.z)) * smoothstep(1.56, 1.6, p.y) * (1.0 - smoothstep(1.67, 1.738, p.y)) * smoothstep(-0.04, 0.0, p.z);
    rfFace = faceM * (1.0 - smoothstep(0.022, 0.045, ax));
    // lips: the upper lip sits in its own shade, the lower one catches the light
    float mx = p.x / MOUTH_W;
    float mo = max(0.0, 1.0 - mx * mx);
    float ym = MOUTH_Y - 0.0009 * mo;
    float yUp = ym + (0.0064 + 0.001 * uFemale) * pow(mo, 0.6) - 0.0018 * exp(-p.x * p.x / 0.00002);
    float yLo = ym - (0.0078 + 0.0012 * uFemale) * pow(mo, 0.75);
    float lips = smoothstep(-fpx, fpx, min(yUp - p.y, p.y - yLo)) * step(abs(mx), 1.0) * faceM;
    float upLip = smoothstep(ym - fpx, ym + fpx, p.y);
    vec2 lh = vec2(p.x / 0.009, (p.y - ym + 0.0036) / 0.002);
    vec3 lipc = uLip * mix(1.06 + 0.14 * exp(-dot(lh, lh)), 0.8, upLip);
    col = mix(col, lipc, lips * mix(0.55, 0.8, uFemale));
    rfGloss = max(rfGloss, lips * (1.0 - upLip) * 0.25);
    float mline = rfLine(p.y - ym, 0.0007 * (0.3 + 0.7 * mo), fpx) * step(abs(mx), 1.03) * faceM;
    col = mix(col, col * vec3(0.3, 0.2, 0.2), mline * 0.92);
    rfBump -= mline * 0.00025;
    // facial hair
    if (uBeard > 0.5) {
      // hair grows in ragged edges: a clean line reads as paint
      float ragged = (rfNoise(p.xy * 420.0 + p.z * 310.0) - 0.5) * 0.009;
      float cheekY = 1.668 - 0.5 * (p.z - 0.01);
      float bm = smoothstep(cheekY + 0.006, cheekY - 0.012, p.y + ragged) * smoothstep(-0.035, 0.012, p.z + ragged);
      float neckY = 1.581 - (0.092 - p.z) * 0.2;
      bm *= smoothstep(neckY - 0.012, neckY + 0.01, p.y + ragged);
      // the moustache follows the lip and runs down round the corners of the mouth into the beard
      float mTop = 1.6425 - 0.013 * smoothstep(0.008, 0.033, ax);
      float mous = smoothstep(0.038, 0.027, ax) * smoothstep(mTop + 0.0035, mTop - 0.0025, p.y + ragged * 0.35) * smoothstep(ym - 0.004, ym + 0.004, p.y) * faceM;
      float ba = max(bm, mous) * (1.0 - lips);
      float grain = clamp(0.0009 / px, 0.0, 1.0);
      float stip = mix(0.5, rfNoise(p.xy * 2600.0 + p.z * 1900.0), grain);
      col = mix(col, uBrow, ba * (uBeard < 1.5 ? 0.16 + 0.34 * stip : 0.55 + 0.42 * stip));
      rfHair = max(rfHair, ba * (uBeard < 1.5 ? 0.25 : 0.75));
    }
    // brows
    float bt = (ax - 0.0098) / 0.046;
    float yb = BROW_Y + mix(0.003, 0.0042, uFemale) * 2.0 * bt * (1.0 - bt) + mix(-0.003, -0.0012, uFemale) * (bt - 0.5);
    float bth = mix(0.0031, 0.0022, uFemale) * (0.55 + 0.45 * smoothstep(-0.02, 0.18, bt)) * (1.0 - 0.72 * smoothstep(0.4, 1.0, bt));
    float brow = (1.0 - smoothstep(bth - fpx * 0.5, bth + fpx * 0.5, abs(p.y - yb))) * smoothstep(-0.05, 0.05, bt) * (1.0 - smoothstep(0.92, 1.02, bt)) * faceM;
    float bhair = rfNoise(vec2(ax * 2100.0 + p.y * 900.0, p.y * 2600.0 - ax * 500.0));
    col = mix(col, uBrow, brow * (0.72 + (bhair - 0.5) * 0.7 * rfFade(0.0014, px)));
    rfBump += brow * (bhair - 0.3) * 0.00018 * rfFade(0.0014, px);
    // eyes
    vec2 e = vec2(ax - EYE_X, p.y - EYE_Y);
    float eu = e.x / EYE_W;
    float eo = max(0.0, 1.0 - eu * eu);
    float yU = (0.0052 + 0.0006 * uFemale) * pow(eo, 0.8) + 0.0007 * eu;
    float yL = -0.004 * eo + 0.0007 * eu;
    float inEye = smoothstep(-fpx * 0.5, fpx * 0.5, min(yU - e.y, e.y - yL)) * step(abs(eu), 1.0) * faceM;
    if (abs(eu) < 1.2 && abs(e.y) < 0.012) {
      vec3 sclera = mix(vec3(0.42, 0.38, 0.37), vec3(0.8, 0.77, 0.74), smoothstep(0.0, 0.0045, yU - e.y)) * (0.7 + 0.3 * eo);
      float r = length(e - vec2(0.0, 0.0006));
      float iris = 1.0 - smoothstep(0.0059 - fpx * 0.5, 0.0059 + fpx * 0.5, r);
      vec3 ic = mix(uIris * 1.5 + 0.03, uIris * 0.5, smoothstep(0.002, 0.0059, r));
      ic = mix(vec3(0.015), ic, smoothstep(0.0026, 0.0026 + fpx, r));
      vec3 eyeCol = mix(sclera, ic, iris);
      float hl = 1.0 - smoothstep(0.0008, 0.0008 + fpx * 0.7, length(e - vec2(0.002 * sign(p.x), 0.0022)));
      eyeCol = mix(eyeCol, vec3(1.0), hl * 0.92);
      eyeCol = mix(mix(col * 1.45 + 0.05, col * 0.38, iris), eyeCol, uInk);
      col = mix(col, eyeCol, inEye);
      rfGloss = max(rfGloss, inEye * 0.85);
      float lashW = mix(0.0009, 0.0015, smoothstep(-1.0, 1.0, eu)) * (1.0 + 0.45 * uFemale);
      float lash = (1.0 - smoothstep(lashW, lashW + fpx, abs(e.y - yU))) * step(abs(eu), 1.04) * faceM;
      col = mix(col, mix(col * 0.32, vec3(0.06, 0.045, 0.04), uInk), lash * 0.92);
      col = mix(col, col * 0.55, rfLine(e.y - yL, 0.0004, fpx) * step(abs(eu), 1.0) * 0.45 * faceM);
      // upper-lid crease, and the soft shadow that gives the lower lid its depth
      col = mix(col, col * 0.55, rfLine(e.y - (yU + 0.003 * eo + 0.0009), 0.00045, fpx) * step(abs(eu), 0.97) * 0.55 * faceM);
      float ll = (e.y - yL + 0.0034) / 0.0022;
      col = mix(col, col * mix(vec3(0.6), vec3(0.62, 0.46, 0.42), uInk), 0.3 * exp(-ll * ll) * eo * (1.0 - inEye) * faceM);
    }
  }

  // ---- hair ----------------------------------------------------------------------------------------------
  if (uHairStyle > 0.5 && p.y > 1.56) {
    float fine = clamp(0.0012 / px, 0.0, 1.0);
    // natural hairline: slightly irregular, hair density fading in over a couple of millimetres
    float hl = rfHairline(p, uHairStyle > 3.5 && uHairStyle < 5.5 ? 0.004 : 0.0) + (rfNoise(p.xy * 900.0 + p.z * 700.0) - 0.5) * 0.0016 * fine;
    float hairA = max(smoothstep(-aa, aa, vX.x), smoothstep(-0.0008 - px, 0.002 + px, hl));
    if (hairA > 0.0) {
      vec3 hc = uHair;
      float op = 1.0;
      if (uHairStyle < 1.5) {
        // buzz cut: the scalp shows through the stubble
        op = (0.52 + 0.24 * (rfNoise(p.xy * 2400.0 + p.z * 1700.0) - 0.5) * fine) * smoothstep(0.0, 0.007, hl);
      } else {
        // strands: fine streaks running with the lie of the hair
        float st = rfNoise(vec2(p.x * 900.0 + p.y * 130.0, p.z * 70.0 + p.y * 200.0)) - 0.5;
        float st2 = rfNoise(vec2(p.x * 260.0 - p.z * 50.0, p.z * 34.0 + p.y * 90.0)) - 0.5;
        float f1 = rfFade(0.0011, px), f2 = rfFade(0.0038, px);
        hc *= 1.0 + st * 0.5 * f1 + st2 * 0.45 * f2;
        rfBump += (st * 0.00035 * f1 + st2 * 0.0014 * f2) * hairA;
        if (uHairStyle < 3.5) {
          // crop / textured: faded sides
          float yF = 1.69 + 0.25 * p.z;
          float topW = smoothstep(yF - 0.055, yF + 0.012, p.y);
          // a skin fade: the sides thin out toward the nape and the ears instead of stopping at a line
          op = mix(0.55 * smoothstep(0.0, 0.02, hl), 1.0, topW);
        } else if (uHairStyle > 5.5) {
          // braids: rows straight back with the scalp showing in the partings
          float rows = atan(p.x, p.y - 1.695) * 3.6;
          float fr = abs(fract(rows) - 0.5);
          float part = smoothstep(0.4, 0.49, fr) * step(1.655, p.y);
          float plait = 0.5 + 0.5 * sin((p.z - p.y * 0.7) * 520.0 + fr * 10.0);
          hc *= 0.8 + 0.4 * plait * (1.0 - part) * fine;
          op = mix(1.0, 0.68, part * clamp(0.004 / px, 0.0, 1.0));
        }
      }
      col = mix(col, hc, hairA * op);
      rfHair = max(rfHair, hairA * op);
    }
  }
  // ---- skin: mottle, warmth over the joints, pores, nails, joint creases, the shadow of a shaved scalp -------
  rfSkinDetail(p, ax, px, col);
  // creases in skin go warm and dark
  col *= mix(vec3(1.0), vec3(0.56, 0.4, 0.36), cav * 0.7 * (1.0 - rfHair));
  // what the bare body looks like, for the views that recolour it
  vec3 bare = col;
  rfSkin = 1.0 - rfHair;

  // ---- garments --------------------------------------------------------------------------------------------
  float inBottom = smoothstep(-aa, aa, vG.y);
  float inTop = smoothstep(-aa, aa, vG.x);
  float inTrim = smoothstep(-aa, aa, vG.w);
  rfCloth = max(max(inBottom, inTop), inTrim * uGi);   // (under a gi the trim field is the rash guard in the neck opening)
  if (rfCloth > 0.0) {
    vec3 cloth = mix(uBottom, uTop, inTop);
    cloth = mix(cloth, uTrim, inTrim);
    // even black cotton returns some light; without this floor a black kit is a hole in the picture with no folds or form
    cloth = cloth * 0.965 + vec3(0.017, 0.0175, 0.019);
    float seam = 0.0;
    float along = (ax - uRigA.x) * 0.70710678 - (p.y - uRigA.y) * 0.70710678;
    if (uGi > 0.5) {
      // lapel / front edge: two rows of stitching along the band
      seam = max(seam, (rfLine(vX.w - 0.0112, 0.0008, px) + rfLine(vX.w - 0.0162, 0.0008, px)) * inTop * 0.7);
      // the thick lapel band casts a soft contact shadow onto the jacket beside it
      float lapEdge = smoothstep(0.0185, 0.0205, vX.w) * (1.0 - smoothstep(0.0205, 0.029, vX.w)) * inTop;
      cloth *= 1.0 - 0.3 * lapEdge;
      // and its folded edge reads as a fine darker line, so a white lapel shows on a white jacket
      cloth *= 1.0 - 0.34 * rfLine(vX.w - 0.0198, 0.0009, px) * inTop;
      // sleeves: armhole seam and cuff stitching
      vec3 q = vec3(ax - uRigA.x - along * 0.70710678, p.y - uRigA.y + along * 0.70710678, p.z + 0.014);
      float onArm = step(dot(q, q), 0.0121) * inTop;
      seam = max(seam, rfLine(along - 0.035, 0.0008, px) * onArm * 0.8);
      seam = max(seam, (rfLine(along - 0.474, 0.0006, px) + rfLine(along - 0.488, 0.0006, px)) * onArm);
      // jacket: yoke across the shoulder blades, hem
      seam = max(seam, rfLine(p.y - 1.4, 0.0008, px) * step(p.z, -0.03) * step(ax, uRigA.x - 0.02) * inTop * 0.7);
      seam = max(seam, (rfLine(p.y - uRigA.w - 0.008, 0.0006, px) + rfLine(p.y - uRigA.w - 0.019, 0.0006, px)) * inTop * step(p.y, 1.0));
      // the thick hem stands off the trousers and shades them, so the skirt of the jacket reads against cloth of one colour
      float under = (uRigA.w - p.y) / 0.026;
      cloth *= 1.0 - 0.34 * step(0.0, under) * (1.0 - clamp(under, 0.0, 1.0)) * step(ax, 0.24);
      // trousers: knee reinforcement, outer leg seam, cuff stitching
      float leg = inBottom * (1.0 - inTop);
      seam = max(seam, (rfLine(p.y - 0.66, 0.0007, px) + rfLine(p.y - 0.345, 0.0007, px)) * step(-0.005, p.z) * leg);
      seam = max(seam, rfLine(p.z + 0.006, 0.0007, px) * step(0.14, ax) * step(p.y, 0.86) * leg * 0.8);
      seam = max(seam, (rfLine(p.y - uRigA.z - 0.018, 0.0006, px) + rfLine(p.y - uRigA.z - 0.03, 0.0006, px)) * leg);
    } else {
      // flat-lock seams where panels meet, hems
      seam = max(seam, rfLine(vG.w, 0.0009 * uScale, aa) * 0.8);
      // side seam of the top: a thin line of piping from the armpit to the hem
      float pipe = rfLine(p.z + 0.012, 0.003, px) * step(0.09, ax) * (1.0 - smoothstep(0.19, 0.2, ax)) * (1.0 - smoothstep(1.35, 1.365, p.y)) * inTop;
      cloth = mix(cloth, uTrim, pipe);
      seam = max(seam, rfLine(vG.x - 0.008 * uScale, 0.0005 * uScale, aa) * inTop * 0.6);
      seam = max(seam, rfLine(vG.y - 0.01 * uScale, 0.0005 * uScale, aa) * inBottom * (1.0 - inTop) * 0.6);
      rfKit(p, ax, px, aa, inTop, inBottom, cloth, seam);
    }
    // folds: relief for the light, plus a little shade in the valleys so they also read in flat light. Not on the lapel band.
    vec3 aq = vec3(ax - uRigA.x - along * 0.70710678, p.y - uRigA.y + along * 0.70710678, p.z + 0.014);
    float armW = smoothstep(-0.03, 0.06, along) * (1.0 - smoothstep(0.085, 0.13, length(aq)));
    float topW = smoothstep(-0.006, 0.006, vG.x);
    rfFoldH = rfFolds(p, ax, along, armW, topW) * (1.0 - inTrim) * (uGi > 0.5 ? smoothstep(0.017, 0.03, vX.w) : 1.0) * rfFade(0.03, px);
    float amp = mix(mix(0.55, 0.22, topW), 1.0, uGi);
    cloth *= mix(1.0, 0.8 + 0.2 * clamp(rfFoldH / (0.0036 * amp), 0.0, 1.3), 0.85 * amp);
    float lum = dot(cloth, vec3(0.3, 0.6, 0.1));
    cloth = mix(cloth, lum > 0.16 ? cloth * 0.66 : cloth + 0.08, clamp(seam, 0.0, 1.0) * 0.5);
    rfBump -= clamp(seam, 0.0, 1.0) * 0.0007 * rfCloth;
    col = mix(col, cloth, rfCloth);
  }
  float inRank = smoothstep(-aa, aa, vG.z);
  if (inRank > 0.0) {
    vec3 rank = uRank;
    float u = vX.y;
    float inBar = smoothstep(-0.012, 0.012, u) * (1.0 - smoothstep(0.988, 1.012, u));
    if (inBar > 0.0) {
      vec3 bar = uBar;
      for (int i = 0; i < 4; i++) {
        if (float(i) < uStripes) {
          float c = 0.2 + float(i) * 0.2;
          bar = mix(bar, uStripe, smoothstep(0.065, 0.045, abs(u - c)));
        }
      }
      rank = mix(rank, bar, inBar);
    } else if (uGi < 0.5) {
      // the elastic waistband: a stitched channel top and bottom
      float rows = (rfLine(p.y - 1.0185, 0.0006, px) + rfLine(p.y - 1.0415, 0.0006, px) + rfLine(p.y - 1.0235, 0.0004, px));
      rank = mix(rank * 0.93, rank * 0.62, min(rows, 1.0));
      rfBump -= rows * 0.0004;
    } else {
      // rows of stitching along the belt
      float bl = dot(rank, vec3(0.3, 0.6, 0.1));
      float rows = (rfLine(abs(p.y - 1.036) - 0.0075, 0.0005, px) + rfLine(abs(p.y - 1.036) - 0.015, 0.0005, px)) * step(abs(p.y - 1.036), 0.022) * step(p.z, 0.125);
      rank = mix(rank, bl > 0.16 ? rank * 0.7 : rank + 0.07, rows * 0.5);
    }
    col = mix(col, rank, inRank);
    rfCloth = max(rfCloth, inRank);
  }
  // a hem of the no-gi bottoms stands over the skin and shades it
  if (uGi < 0.5) col *= 1.0 - 0.3 * (1.0 - clamp(-vG.y / (0.018 * uScale), 0.0, 1.0)) * step(vG.y, 0.0) * step(p.y, 0.7) * (1.0 - rfCloth);
  rfSkin *= 1.0 - rfCloth;
  // woven fabric micro-pattern (gi pearl weave / jersey knit); fades out before it can moire
  float wf = mix(1400.0, 640.0, uGi);
  float weave = sin(p.x * wf) * sin(p.y * wf) * sin(p.z * wf);
  float wfade = rfFade(6.2832 / wf, px);
  col *= 1.0 + rfCloth * weave * mix(0.02, 0.05, uGi) * wfade;
  rfBump += rfCloth * weave * mix(0.00006, 0.00026, uGi) * wfade;
  // soft fold shading in the creases of the cloth
  col *= 1.0 - rfCloth * cav * mix(0.3, 0.5, uGi);
  rfBump += rfFoldH * uScale * (1.0 - smoothstep(-aa, aa, vG.z));
  if (uVis > 0.5) {
    // recoloured views: no skin, cloth or relief, only the athlete's own hue and the belt
    vec3 flatCol = uVis < 1.5 ? rfTechnical(p, ax, px, bare) : mix(uIdent, vec3(1.0), 0.4);
    col = mix(flatCol, col, inRank);
    rfSkin = 0.0; rfCloth = 0.0; rfHair = 0.0; rfGloss = 0.0; rfBump = 0.0; rfSkinRough = 0.92;
  }
  diffuseColor.rgb = col;
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(rfSkinRough, 0.74, rfHair), mix(0.64, 0.94, uGi), rfCloth);
roughnessFactor = mix(roughnessFactor, 0.16, rfGloss);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // procedural relief (hair strands, weave, stitching, the line of the mouth) from the height accumulated above
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(rfBump) * r1 + dFdy(rfBump) * r2);
  normal = normalize(abs(det) * normal - grad);
}`)
      .replace('#include <opaque_fragment>', `{
  vec3 rfN = normalize(normal), rfV = normalize(vViewPosition);
  float fres = pow(1.0 - saturate(dot(rfN, rfV)), 3.0);
  // skin: light wraps warm past the terminator, and the rim picks up the skin's own color
  float ndl = dot(rfN, uKeyDir);
  float wrap = saturate((ndl + 0.5) / 1.5) - saturate(ndl);
  outgoingLight += rfSkin * diffuseColor.rgb * vec3(1.0, 0.44, 0.32) * wrap * uWrap;
  // skin and cloth are matte: keep most of the direct specular for eyes, lips and nothing else
  outgoingLight -= reflectedLight.directSpecular * max(rfSkin * 0.5, rfCloth * mix(0.45, 0.75, uGi)) * (1.0 - rfGloss);
  // lycra has a soft sheen where it turns away from the eye: it is what shows the form of a black rash guard
  float turn = 1.0 - saturate(dot(rfN, rfV));
  outgoingLight += rfCloth * (1.0 - uGi) * turn * turn * (diffuseColor.rgb * 0.3 + vec3(0.016, 0.018, 0.023)) * (0.55 + 0.45 * saturate(rfN.y + 0.4));
  vec3 rimCol = mix(uRim, uRim * (diffuseColor.rgb * 1.5 + 0.12), rfSkin * 0.85);
  // cloth is matte: its rim takes the cloth's own color, so black stays black instead of going glossy
  rimCol = mix(rimCol, uRim * (diffuseColor.rgb * 1.1 + 0.05), rfCloth);
  // the rim belongs on silhouettes: keep it off the nose and the middle of the face
  outgoingLight += rimCol * fres * uRimPower * (1.0 - 0.55 * rfHair) * (1.0 - 0.9 * rfFace);
  // the reading views: flatter light and no highlights, so a colour means the same thing on every side
  if (uVis > 0.5) outgoingLight = mix(outgoingLight - reflectedLight.directSpecular - reflectedLight.indirectSpecular, diffuseColor.rgb * 0.82, 0.42);
}
#include <opaque_fragment>`);
  };
  return { material, uniforms };
}

// ---- marking and see-through ----------------------------------------------------------------------
// A marked part gets a line around it: the same mesh drawn once more from behind, pushed out by a few pixels and cut to
// the marked bones. The athlete's own colours are never touched.
interface OutlineUniforms { uHi: { value: Float32Array }; uRes: { value: Vector2 }; uPx: { value: number }; uBehind: { value: number }; uAll: { value: number } }

function makeOutline(color: string, u: OutlineUniforms): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color, side: BackSide, fog: false, toneMapped: false });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uHi[${SKIN_BONES.length}]; uniform vec2 uRes; uniform float uPx, uBehind, uAll; varying float vMark;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vMark = skinWeight.x * uHi[int(skinIndex.x)] + skinWeight.y * uHi[int(skinIndex.y)] + skinWeight.z * uHi[int(skinIndex.z)] + skinWeight.w * uHi[int(skinIndex.w)];
vMark = max(vMark, uAll);
{
  vec2 side = (projectionMatrix * vec4(normalize(normalMatrix * objectNormal), 0.0)).xy * uRes;
  float len = length(side);
  if (len > 1e-5) gl_Position.xy += side / len * uPx * 2.0 / uRes * gl_Position.w;
  gl_Position.z += uBehind * gl_Position.w;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMark;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vMark < 0.5) discard;');
  };
  m.customProgramCacheKey = () => 'rf-outline';
  return m;
}

/** how much of the body is left around the frame in the anatomy view */
const ANATOMY_SKIN = 0.26;
/** how faint an athlete is when it is looked through */
export const SEE_THROUGH = 0.14;
/** how faint the athlete that stands in the way is while it is cut away */
export const CUT_AWAY = 0.28;

// ---- Athlete --------------------------------------------------------------------------------------
export const LIMB_GROUPS: Record<string, string[]> = {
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

const tmpA = new Vector3(), tmpB = new Vector3();

const X = new Vector3(1, 0, 0), _rest = new Quaternion(), _none = new Quaternion();
/**
 * Half of the turn from the pelvis to the thigh. The bend of the hip (about the body's left-right axis) is halved by itself and what is
 * left, spread and twist, after it: taken together they can pass 180 degrees with the knee drawn up, and half of that
 * goes the other way round and turns the seat inside out.
 */
export function halfTurn(pelvis: Quaternion, thigh: Quaternion, out: Quaternion): Quaternion {
  _rest.copy(pelvis).invert().multiply(thigh);
  const leg = tmpA.set(0, -1, 0).applyQuaternion(_rest);
  let bend = Math.atan2(leg.z, -leg.y);
  if (bend < -Math.PI / 2) bend += 2 * Math.PI; // a knee past the chest, not a leg behind the back
  _rest.premultiply(out.setFromAxisAngle(X, bend));
  return out.setFromAxisAngle(X, -bend / 2).premultiply(pelvis).multiply(_rest.slerp(_none, 0.5));
}

const restInverses = (rig: Rig) => [...BONES, ...SKIN_HELPERS.map((h) => h.at)].map((b) => new Matrix4().makeTranslation(-rig.rest[b][0], -rig.rest[b][1], -rig.rest[b][2]));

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
  private hiTarget = new Float32Array(SKIN_BONES.length);
  ready: Promise<void> = Promise.resolve();
  /** how the athlete is drawn; see VisualMode in looks.ts */
  private visual: VisualMode = 'performance';
  private anatomy: Anatomy | null = null;
  private identity = '#ffffff';
  /** the line around marked parts: the colour, then a dark edge outside it that keeps it readable on a light mat.
   *  The third is a thin dark line round the whole athlete, which keeps two bodies apart in the technical view. */
  private outline: { mesh: SkinnedMesh | null; material: MeshBasicMaterial; uniforms: OutlineUniforms; width: number }[];
  /** while see-through, only the nearest surface is drawn: this writes its depth first */
  private ghost: SkinnedMesh | null = null;
  private ghostMaterial = new MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

  constructor(look: AthleteLook, private voxel = 0.0075) {
    this.look = look;
    this.rig = buildRig(look.body);
    this.solved = newSolved(this.rig);
    const m = makeMaterial();
    this.material = m.material;
    this.uniforms = m.uniforms;
    for (const b of SKIN_BONES) {
      const bone = new Bone();
      bone.name = b;
      this.bones.push(bone);
      this.group.add(bone);
    }
    this.skeleton = new Skeleton(this.bones, restInverses(this.rig));
    const res = { value: new Vector2(1, 1) };
    this.outline = ([['#ffd21f', 2.2, 0, 0], ['#07080a', 3.8, 0.0006, 0], ['#04050a', 1.5, 0.0012, 1]] as const).map(([color, width, behind, all]) => {
      const uniforms: OutlineUniforms = { uHi: this.uniforms.uHi, uRes: res, uPx: { value: width }, uBehind: { value: behind }, uAll: { value: all } };
      return { mesh: null, material: makeOutline(color, uniforms), uniforms, width };
    });
    this.applyLookColors();
    this.ready = this.rebuild();
  }

  /** Draw the athlete another way. `identity` is its own hue in the technical and anatomy views. */
  setVisual(mode: VisualMode, identity: string) {
    const changed = mode !== this.visual || identity !== this.identity;
    this.visual = mode;
    this.identity = identity;
    this.uniforms.uVis.value = mode === 'technical' ? 1 : mode === 'anatomy' ? 2 : 0;
    this.uniforms.uIdent.value.set(identity);
    if (!changed) return;
    this.dropAnatomy();
    if (mode === 'anatomy') this.addAnatomy();
    this.settle(1);
  }
  private addAnatomy() {
    this.anatomy = new Anatomy(this.rig, this.identity);
    this.anatomy.update(this.solved);
    this.group.add(this.anatomy.group);
  }
  private dropAnatomy() {
    if (!this.anatomy) return;
    this.group.remove(this.anatomy.group);
    this.anatomy.dispose();
    this.anatomy = null;
  }

  setVoxel(v: number) {
    if (v === this.voxel) return;
    this.voxel = v;
    this.ready = this.rebuild();
  }

  setLook(look: AthleteLook): Promise<void> {
    const prev = this.look;
    this.look = look;
    const geoChanged = bodyKey(prev.body, prev.outfit, 1) !== bodyKey(look.body, look.outfit, 1);
    if (geoChanged) {
      this.rig = buildRig(look.body);
      this.solved.rig = this.rig;
      this.skeleton.boneInverses = restInverses(this.rig);
      if (this.anatomy) { this.dropAnatomy(); this.addAnatomy(); }
    }
    this.applyLookColors();
    if (geoChanged) this.ready = this.rebuild();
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
    // face
    const stylised = isStylisedSkin(l.skin);
    u.uInk.value = stylised ? 0 : 1;
    const skin = u.uSkin.value;
    if (stylised) {
      u.uBrow.value.copy(skin).multiplyScalar(0.5);
      u.uLip.value.copy(skin).multiplyScalar(0.8);
    } else {
      // brows and beard follow the hair colour, kept dark enough to read on any skin tone
      const hsl = { h: 0, s: 0, l: 0 };
      u.uHair.value.getHSL(hsl);
      u.uBrow.value.setHSL(hsl.h, Math.min(hsl.s, 0.5), Math.min(hsl.l, 0.16) * 0.8);
      skin.getHSL(hsl);
      u.uLip.value.setHSL(0.012, Math.min(0.5, hsl.s * 0.95 + 0.08), hsl.l * 0.74);
    }
    u.uFemale.value = l.body.sex === 'f' ? 1 : 0;
    u.uHairStyle.value = Math.max(0, HAIR_STYLES.indexOf(l.outfit.hair));
    u.uBeard.value = l.beard === 'short' ? 2 : l.beard === 'stubble' ? 1 : 0;
    // rig constants the shader needs, in reference units
    const s = this.rig.s, r = this.rig.rest;
    u.uScale.value = s;
    u.uFootX.value = Math.abs(r.footL[0]) / s;
    u.uRigA.value.set(r.upperArmL[0] / s, r.upperArmL[1] / s, (r.shinL[1] + (r.footL[1] - r.shinL[1]) * 0.8) / s, 0.838);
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
    g.setAttribute('aX', new BufferAttribute(data.extra, 4));
    g.setIndex(new BufferAttribute(data.index, 1));
    const mesh = new SkinnedMesh(g, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(this.skeleton, new Matrix4());
    if (this.mesh) {
      this.group.remove(this.mesh, this.ghost!, ...this.outline.map((o) => o.mesh!));
      this.mesh.geometry.dispose();
    }
    this.mesh = mesh;
    // the same geometry and skeleton, drawn for other purposes
    const again = (material: MeshBasicMaterial, order: number) => {
      const m = new SkinnedMesh(g, material);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      m.bind(this.skeleton, new Matrix4());
      return m;
    };
    this.ghost = again(this.ghostMaterial, 2);
    for (const o of this.outline) o.mesh = again(o.material, 1);
    this.group.add(mesh, this.ghost, ...this.outline.map((o) => o.mesh!));
    this.extras();
    this.sync();
  }

  /** Push the solved transforms into the three.js bones. */
  sync() {
    const s = this.solved;
    for (let i = 0; i < BONES.length; i++) {
      this.bones[i].position.copy(s.pos[i]);
      this.bones[i].quaternion.copy(s.quat[i]);
    }
    SKIN_HELPERS.forEach((h, i) => {
      const bone = this.bones[BONES.length + i];
      bone.position.copy(s.pos[BONE_INDEX[h.at]]);
      // a hip has to be halved the long way round (see halfTurn); a hinge never turns far enough to need it
      if (h.between[0] === 'pelvis') halfTurn(s.quat[BONE_INDEX.pelvis], s.quat[BONE_INDEX[h.between[1]]], bone.quaternion);
      else bone.quaternion.copy(s.quat[BONE_INDEX[h.between[0]]]).slerp(s.quat[BONE_INDEX[h.between[1]]], 0.5);
    });
    this.group.updateMatrixWorld(true);
    this.anatomy?.update(s);
    // 0 for a straight joint, 1 when the two bones are folded together (rest bones: arms along ±45°, legs down)
    const at = (b: string) => s.pos[BONE_INDEX[b]];
    const bend = (a: string, j: string, e: string) => Math.min(1, Math.max(0, tmpA.subVectors(at(j), at(a)).angleTo(tmpB.subVectors(at(e), at(j))) / 2.3));
    const hip = (x: string) => Math.min(1, Math.max(0, tmpA.subVectors(at('pelvis'), at('spine2')).angleTo(tmpB.subVectors(at('shin' + x), at('thigh' + x))) / 1.9));
    this.uniforms.uBend.value.set(bend('upperArmL', 'forearmL', 'handL'), bend('upperArmR', 'forearmR', 'handR'), bend('thighL', 'shinL', 'footL'), bend('thighR', 'shinR', 'footR'));
    this.uniforms.uBendHip.value.set(hip('L'), hip('R'));
  }

  /** the outline's colour, the size of the drawing buffer it is drawn into, and its pixel ratio */
  setMarking(color: string, width: number, height: number, pixelRatio: number) {
    this.outline[0].material.color.set(color);
    this.outline[0].uniforms.uRes.value.set(width, height);
    for (const o of this.outline) o.uniforms.uPx.value = o.width * pixelRatio;
  }

  /** which of the extra drawings are needed now */
  private extras() {
    if (!this.mesh) return;
    const hi = this.uniforms.uHi.value;
    let marked = false;
    for (let i = 0; i < hi.length; i++) if (hi[i] >= 0.5) { marked = true; break; }
    for (const o of this.outline) if (o.mesh) o.mesh.visible = o.uniforms.uAll.value ? this.visual === 'technical' : marked;
    const faint = this.material.transparent;
    this.mesh.renderOrder = faint ? 3 : 0;
    this.mesh.castShadow = !faint;
    if (this.ghost) this.ghost.visible = faint;
    // Looked through, the outline has to wait for that depth (order 2), or its far side fills the whole body.
    for (const o of this.outline) {
      if (o.material.transparent !== faint) { o.material.transparent = faint; o.material.needsUpdate = true; }
      if (o.mesh) o.mesh.renderOrder = faint ? 2.5 : 1;
    }
  }

  setHighlight(parts: string[] | undefined) {
    this.hiTarget.fill(0);
    for (const p of parts ?? []) for (const b of LIMB_GROUPS[p] ?? [p]) if (BONE_INDEX[b] !== undefined) this.hiTarget[BONE_INDEX[b]] = 1;
    SKIN_HELPERS.forEach((h, i) => { this.hiTarget[BONES.length + i] = (this.hiTarget[BONE_INDEX[h.between[0]]] + this.hiTarget[BONE_INDEX[h.between[1]]]) / 2; });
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
    return this.settle(k) || moving;
  }

  /** move the drawn opacity `k` of the way to what is wanted; the anatomy view is see-through to begin with */
  private settle(k: number): boolean {
    let moving = false;
    const to = this.opacity * (this.visual === 'anatomy' ? ANATOMY_SKIN : 1);
    const mo = this.material.opacity;
    if (Math.abs(mo - to) > 0.004 && k < 1) {
      this.material.opacity = mo + (to - mo) * k;
      moving = true;
    } else this.material.opacity = to;
    const transparent = this.material.opacity < 0.995;
    if (transparent !== this.material.transparent) {
      this.material.transparent = transparent;
      this.material.depthWrite = !transparent;
      this.material.needsUpdate = true;
    }
    this.extras();
    return moving;
  }

  setFaded(f: boolean) {
    this.fadeTo(f ? SEE_THROUGH : 1);
  }

  /** ease to this opacity (1 = solid) */
  fadeTo(opacity: number) {
    this.opacity = opacity;
  }

  get fade(): number {
    return this.opacity;
  }

  bonePos(bone: string, out = new Vector3()): Vector3 {
    return out.copy(this.solved.pos[BONE_INDEX[bone]]);
  }

  dispose() {
    this.token++;
    this.mesh?.geometry.dispose();
    this.dropAnatomy();
    this.material.dispose();
    this.ghostMaterial.dispose();
    for (const o of this.outline) o.material.dispose();
  }
}
