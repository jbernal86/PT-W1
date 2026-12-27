// Pose tab: athlete + part selector and exact numeric controls for the selected part of the key under the playhead.
// Grips are authored here: anchoring a hand target to `opp:sleeveR` IS the sleeve grip.
import { useState } from 'react';
import { Vector3 } from 'three';
import { samplePose } from '../../engine/demo';
import { targetWorld, type ArmPose, type AthleteId, type AthletePose, type LegPose, type Target } from '../../engine/pose';
import type { V3 } from '../../engine/skeleton';
import { BONE_INDEX } from '../../engine/skeleton';
import { db, kvSet, localIso, uid, useLive } from '../../data/db';
import {
  EDITOR_PARTS, FOOT_MODES, HAND_SHAPES, PART_LABEL, POSE_LIBRARY_KEY,
  addSavedPose, bakePose, defaultPole, frameOf, isArm, isLeg, isLimb, isWorldAnchor, patchArm, patchHead, patchLeg, patchRoot, patchSpine, readPoseLibrary, reanchor, removeSavedPose,
  setKeyPose, setLimbTarget, setRootTarget,
  type EditorPart, type LimbPart, type SavedPose,
} from '../../logic/editorState';
import { ITrash, IWarn } from '../../ui/icons';
import { Seg, useToast } from '../../ui/kit';
import { AnchorSelect, Group, Num, Sel, Toggle, Vec } from './controls';
import { KeyTools, fmtT } from './Timeline';
import type { Ed } from './types';

const PALM_PRESETS: { id: string; label: string; v: V3 | undefined }[] = [
  { id: 'none', label: 'Natural', v: undefined },
  { id: 'down', label: 'Down', v: [0, -1, 0] },
  { id: 'up', label: 'Up', v: [0, 1, 0] },
  { id: 'fwd', label: '+Z', v: [0, 0, 1] },
  { id: 'back', label: '−Z', v: [0, 0, -1] },
  { id: 'posx', label: '+X', v: [1, 0, 0] },
  { id: 'negx', label: '−X', v: [-1, 0, 0] },
];
const same = (a: V3 | undefined, b: V3 | undefined) => (!a && !b) || (!!a && !!b && a.every((x, i) => Math.abs(x - b[i]) < 1e-6));

