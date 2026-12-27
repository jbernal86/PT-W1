// Steps tab: the instructional layer — titles, cues, per-step camera, highlighted limbs, arrows, grip labels, contact markers.
import { useState } from 'react';
import { stepAt, type ArrowSpec, type CameraPreset, type ContactSpec, type DemoStep, type GripSpec } from '../../engine/demo';
import type { AthleteId, Target } from '../../engine/pose';
import type { V3 } from '../../engine/skeleton';
import {
  CAMERA_LABEL, CAMERA_PRESETS, HIGHLIGHT_GROUPS,
  addStep, blankArrow, blankContact, blankGrip, deleteStep, isWorldAnchor, moveStep, nearestCameraPreset, setStepRange, updateStep,
} from '../../logic/editorState';
import { ICamera, IDown, IPlus, ITrash } from '../../ui/icons';
import { Empty, Seg, useToast } from '../../ui/kit';
import { AnchorSelect, Group, Mini3, MiniNum, Text } from './controls';
import { fmtT } from './Timeline';
import type { Ed } from './types';

const HL_LABEL: Record<(typeof HIGHLIGHT_GROUPS)[number], string> = {
  armL: 'Arm L', armR: 'Arm R', handL: 'Hand L', handR: 'Hand R', legL: 'Leg L', legR: 'Leg R', footL: 'Foot L', footR: 'Foot R', hips: 'Hips', torso: 'Torso', head: 'Head',
};

export function StepsPanel({ ed }: { ed: Ed }) {
  const { demo } = ed;
  const current = demo.steps.length ? stepAt(demo, ed.time) : -1;
  const [open, setOpen] = useState<number>(current);
  const add = () => {
    let index = 0;
    ed.apply((d) => { const r = addStep(d, ed.time); index = r.index; return r.demo; });
    ed.seal();
    setOpen(index);
  };
  return (
    <div className="ed-pane" data-pane="steps">
      <div className="row between">
        <span className="label">{demo.steps.length} step{demo.steps.length === 1 ? '' : 's'}</span>
        <button className="btn sm" data-act="add-step" onClick={add}><IPlus size={16} />Step</button>
      </div>
      {demo.steps.length === 0 && <Empty title="No steps yet">Steps are what a learner reads: a title, one coaching cue and the moment on the timeline it covers.</Empty>}
      <div className="ed-steps">
        {demo.steps.map((s, i) => (
          <StepCard key={i} ed={ed} s={s} i={i} current={i === current} open={open === i} onToggle={() => { setOpen(open === i ? -1 : i); if (open !== i) ed.seekTo(s.from); }} onMoved={(j) => setOpen(j)} />
        ))}
      </div>
      <p className="tiny dim">New steps split the step under the playhead at the nearest keyframe. Moving a step up or down swaps what is taught in each time slot; the slots stay put.</p>
    </div>
  );
}

