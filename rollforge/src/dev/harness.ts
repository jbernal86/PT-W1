// Bare engine harness used by automated screenshot checks (scripts/shots.mjs, scripts/anim-sheets.mjs). Not part of the app UI.
//   /lab.html?demo=tech-americana-mount&t=4.2&cam=grip          one still
//   &mode=technical|anatomy and &look=nogi                      another way of drawing, the owner's kit
//   /lab.html?diag=1                                             developer diagnostics with a panel (skeleton, joint angles,
//                                                                contacts, collisions, frame stepping, invalid joints in red)
import { Vector3 } from 'three';
import { Stage } from '../engine/stage';
import { ALL_DEMOS, AVATAR_IDLE } from '../demos';
import { stepAt, type CameraPreset, type TechniqueDemo } from '../engine/demo';
import { focusView } from './gripView';
import { LOOK_A, LOOK_B, VISUAL_MODES, type VisualMode } from '../engine/looks';
import { MOTION_LIMITS } from '../engine/validate';
import type { EnvironmentId } from '../engine/environments';
import { Diagnostics, LAYERS, type Layer } from './diagnostics';

export type View = CameraPreset | 'diag' | 'diag2' | 'attacker' | 'defender' | 'grip' | `dir:${string}`;

const q = new URLSearchParams(location.search);
const host = document.getElementById('stage')!;
const nogi = q.get('look') === 'nogi';
const stage = new Stage(host, {
  quality: (q.get('q') as 'low' | 'medium' | 'high') ?? 'high',
  environment: (q.get('env') as EnvironmentId) ?? 'forge',
  visual: VISUAL_MODES.find((m) => m === (q.get('mode') as VisualMode)),
  // the owner's set-up: long-sleeve no-gi in dark colours against a partner in a blue gi
  ...(nogi && { lookA: { ...LOOK_A, outfit: { attire: 'nogi' as const, sleeves: 'long' as const, bottoms: 'spats' as const, hair: 'none' as const }, top: '#16171a', bottom: '#c4202c', belt: 'white' as const, stripes: 0 }, lookB: LOOK_B }),
});
const diagnostics = new Diagnostics(stage, host);

/** hands the current step is about: its grips, or else every hand near a hand of the attacker */
function focusPoints(): Vector3[] {
  const d = stage.demo!, step = d.steps[stepAt(d, stage.time)];
  const hand = (who: 'A' | 'B', side: 'L' | 'R') => { const a = who === 'A' ? stage.A : stage.B; return a.bonePos('fingerA' + side).lerp(a.bonePos('hand' + side), 0.45); };
  const flip = (s: 'L' | 'R') => (stage.mirror ? (s === 'L' ? 'R' : 'L') : s);
  const grips = (step?.grips ?? []).map((g) => hand(g.who, flip(g.hand)));
  if (grips.length) return grips;
  return [hand('A', 'L'), hand('A', 'R')];
}

function setView(view: View) {
  if (view === 'grip') {
    const v = focusView(stage.demo!.solo ? [stage.A.solved] : [stage.A.solved, stage.B.solved], focusPoints(), { distance: 0.95 });
    stage.controls.minDistance = 0.3;
    stage.setCameraPose(v.pos.toArray() as [number, number, number], v.target.toArray() as [number, number, number]);
    return;
  }
  if (view === 'diag2') {
    const { pos, target } = stage.cameraFor('iso');
    stage.setCameraPose([2 * target.x - pos.x, pos.y, pos.z], target.toArray() as [number, number, number]);
    return;
  }
  if (view.startsWith('dir:')) {
    // any direction: `dir:-0.6,0.7,-0.3` (or with / in a list of views) looks at the hands of the step from there
    const dir = new Vector3(...(view.slice(4).split(/[,\/]/).map(Number) as [number, number, number])).normalize();
    const at = focusPoints().reduce((a, p) => a.add(p), new Vector3()).divideScalar(focusPoints().length);
    stage.controls.minDistance = 0.3;
    stage.setCameraPose(at.clone().addScaledVector(dir, Number(q.get('dist') ?? 1.6)).toArray() as [number, number, number], at.toArray() as [number, number, number]);
    return;
  }
  stage.setCamera(view === 'diag' ? 'iso' : view === 'attacker' ? 'povA' : view === 'defender' ? 'povB' : (view as CameraPreset), false);
}

const api = {
  stage,
  diagnostics,
  demos: ALL_DEMOS,
  ready: stage.ready,
  /** `id` of a demo, or a demo object (a pose being fitted, not yet in the app) */
  async show(id: string | TechniqueDemo, t = 0, cam: View = 'iso', mirror = false) {
    await stage.ready;
    const d = typeof id === 'string' ? [...ALL_DEMOS, AVATAR_IDLE].find((x) => x.id === id)! : id;
    if (stage.demo !== d) stage.loadDemo(d, { camera: false });
    stage.mirror = mirror;
    await stage.plan();
    stage.seek(t);
    stage.refreshVisuals();
    setView(cam);
    diagnostics.update();
    stage.renderNow();
    return stage.issues;
  },
};
(window as unknown as { RF: typeof api }).RF = api;

