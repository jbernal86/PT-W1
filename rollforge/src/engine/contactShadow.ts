// Soft contact shadows: one small dark blob on the mat under each body part that is close to it.
// The key light's shadow map gives the cast shadow; these ground the figures where they actually touch the mat
// (feet, knees, hips, shoulders), which a single soft shadow map cannot do. One instanced draw call, no extra pass.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type Vector3 } from 'three';
import { BONE_INDEX } from './skeleton';

/** [bone, second bone to average with ('' = none), blob radius at contact (m), darkness] */
const SPOTS: [string, string, number, number][] = [
  ['pelvis', '', 0.24, 0.5], ['spine1', 'spine2', 0.25, 0.46], ['spine2', 'neck', 0.22, 0.4], ['head', '', 0.15, 0.42],
  ['thighL', 'shinL', 0.14, 0.36], ['thighR', 'shinR', 0.14, 0.36], ['shinL', '', 0.11, 0.44], ['shinR', '', 0.11, 0.44],
  ['shinL', 'footL', 0.1, 0.34], ['shinR', 'footR', 0.1, 0.34], ['footL', 'toeL', 0.12, 0.6], ['footR', 'toeR', 0.12, 0.6],
  ['forearmL', '', 0.09, 0.36], ['forearmR', '', 0.09, 0.36], ['handL', '', 0.085, 0.4], ['handR', '', 0.085, 0.4],
];

/** How far above the mat a part still darkens it. */
const REACH = 0.34;

export class ContactShadows {
  readonly mesh: InstancedMesh;
  private strength: InstancedBufferAttribute;
  private m = new Matrix4();

  constructor(athletes = 2) {
    const geo = new PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    const n = SPOTS.length * athletes;
    this.strength = new InstancedBufferAttribute(new Float32Array(n), 1);
    this.strength.setUsage(DynamicDrawUsage);
    geo.setAttribute('aO', this.strength);
    // plain attribute so the geometry is valid if instancing is unavailable
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new BufferAttribute(new Float32Array(8), 2));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uDark: { value: 1 } },
      vertexShader: `attribute float aO; varying vec2 vUv; varying float vO;
void main() { vUv = uv * 2.0 - 1.0; vO = aO; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uDark; varying vec2 vUv; varying float vO;
void main() { float r = length(vUv); float a = 1.0 - smoothstep(0.0, 1.0, r); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vO * uDark); }`,
    });
    this.mesh = new InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
  }

  /** Overall darkness (bright environments want a lighter touch). */
  setDarkness(v: number) { (this.mesh.material as ShaderMaterial).uniforms.uDark.value = v; }

  /** `bodies`: solved joint positions per athlete (null = hidden), `scales`: their rig scale. */
  update(bodies: (Vector3[] | null)[], scales: number[]) {
    let i = 0;
    const o = this.strength.array as Float32Array;
    for (let a = 0; a < bodies.length; a++) {
      const pos = bodies[a], s = scales[a] ?? 1;
      for (const [b1, b2, radius, dark] of SPOTS) {
        let x = 0, y = 1e3, z = 0;
        if (pos) {
          const p = pos[BONE_INDEX[b1]];
          x = p.x; y = p.y; z = p.z;
          if (b2) { const q = pos[BONE_INDEX[b2]]; x = (x + q.x) / 2; y = (y + q.y) / 2; z = (z + q.z) / 2; }
        }
        // joints sit inside the limb: the surface is roughly `radius * 0.45` below them
        const h = Math.max(0, y - radius * 0.45 * s);
        const k = Math.max(0, 1 - h / REACH);
        const r = (radius * s) * (1 + (h / REACH) * 0.9);
        this.m.makeScale(r, 1, r);
        this.m.setPosition(x, 0.0035, z);
        this.mesh.setMatrixAt(i, this.m);
        o[i] = k * k * dark;
        i++;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.strength.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