function StepCard({ ed, s, i, current, open, onToggle, onMoved }: { ed: Ed; s: DemoStep; i: number; current: boolean; open: boolean; onToggle: () => void; onMoved: (j: number) => void }) {
  const { demo } = ed;
  const toast = useToast();
  const tag = (f: string) => `step${i}:${f}`;
  const set = (patch: Partial<DemoStep>, field?: string) => ed.apply((d) => updateStep(d, i, patch), field ? tag(field) : undefined);
  const once = (patch: Partial<DemoStep>) => { set(patch); ed.seal(); };
  const keyTimes = demo.keys.map((k) => k.t);

  const captureCamera = () => {
    const st = ed.stage;
    if (!st) return;
    const dir = st.camera.position.clone().sub(st.controls.target);
    const presets: Partial<Record<CameraPreset, V3>> = {};
    for (const p of CAMERA_PRESETS) {
      if (demo.solo && p === 'povB') continue;
      const c = st.cameraFor(p);
      const v = c.pos.clone().sub(c.target);
      presets[p] = [v.x, v.y, v.z];
    }
    const best = nearestCameraPreset([dir.x, dir.y, dir.z], presets);
    once({ camera: best });
    toast(`Camera set to ${CAMERA_LABEL[best]}`);
  };

  const toggleHl = (who: AthleteId, part: string) => {
    const cur = s.highlight?.[who] ?? [];
    const next = cur.includes(part) ? cur.filter((x) => x !== part) : [...cur, part];
    once({ highlight: { ...s.highlight, [who]: next } });
  };
  const whoOpts: { value: AthleteId; label: string }[] = demo.solo ? [{ value: 'A', label: 'A' }] : [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }];

  const setArrow = (j: number, patch: Partial<ArrowSpec>, f?: string) => set({ arrows: (s.arrows ?? []).map((a, x) => (x === j ? { ...a, ...patch } : a)) }, f && `arrow${j}.${f}`);
  const setGrip = (j: number, patch: Partial<GripSpec>, f?: string) => set({ grips: (s.grips ?? []).map((g, x) => (x === j ? { ...g, ...patch } : g)) }, f && `grip${j}.${f}`);
  const setContact = (j: number, patch: Partial<ContactSpec>, f?: string) => set({ contacts: (s.contacts ?? []).map((c, x) => (x === j ? { ...c, ...patch } : c)) }, f && `contact${j}.${f}`);
  const anchorOf = (t: Target, a: string | undefined): Target => (isWorldAnchor(a) ? { p: t.p } : { a, p: t.p });

  return (
    <div className={`ed-step${current ? ' current' : ''}${open ? ' open' : ''}`} data-step={i}>
      <button type="button" className="ed-step-h" aria-expanded={open} onClick={onToggle}>
        <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
        <span className="grow ed-step-t">{s.title || 'Untitled step'}</span>
        <span className="tiny dim num-ish">{fmtT(s.from)}–{fmtT(s.to)} s</span>
        <IDown size={16} className="ed-caret" />
      </button>
      {open && (
        <div className="ed-step-b">
          <Text name="title" label="Title" value={s.title} onChange={(v) => set({ title: v }, 'title')} onCommit={ed.seal} />
          <div className="grid-2">
            <label className="field ed-field"><span>From</span>
              <select className="select ed-select" data-sel="from" value={s.from} onChange={(e) => { ed.apply((d) => setStepRange(d, i, { from: Number(e.target.value) })); ed.seal(); }}>
                {!keyTimes.includes(s.from) && <option value={s.from}>{fmtT(s.from)} s (off key)</option>}
                {demo.keys.map((k, j) => <option key={j} value={k.t}>{fmtT(k.t)} s · key {j + 1}</option>)}
              </select>
            </label>
            <label className="field ed-field"><span>To</span>
              <select className="select ed-select" data-sel="to" value={s.to} onChange={(e) => { ed.apply((d) => setStepRange(d, i, { to: Number(e.target.value) })); ed.seal(); }}>
                {!keyTimes.includes(s.to) && <option value={s.to}>{fmtT(s.to)} s (off key)</option>}
                {demo.keys.map((k, j) => <option key={j} value={k.t}>{fmtT(k.t)} s · key {j + 1}</option>)}
              </select>
            </label>
          </div>
          <Text name="cue" label="Coaching cue" multiline value={s.cue} placeholder="One sentence the learner should hear at this moment." onChange={(v) => set({ cue: v }, 'cue')} onCommit={ed.seal} />
          <Text name="details" label="Details" multiline value={(s.details ?? []).join('\n')} hint="One point per line." onChange={(v) => set({ details: v.split('\n') }, 'details')}
            onCommit={() => { ed.apply((d) => updateStep(d, i, { details: (d.steps[i].details ?? []).map((x) => x.trim()).filter(Boolean) }), tag('details')); ed.seal(); }} />

          <Group title="Camera">
            <div className="ed-row">
              <select className="select ed-select grow" data-sel="camera" aria-label="Step camera" value={s.camera ?? ''} onChange={(e) => once({ camera: (e.target.value || undefined) as CameraPreset | undefined })}>
                <option value="">Keep the previous view</option>
                {CAMERA_PRESETS.filter((p) => !(demo.solo && p === 'povB')).map((p) => <option key={p} value={p}>{CAMERA_LABEL[p]}</option>)}
              </select>
              <button className="btn sm ghost" data-act="capture-camera" onClick={captureCamera} title="Use the preset closest to the current viewport camera"><ICamera size={16} />Capture</button>
            </div>
          </Group>

          <Group title="Highlighted parts">
            {whoOpts.map((w) => (
              <div className="ed-row top" key={w.value}>
                <span className="ed-num-l">{w.label}</span>
                <div className="chips">
                  {HIGHLIGHT_GROUPS.map((p) => <button key={p} type="button" className="chip ed-chip" aria-pressed={!!s.highlight?.[w.value]?.includes(p)} onClick={() => toggleHl(w.value, p)}>{HL_LABEL[p]}</button>)}
                </div>
              </div>
            ))}
          </Group>

          <Group title="Arrows" aside={<button className="btn sm ghost" data-act="add-arrow" onClick={() => once({ arrows: [...(s.arrows ?? []), blankArrow()] })}><IPlus size={14} />Arrow</button>}>
            {(s.arrows ?? []).length === 0 && <p className="tiny dim">No arrows. An arrow shows a direction of movement between two body points.</p>}
            {(s.arrows ?? []).map((a, j) => (
              <div className="ed-sub" key={j} data-arrow={j}>
                <div className="ed-row">
                  <Seg small label="Arrow athlete" value={a.who} onChange={(w) => { setArrow(j, { who: w }); ed.seal(); }} options={whoOpts} />
                  <span className="ed-inline grow"><span className="label">Lift</span><MiniNum label="Arrow lift" value={a.lift ?? 0.18} step={0.01} decimals={2} onChange={(v) => setArrow(j, { lift: v }, 'lift')} onCommit={ed.seal} /></span>
                  <button className="icon-btn" aria-label="Delete arrow" onClick={() => once({ arrows: (s.arrows ?? []).filter((_, x) => x !== j) })}><ITrash size={18} /></button>
                </div>
                <AnchorSelect label="From" value={a.from.a} onChange={(v) => { setArrow(j, { from: anchorOf(a.from, v) }); ed.seal(); }} />
                <Mini3 label="From offset" value={a.from.p} onChange={(v) => setArrow(j, { from: { ...a.from, p: v } }, 'from')} onCommit={ed.seal} />
                <Seg small label="Arrow end" value={a.to ? 'point' : 'path'} onChange={(v) => { setArrow(j, { to: v === 'path' ? undefined : { ...a.from } }); ed.seal(); }} options={[{ value: 'path', label: 'Follow movement' }, { value: 'point', label: 'To a point' }]} />
                {a.to && <AnchorSelect label="To" value={a.to.a} onChange={(v) => { setArrow(j, { to: anchorOf(a.to!, v) }); ed.seal(); }} />}
                {a.to && <Mini3 label="To offset" value={a.to.p} onChange={(v) => setArrow(j, { to: { ...a.to, p: v } }, 'to')} onCommit={ed.seal} />}
              </div>
            ))}
          </Group>

          <Group title="Grip labels" aside={<button className="btn sm ghost" data-act="add-grip" onClick={() => once({ grips: [...(s.grips ?? []), blankGrip()] })}><IPlus size={14} />Grip</button>}>
            {(s.grips ?? []).length === 0 && <p className="tiny dim">No grip labels. The grip itself is the hand’s anchor in the Pose tab; this names it on screen.</p>}
            {(s.grips ?? []).map((g, j) => (
              <div className="ed-sub" key={j} data-grip={j}>
                <div className="ed-row">
                  <Seg small label="Grip athlete" value={g.who} onChange={(w) => { setGrip(j, { who: w }); ed.seal(); }} options={whoOpts} />
                  <Seg small label="Grip hand" value={g.hand} onChange={(h) => { setGrip(j, { hand: h }); ed.seal(); }} options={[{ value: 'L', label: 'L hand' }, { value: 'R', label: 'R hand' }]} />
                  <button className="icon-btn" aria-label="Delete grip label" onClick={() => once({ grips: (s.grips ?? []).filter((_, x) => x !== j) })}><ITrash size={18} /></button>
                </div>
                <input className="input ed-input" aria-label="Grip label" value={g.label} onChange={(e) => setGrip(j, { label: e.target.value }, 'label')} onBlur={ed.seal} />
              </div>
            ))}
          </Group>

          <Group title="Contact markers" aside={<button className="btn sm ghost" data-act="add-contact" onClick={() => once({ contacts: [...(s.contacts ?? []), blankContact()] })}><IPlus size={14} />Contact</button>}>
            {(s.contacts ?? []).length === 0 && <p className="tiny dim">No contact markers. A marker names a pressure or connection point on a body.</p>}
            {(s.contacts ?? []).map((c, j) => (
              <div className="ed-sub" key={j} data-contact={j}>
                <div className="ed-row">
                  <Seg small label="Contact athlete" value={c.who} onChange={(w) => { setContact(j, { who: w }); ed.seal(); }} options={whoOpts} />
                  <input className="input ed-input grow" aria-label="Contact label" value={c.label} onChange={(e) => setContact(j, { label: e.target.value }, 'label')} onBlur={ed.seal} />
                  <button className="icon-btn" aria-label="Delete contact marker" onClick={() => once({ contacts: (s.contacts ?? []).filter((_, x) => x !== j) })}><ITrash size={18} /></button>
                </div>
                <AnchorSelect label="At" value={c.at.a} onChange={(v) => { setContact(j, { at: anchorOf(c.at, v) }); ed.seal(); }} />
                <Mini3 label="Contact offset" value={c.at.p} onChange={(v) => setContact(j, { at: { ...c.at, p: v } }, 'at')} onCommit={ed.seal} />
              </div>
            ))}
          </Group>

          <div className="row wrap ed-step-f">
            <button className="btn sm ghost" data-act="step-up" disabled={i === 0} onClick={() => { ed.apply((d) => moveStep(d, i, -1)); ed.seal(); onMoved(i - 1); }}>Move earlier</button>
            <button className="btn sm ghost" data-act="step-down" disabled={i === demo.steps.length - 1} onClick={() => { ed.apply((d) => moveStep(d, i, 1)); ed.seal(); onMoved(i + 1); }}>Move later</button>
            <span className="grow" />
            <button className="btn sm ghost danger" data-act="del-step" onClick={() => { ed.apply((d) => deleteStep(d, i)); ed.seal(); onMoved(-1); }}><ITrash size={16} />Delete step</button>
          </div>
        </div>
      )}
    </div>
  );
}
