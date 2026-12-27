// Draggable IK handles drawn over the 3D viewport: the selected athlete's four limb targets and root,
// plus a small marker on the other athlete so it can be selected by tapping.
// A drag moves the target in the camera-facing plane through the handle and writes the result back in the
// target's own anchor space (world, self:<anchor> or opp:<anchor>).
import { useEffect, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { samplePose } from '../../engine/demo';
import { targetWorld, type AthleteId, type PairPose } from '../../engine/pose';
import { BONE_INDEX } from '../../engine/skeleton';
import { LIMB_PARTS, frameOf, isLimb, retarget, setLimbTarget, setRootTarget, type EditorPart, type LimbPart } from '../../logic/editorState';
import { useLatest } from './controls';
import type { Ed } from './types';

const HANDLE_LABEL: Record<'root' | LimbPart, string> = { root: 'Root', armL: 'L hand', armR: 'R hand', legL: 'L foot', legR: 'R foot' };
const HANDLE_SHORT: Record<'root' | LimbPart, string> = { root: '', armL: 'L', armR: 'R', legL: 'L', legR: 'R' };
type HandlePart = 'root' | LimbPart;
const PARTS: HandlePart[] = ['root', ...LIMB_PARTS];

let gestureSeq = 0;

export function Handles({ ed }: { ed: Ed }) {
  const { stage } = ed;
  const live = useLatest(ed);
  const els = useRef(new Map<string, HTMLButtonElement>());
  const drag = useRef<{ part: HandlePart; who: AthleteId; plane: Plane; dx: number; dy: number; tag: string; moved: boolean } | null>(null);

  const poseNow = (e: Ed): PairPose => (e.keyIndex >= 0 ? e.demo.keys[e.keyIndex].pose : samplePose(e.demo, e.time));

  // World position of a handle, read from the stage's last solve.
  const worldOf = (e: Ed, who: AthleteId, part: HandlePart, out: Vector3): Vector3 => {
    const st = e.stage!;
    const self = who === 'A' ? st.A.solved : st.B.solved, opp = who === 'A' ? st.B.solved : st.A.solved;
    if (part === 'root') return out.copy(self.pos[BONE_INDEX.pelvis]);
    return targetWorld(poseNow(e)[who][part].t, self, opp, out);
  };

  // Reposition the handle elements whenever the stage renders (camera move, pose change, playback).
  useEffect(() => {
    if (!stage) return;
    const tmp = new Vector3();
    const update = () => {
      const e = live.current;
      const host = stage.renderer.domElement.parentElement;
      const w = host?.clientWidth ?? 0, h = host?.clientHeight ?? 0;
      for (const [key, el] of els.current) {
        const [who, part] = key.split(':') as [AthleteId, HandlePart];
        if (e.playing || (who === 'B' && e.demo.solo)) { el.style.display = 'none'; continue; }
        const p = stage.project(worldOf(e, who, part, tmp));
        const inside = p.visible && p.x > -20 && p.y > -20 && p.x < w + 20 && p.y < h + 20;
        el.style.display = inside ? '' : 'none';
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      }
    };
    const prev = stage.onFrame;
    stage.onFrame = () => { prev?.(); update(); };
    update();
    stage.invalidate();
    return () => { stage.onFrame = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);
  // selection / solo / playing changes alter which handles exist: redraw
  useEffect(() => { stage?.invalidate(); }, [stage, ed.who, ed.part, ed.playing, ed.keyIndex, ed.demo.solo]);

  const ray = useRef(new Raycaster());
  const ndc = useRef(new Vector2());

  const onDown = (who: AthleteId, part: HandlePart) => (ev: React.PointerEvent<HTMLButtonElement>) => {
    const e = live.current;
    if (!e.stage || ev.button > 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    e.select(who, part);
    if (e.keyIndex < 0 || e.playing) return; // between keys: selecting only
    const st = e.stage;
    const world = worldOf(e, who, part, new Vector3());
    const normal = st.camera.getWorldDirection(new Vector3());
    const plane = new Plane().setFromNormalAndCoplanarPoint(normal, world);
    const rect = st.renderer.domElement.getBoundingClientRect();
    const pr = st.project(world);
    drag.current = { part, who, plane, dx: ev.clientX - rect.left - pr.x, dy: ev.clientY - rect.top - pr.y, tag: `drag:${++gestureSeq}`, moved: false };
    st.controls.enabled = false;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    ev.currentTarget.dataset.dragging = 'true';
  };

  const onMove = (ev: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const e = live.current;
    if (!d || !e.stage || e.keyIndex < 0) return;
    const st = e.stage;
    const rect = st.renderer.domElement.getBoundingClientRect();
    const x = ev.clientX - rect.left - d.dx, y = ev.clientY - rect.top - d.dy;
    ndc.current.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    ray.current.setFromCamera(ndc.current, st.camera);
    const hit = ray.current.ray.intersectPlane(d.plane, new Vector3());
    if (!hit) return;
    d.moved = true;
    const self = d.who === 'A' ? st.A.solved : st.B.solved, opp = d.who === 'A' ? st.B.solved : st.A.solved;
    const world: [number, number, number] = [hit.x, hit.y, hit.z];
    const k = e.keyIndex;
    if (d.part === 'root') {
      const root = e.demo.keys[k].pose[d.who].root;
      const t = retarget({ a: root.a, p: root.p }, world, frameOf(root.a, self, opp), self.rig.s);
      e.apply((demo) => setRootTarget(demo, k, d.who, t), d.tag);
    } else {
      const part = d.part;
      const cur = e.demo.keys[k].pose[d.who][part].t;
      const t = retarget(cur, world, frameOf(cur.a, self, opp), self.rig.s);
      e.apply((demo) => setLimbTarget(demo, k, d.who, part, t), d.tag);
    }
  };

  const onUp = (ev: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const e = live.current;
    if (e.stage) e.stage.controls.enabled = true;
    try { ev.currentTarget.releasePointerCapture(ev.pointerId); } catch { /* already released */ }
    delete ev.currentTarget.dataset.dragging;
    e.seal();
  };
  // never leave the orbit controls disabled if the component goes away mid-drag
  useEffect(() => () => { if (drag.current && stage) stage.controls.enabled = true; }, [stage]);

  if (!stage) return null;
  const other: AthleteId = ed.who === 'A' ? 'B' : 'A';
  const editable = ed.keyIndex >= 0 && !ed.playing;
  const reach = (part: HandlePart) => ed.issues.find((i) => i.athlete === ed.who && i.part === part && i.kind === 'reach');

  const reg = (key: string) => (el: HTMLButtonElement | null) => {
    if (el) els.current.set(key, el);
    else els.current.delete(key);
  };

  return (
    <div className="ed-handles" aria-label="Pose handles">
      {!ed.demo.solo || other === 'A' ? (
        <button key={`${other}:root`} ref={reg(`${other}:root`)} type="button" className="ed-handle other" data-handle={`${other}:root`}
          aria-label={`Select athlete ${other}`} title={`Select athlete ${other}`} onClick={() => ed.select(other, 'root')}>
          <i>{other}</i>
        </button>
      ) : null}
      {PARTS.map((part) => {
        const issue = isLimb(part as EditorPart) ? reach(part) : undefined;
        const cls = `ed-handle ${part === 'root' ? 'root' : part.startsWith('arm') ? 'arm' : 'leg'}${ed.part === part ? ' on' : ''}${issue ? ' bad' : ''}${editable ? '' : ' locked'}`;
        return (
          <button key={`${ed.who}:${part}`} ref={reg(`${ed.who}:${part}`)} type="button" className={cls} data-handle={`${ed.who}:${part}`}
            aria-label={`${HANDLE_LABEL[part]} of athlete ${ed.who}${issue ? ` — ${Math.round(issue.amount * 100)} cm out of reach` : ''}`}
            aria-pressed={ed.part === part} title={editable ? `${HANDLE_LABEL[part]} — drag to move` : `${HANDLE_LABEL[part]} — go to a keyframe to move it`}
            onPointerDown={onDown(ed.who, part)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); ed.select(ed.who, part); } }}>
            <i>{part === 'root' ? ed.who : HANDLE_SHORT[part]}</i>
          </button>
        );
      })}
    </div>
  );
}