export function PoseInspector({ ed, mobile }: { ed: Ed; mobile: boolean }) {
  const { demo, who, part, keyIndex } = ed;
  const editable = keyIndex >= 0;
  const k = editable ? keyIndex : ed.selKey;
  // while between keys the controls show the interpolated values, read-only
  const athlete: AthletePose = editable ? demo.keys[keyIndex].pose[who] : samplePose(demo, ed.time)[who];
  const tag = (path: string) => `k${k}:${who}:${part}:${path}`;
  const dis = !editable;
  const roleOf = (w: AthleteId) => (w === 'A' ? demo.roles.A : demo.roles.B) || (w === 'A' ? 'Athlete one' : 'Athlete two');

  return (
    <div className="ed-pane" data-pane="pose">
      {mobile && <KeyTools ed={ed} compact />}
      <div className="ed-sel">
        <Seg<AthleteId> label="Athlete" small value={who} onChange={(w) => ed.select(w)} options={demo.solo ? [{ value: 'A', label: 'A' }] : [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} />
        <span className="tiny dim ed-role" title={roleOf(who)}>{roleOf(who)}</span>
      </div>
      <div className="ed-parts" role="group" aria-label="Body part">
        {EDITOR_PARTS.map((p) => {
          const bad = isLimb(p) && ed.issues.some((i) => i.athlete === who && i.part === p);
          return <button key={p} type="button" className={`chip ed-chip${bad ? ' bad' : ''}`} aria-pressed={part === p} data-part={p} onClick={() => ed.select(who, p)}>{PART_LABEL[p]}</button>;
        })}
      </div>

      {!editable && (
        <div className="note warn" data-note="between-keys">
          <IWarn size={18} />
          <div>
            <b>{ed.playing ? 'Playing.' : `Between keyframes at ${fmtT(ed.time)} s.`}</b> Poses are edited on keyframes. The values below are the interpolated pose.
            {!ed.playing && (
              <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
                <button className="btn sm" onClick={ed.addKeyHere}>Add key here</button>
                <button className="btn sm ghost" onClick={() => ed.selectKey(ed.selKey)}>Go to key {ed.selKey + 1}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {part === 'root' && <RootControls ed={ed} a={athlete} k={k} dis={dis} tag={tag} />}
      {part === 'spine' && (
        <Group title="Spine — degrees over the whole spine">
          <Vec name="spine" value={athlete.spine ?? [0, 0, 0]} names={['Flex', 'Side', 'Twist']} min={-90} max={90} step={1} decimals={1} unit="°" disabled={dis}
            onChange={(v, i) => ed.apply((d) => patchSpine(d, k, who, v), tag('spine.' + i))} onCommit={ed.seal} />
        </Group>
      )}
      {part === 'head' && (
        <Group title="Head — degrees relative to the chest">
          <Vec name="head" value={athlete.head ?? [0, 0, 0]} names={['Pitch', 'Yaw', 'Roll']} min={-80} max={80} step={1} decimals={1} unit="°" disabled={dis}
            onChange={(v, i) => ed.apply((d) => patchHead(d, k, who, v), tag('head.' + i))} onCommit={ed.seal} />
        </Group>
      )}
      {isLimb(part) && <LimbControls ed={ed} a={athlete} k={k} dis={dis} tag={tag} part={part} />}

      <PoseLibrary ed={ed} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------------

interface PartProps { ed: Ed; a: AthletePose; k: number; dis: boolean; tag: (path: string) => string }

/** World position of a target on the stage right now (null before the stage exists). */
function worldOfTarget(ed: Ed, t: Target): V3 | null {
  const st = ed.stage;
  if (!st) return null;
  const self = ed.who === 'A' ? st.A.solved : st.B.solved, opp = ed.who === 'A' ? st.B.solved : st.A.solved;
  const w = targetWorld(t, self, opp, new Vector3());
  return [w.x, w.y, w.z];
}

function RootControls({ ed, a, k, dis, tag }: PartProps) {
  const { who } = ed;
  const root = a.root;
  const other = ed.demo.keys[k]?.pose[who === 'A' ? 'B' : 'A'];
  // both roots anchored to each other cannot be solved
  const oppAnchored = !!other && !isWorldAnchor(other.root.a);
  const setAnchor = (anchor: string | undefined) => {
    const st = ed.stage;
    if (!st) { ed.apply((d) => patchRoot(d, k, who, { a: anchor })); return; }
    const self = who === 'A' ? st.A.solved : st.B.solved, opp = who === 'A' ? st.B.solved : st.A.solved;
    const pel = self.pos[BONE_INDEX.pelvis];
    const t = reanchor([pel.x, pel.y, pel.z], anchor, frameOf(anchor, self, opp), self.rig.s);
    ed.apply((d) => setRootTarget(d, k, who, t));
    ed.seal();
  };
  const world = isWorldAnchor(root.a);
  return (
    <>
      <Group title="Root (pelvis) position">
        <AnchorSelect name="root.a" label="Anchor" value={root.a} allowSelf={false} disabled={dis || (oppAnchored && world)} onChange={setAnchor} />
        {oppAnchored && world && <p className="tiny dim">The other athlete’s root is anchored to this body, so this root stays in mat space.</p>}
        <Vec name="root.p" value={root.p} min={world ? -3 : -1.2} max={world ? 3 : 1.2} step={0.005} decimals={3} unit="m" disabled={dis}
          onChange={(v, i) => ed.apply((d) => patchRoot(d, k, who, { p: v }), tag('root.p.' + i))} onCommit={ed.seal} />
        <p className="tiny dim">{world ? 'Metres on the mat: X to the athlete-A left, Y up, Z forward.' : `Offset from ${root.a}, in that body’s frame.`}</p>
      </Group>
      <Group title="Root orientation">
        <Vec name="root.r" value={root.r} names={['Yaw', 'Pitch', 'Roll']} min={-180} max={180} step={1} decimals={1} unit="°" disabled={dis}
          onChange={(v, i) => ed.apply((d) => patchRoot(d, k, who, { r: v }), tag('root.r.' + i))} onCommit={ed.seal} />
        <Num name="root.spin" label="Spin" value={root.spin ?? 0} min={-180} max={180} step={1} decimals={1} unit="°" disabled={dis}
          onChange={(v) => ed.apply((d) => patchRoot(d, k, who, { spin: v }), tag('root.spin'))} onCommit={ed.seal} />
        <p className="tiny dim">Spin rolls the body about its long axis: supine (pitch −90) plus spin 90 is lying on the left side.</p>
      </Group>
    </>
  );
}

function LimbControls({ ed, a, k, dis, tag, part }: PartProps & { part: LimbPart }) {
  const { who } = ed;
  const limb = a[part];
  const arm = isArm(part) ? (limb as ArmPose) : null;
  const leg = isLeg(part) ? (limb as LegPose) : null;
  const t = limb.t;
  const world = isWorldAnchor(t.a);
  const issue = ed.issues.find((i) => i.athlete === who && i.part === part);
  const patch = (p: Partial<ArmPose> & Partial<LegPose>, path?: string) =>
    ed.apply((d) => (isArm(part) ? patchArm(d, k, who, part, p as Partial<ArmPose>) : patchLeg(d, k, who, part, p as Partial<LegPose>)), path ? tag(path) : undefined);
  const once = (p: Partial<ArmPose> & Partial<LegPose>) => { patch(p); ed.seal(); };

  const setAnchor = (anchor: string | undefined) => {
    const st = ed.stage;
    const w = worldOfTarget(ed, t);
    if (!st || !w) { once({ t: isWorldAnchor(anchor) ? { p: t.p } : { a: anchor, p: t.p } }); return; }
    const self = who === 'A' ? st.A.solved : st.B.solved, opp = who === 'A' ? st.B.solved : st.A.solved;
    const nt = reanchor(w, anchor, frameOf(anchor, self, opp), self.rig.s);
    ed.apply((d) => setLimbTarget(d, k, who, part, nt));
    ed.seal();
  };
  const customPole = !!limb.pole || !!limb.bend;
  const pole = limb.pole ?? defaultPole(part);

  return (
    <>
      <Group title={`${isArm(part) ? 'Hand' : 'Foot'} target`} aside={
        <span className={`tag ${issue ? 'red' : 'ok'}`} data-readout="reach" title="Live reach check for this limb at the playhead">
          {issue ? `${Math.round(issue.amount * 100)} cm short` : 'In reach'}
        </span>
      }>
        <AnchorSelect name="t.a" label="Anchor" value={t.a} disabled={dis} onChange={setAnchor} />
        <Vec name="t.p" value={t.p} min={world ? -3 : -1} max={world ? 3 : 1} step={0.005} decimals={3} unit="m" disabled={dis}
          onChange={(v, i) => patch({ t: world ? { p: v } : { a: t.a, p: v } }, 't.p.' + i)} onCommit={ed.seal} />
        <p className="tiny dim">
          {world ? 'Mat space. A planted foot or posted hand stays put while the body moves.' : isArm(part)
            ? `Attached to ${t.a}${t.a?.startsWith('opp:') ? ': this is the grip' : ''}. The offset is in that body part’s frame. Changing the anchor keeps the hand where it is.`
            : `Attached to ${t.a}. The offset is in that body part’s frame. Changing the anchor keeps the foot where it is.`}
        </p>
      </Group>

      <Group title={isArm(part) ? 'Elbow direction (pole)' : 'Knee direction (pole)'} aside={
        <Toggle name="pole.custom" on={customPole} disabled={dis} onChange={(v) => once({ bend: undefined, pole: v ? defaultPole(part) : undefined, poleWorld: v ? limb.poleWorld : undefined })}>Custom</Toggle>
      }>
        {customPole ? (
          <>
            <Vec name="pole" value={pole} min={-1} max={1} step={0.05} decimals={2} disabled={dis} onChange={(v, i) => patch({ bend: undefined, pole: v }, 'pole.' + i)} onCommit={ed.seal} />
            <div className="row wrap" style={{ gap: 6 }}>
              <Toggle name="poleWorld" on={!!limb.poleWorld} disabled={dis} onChange={(v) => once({ poleWorld: v || undefined })}>World space</Toggle>
              <span className="tiny dim">{limb.poleWorld ? 'Hint is a mat-space direction.' : `Hint is in ${isArm(part) ? 'chest' : 'pelvis'} space.`}</span>
            </div>
          </>
        ) : <p className="tiny dim">Using the solver default ({pole.join(', ')} in {isArm(part) ? 'chest' : 'pelvis'} space).</p>}
      </Group>

      {arm && (
        <>
          <Group title="Hand">
            <Sel name="hand" label="Shape" value={arm.hand ?? 'relaxed'} disabled={dis} options={HAND_SHAPES.map((h) => ({ value: h, label: h }))} onChange={(h) => once({ hand: h })} />
            <div className="ed-row">
              <span className="ed-num-l">Palm</span>
              <div className="chips">
                {PALM_PRESETS.map((p) => <button key={p.id} type="button" className="chip ed-chip" disabled={dis} aria-pressed={same(arm.palm, p.v)} onClick={() => once({ palm: p.v })}>{p.label}</button>)}
              </div>
            </div>
            {arm.palm && <Vec name="palm" title="Palm faces (world direction)" value={arm.palm} min={-1} max={1} step={0.05} decimals={2} disabled={dis} onChange={(v, i) => patch({ palm: v }, 'palm.' + i)} onCommit={ed.seal} />}
            {arm.hand === 'flat' && (
              <Vec name="dir" title="Fingers point (flat hand, on the mat)" value={arm.dir ?? [0, 0, 1]} min={-1} max={1} step={0.05} decimals={2} disabled={dis} onChange={(v, i) => patch({ dir: v }, 'dir.' + i)} onCommit={ed.seal} />
            )}
          </Group>
          <Group title="Wrist — degrees relative to the forearm">
            <Vec name="wrist" value={arm.wrist ?? [0, 0, 0]} names={['Flex', 'Dev', 'Twist']} min={-90} max={90} step={1} decimals={1} unit="°" disabled={dis}
              onChange={(v, i) => patch({ wrist: v.every((x) => x === 0) ? undefined : v }, 'wrist.' + i)} onCommit={ed.seal} />
          </Group>
        </>
      )}
      {leg && (
        <Group title="Foot">
          <Sel name="foot" label="Mode" value={leg.foot ?? 'auto'} disabled={dis} options={FOOT_MODES.map((f) => ({ value: f, label: f }))} onChange={(f) => once({ foot: f === 'auto' ? undefined : f })} />
          <Num name="footRot.0" label="Pitch" value={leg.footRot?.[0] ?? 0} min={-60} max={60} step={1} decimals={1} unit="°" disabled={dis}
            onChange={(v) => patch({ footRot: v === 0 && !(leg.footRot?.[1]) ? undefined : [v, leg.footRot?.[1] ?? 0] }, 'footRot.0')} onCommit={ed.seal} />
          <Num name="footRot.1" label="Toe out" value={leg.footRot?.[1] ?? 0} min={-90} max={90} step={1} decimals={1} unit="°" disabled={dis}
            onChange={(v) => patch({ footRot: v === 0 && !(leg.footRot?.[0]) ? undefined : [leg.footRot?.[0] ?? 0, v] }, 'footRot.1')} onCommit={ed.seal} />
        </Group>
      )}
    </>
  );
}

// ------------------------------------------------------------------------------------------------

function PoseLibrary({ ed }: { ed: Ed }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const list = useLive(async () => readPoseLibrary((await db.kv.get(POSE_LIBRARY_KEY))?.value), [], undefined as SavedPose[] | undefined);
  const save = async () => {
    const n = name.trim() || `Pose at ${fmtT(ed.time)} s`;
    const pose = bakePose(ed.keyIndex >= 0 ? ed.demo.keys[ed.keyIndex].pose : samplePose(ed.demo, ed.time), ed.stage ? { A: ed.stage.A.solved, B: ed.stage.B.solved } : undefined);
    try {
      await kvSet(POSE_LIBRARY_KEY, addSavedPose(list ?? [], { id: uid(), name: n, pose, savedAt: localIso() }));
      setName('');
      toast('Pose saved');
    } catch { toast('Could not save the pose'); }
    // the bake may have re-solved on the stage rigs: put the stage back on the playhead
    ed.seekTo(ed.time);
  };
  const applyPose = (p: SavedPose) => {
    if (ed.keyIndex < 0) return;
    ed.apply((d) => setKeyPose(d, ed.keyIndex, p.pose));
    ed.seal();
    toast(`Applied “${p.name}” to key ${ed.keyIndex + 1}`);
  };
  return (
    <Group title="Pose library">
      <div className="ed-row" data-region="pose-save">
        <input className="input ed-input grow" placeholder="Name this pose" value={name} aria-label="Pose name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        <button className="btn sm" data-act="save-pose" onClick={save}>Save pose</button>
      </div>
      {list === undefined ? <p className="tiny dim">Loading saved poses…</p> : list.length === 0 ? (
        <p className="tiny dim">No saved poses yet. Saving stores both athletes as they are at the playhead, on this device.</p>
      ) : (
        <div className="list ed-list" data-region="pose-library">
          {list.map((p) => (
            <div className="item ed-item" key={p.id}>
              <div className="grow"><div className="item-t">{p.name}</div></div>
              <button className="btn sm ghost" disabled={ed.keyIndex < 0} onClick={() => applyPose(p)} title={ed.keyIndex < 0 ? 'Go to a keyframe first' : 'Replace the pose of the current key'}>Apply</button>
              <button className="icon-btn" aria-label={`Delete saved pose ${p.name}`} onClick={() => kvSet(POSE_LIBRARY_KEY, removeSavedPose(list, p.id))}><ITrash size={18} /></button>
            </div>
          ))}
        </div>
      )}
    </Group>
  );
}