// ---------------------------------------------------------------------------------------------
// the diagnostic panel

function panel() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:42%;overflow:auto;background:rgba(10,12,16,.92);color:#dfe4ec;font:12px/1.5 monospace;padding:8px;z-index:5';
  box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
    <select id="d-demo"></select>
    <select id="d-view">${['iso', 'diag2', 'front', 'back', 'left', 'right', 'top', 'low', 'attacker', 'defender', 'grip'].map((v) => `<option>${v}</option>`).join('')}</select>
    <label><input type="checkbox" id="d-mirror">mirror</label>
    <button id="d-prev">◀ frame</button><button id="d-play">play</button><button id="d-next">frame ▶</button>
    <input type="range" id="d-time" min="0" step="0.0333" style="flex:1;min-width:120px"><span id="d-t"></span>
  </div>
  <div id="d-layers" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">${LAYERS.map((l) => `<label><input type="checkbox" data-l="${l}">${l}</label>`).join('')}</div>
  <div id="d-step" style="margin-top:4px;color:#9aa4b5"></div>
  <div id="d-issues" style="margin-top:4px"></div>`;
  document.body.appendChild(box);
  const el = <T extends HTMLElement>(id: string) => box.querySelector('#' + id) as T;
  const demo = el<HTMLSelectElement>('d-demo'), view = el<HTMLSelectElement>('d-view'), time = el<HTMLInputElement>('d-time'), mirror = el<HTMLInputElement>('d-mirror');
  demo.innerHTML = ALL_DEMOS.map((d) => `<option value="${d.id}">${d.id}</option>`).join('');
  demo.value = q.get('demo') ?? 'tech-americana-mount';
  view.value = q.get('cam') ?? 'iso';
  const layers = (q.get('layers') ?? 'skeleton,invalid,ground').split(',') as Layer[];
  for (const c of box.querySelectorAll<HTMLInputElement>('[data-l]')) {
    c.checked = layers.includes(c.dataset.l as Layer);
    c.onchange = () => { diagnostics.set(c.dataset.l as Layer, c.checked); stage.invalidate(); };
    if (c.checked) diagnostics.set(c.dataset.l as Layer, true);
  }
  const refresh = () => {
    const d = stage.demo!;
    time.max = String(d.keys[d.keys.length - 1].t);
    time.value = String(stage.time);
    el('d-t').textContent = `${stage.time.toFixed(2)} s · frame ${Math.round(stage.time * 30)}`;
    const s = d.steps[stepAt(d, stage.time)];
    el('d-step').textContent = `${s.title} — ${s.cue}`;
    el('d-issues').innerHTML = diagnostics.issues.length
      ? diagnostics.issues.map((i) => `<a href="#" data-t="${i.t}" style="display:inline-block;margin-right:10px;color:${i.amount >= MOTION_ERROR(i.kind) ? '#ff6b6b' : '#ffb020'}">${i.t.toFixed(2)}s ${i.kind} ${i.who} ${i.part} ${i.amount.toFixed(3)}</a>`).join('')
      : '<span style="color:#35ff9a">no notes from the checks</span>';
    for (const a of el('d-issues').querySelectorAll<HTMLAnchorElement>('a')) a.onclick = (e) => { e.preventDefault(); go(Number(a.dataset.t)); };
  };
  const go = (t: number) => { stage.pause(); stage.seek(t); diagnostics.update(); refresh(); };
  const load = async () => {
    await api.show(demo.value, 0, view.value as View, mirror.checked);
    diagnostics.issues = [];
    refresh();
    await diagnostics.check();
    refresh();
  };
  demo.onchange = load;
  mirror.onchange = load;
  view.onchange = () => { setView(view.value as View); stage.invalidate(); };
  time.oninput = () => go(Number(time.value));
  el('d-prev').onclick = () => go(stage.time - 1 / 30);
  el('d-next').onclick = () => go(stage.time + 1 / 30);
  el('d-play').onclick = () => stage.toggle();
  stage.onChange = () => { if (stage.playing) { diagnostics.update(); refresh(); } };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(stage.time - 1 / 30);
    else if (e.key === 'ArrowRight') go(stage.time + 1 / 30);
    else if (e.key === ' ') { e.preventDefault(); stage.toggle(); }
  });
  void load().then(() => { if (q.get('t')) go(Number(q.get('t'))); });
}
const MOTION_ERROR = (k: keyof typeof MOTION_LIMITS) => MOTION_LIMITS[k][1];

if (q.get('diag')) panel();
else {
  const first = q.get('demo');
  if (first) api.show(first, Number(q.get('t') ?? 0), (q.get('cam') as View) ?? 'iso');
}
