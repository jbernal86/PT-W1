// Timeline: transport, time ruler, step band and draggable keyframes.
import { useMemo, useRef } from 'react';
import { stepAt } from '../../engine/demo';
import { EASES, EASE_LABEL, copyPoseFromKey, duration, mirrorKey, updateKey } from '../../logic/editorState';
import { ICopy, IMirror, IPause, IPlay, IPlus, IStepB, IStepF, ITrash } from '../../ui/icons';
import type { Ed } from './types';

const SPEEDS = [0.25, 0.5, 1];
const SNAP = 0.05;
let retimeSeq = 0;

export const fmtT = (t: number) => t.toFixed(2);

/** Keyframe actions for the selected key. Rendered in the timeline bar on desktop and at the top of the Pose tab on phones. */
export function KeyTools({ ed, compact }: { ed: Ed; compact?: boolean }) {
  const { demo, selKey } = ed;
  const key = demo.keys[selKey];
  const onKey = ed.keyIndex >= 0;
  const ease = (
    <label className="ed-inline">
      <span className="label">Ease in</span>
      <select className="select ed-select" data-act="ease" value={key?.ease ?? 'io'} disabled={selKey === 0} onChange={(e) => { ed.apply((d) => updateKey(d, selKey, { ease: e.target.value as (typeof EASES)[number] })); ed.seal(); }}
        title="How the motion arrives at this key from the previous one">
        {EASES.map((x) => <option key={x} value={x}>{EASE_LABEL[x]}</option>)}
      </select>
    </label>
  );
  const copy = (
    <label className="ed-inline">
      <span className="label">Copy pose</span>
      <select className="select ed-select" data-act="copy-pose" value="" onChange={(e) => { const from = Number(e.target.value); if (e.target.value !== '' && Number.isInteger(from)) { ed.apply((d) => copyPoseFromKey(d, selKey, from)); ed.seal(); } }} title="Replace this key's pose with another key's pose">
        <option value="">from key…</option>
        {demo.keys.map((k, i) => (i === selKey ? null : <option key={i} value={i}>Key {i + 1} · {fmtT(k.t)} s</option>))}
      </select>
    </label>
  );
  const mirror = () => { ed.apply((d) => mirrorKey(d, selKey)); ed.seal(); };
  if (compact) {
    return (
      <div className="ed-keytools compact" data-region="keytools">
        <div className="ed-keytools-row">
          <span className="label grow">Key {selKey + 1} · {fmtT(key?.t ?? 0)} s</span>
          <button className="btn sm" data-act="add-key" onClick={ed.addKeyHere} disabled={onKey || ed.playing} title="Add a key at the playhead"><IPlus size={16} />Key</button>
          <button className="icon-btn" data-act="dup-key" aria-label="Duplicate key" title="Duplicate the selected key" onClick={ed.duplicateKey} disabled={ed.playing}><ICopy size={20} /></button>
          <button className="icon-btn" data-act="mirror-key" aria-label="Mirror key left to right" title="Mirror the selected key left to right" onClick={mirror} disabled={ed.playing}><IMirror size={20} /></button>
          <button className="icon-btn" data-act="del-key" aria-label="Delete key" title="Delete the selected key" onClick={ed.deleteKey} disabled={demo.keys.length <= 2 || ed.playing}><ITrash size={20} /></button>
        </div>
        <div className="ed-keytools-row two">{ease}{copy}</div>
      </div>
    );
  }
  return (
    <div className="ed-keytools" data-region="keytools">
      <button className="btn sm" data-act="add-key" onClick={ed.addKeyHere} disabled={onKey || ed.playing} title="Add a key at the playhead (K)"><IPlus size={16} />Key</button>
      <button className="btn sm ghost" data-act="dup-key" onClick={ed.duplicateKey} disabled={ed.playing} title="Duplicate the selected key"><ICopy size={16} />Duplicate</button>
      <button className="btn sm ghost" data-act="mirror-key" onClick={mirror} disabled={ed.playing} title="Mirror the selected key left to right"><IMirror size={16} />Mirror</button>
      <button className="btn sm ghost danger" data-act="del-key" onClick={ed.deleteKey} disabled={demo.keys.length <= 2 || ed.playing} title="Delete the selected key (Delete)" aria-label="Delete key"><ITrash size={16} /></button>
      {ease}
      {copy}
    </div>
  );
}

export function Timeline({ ed, showKeyTools }: { ed: Ed; showKeyTools: boolean }) {
  const { demo, time } = ed;
  const dur = duration(demo);
  const track = useRef<HTMLDivElement>(null);
  const frozen = useRef<number | null>(null);
  const viewDur = frozen.current ?? Math.max(2, Math.ceil((dur + 0.4) * 2) / 2);
  const pct = (t: number) => `${(Math.max(0, Math.min(viewDur, t)) / viewDur) * 100}%`;
  const step = demo.steps.length ? stepAt(demo, time) : -1;

  const timeAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * viewDur;
  };
  const pxPerSec = () => (track.current ? track.current.getBoundingClientRect().width / viewDur : 100);

  // ---- scrubbing (pointer on the ruler / lanes) ----
  const scrub = (clientX: number) => {
    let t = Math.min(dur, timeAt(clientX));
    // land on keys easily: snap when within 7 px
    const tol = 7 / pxPerSec();
    let best = -1;
    demo.keys.forEach((k, i) => { if (Math.abs(k.t - t) <= tol && (best < 0 || Math.abs(k.t - t) < Math.abs(demo.keys[best].t - t))) best = i; });
    if (best >= 0) ed.selectKey(best);
    else ed.seekTo(Math.round(t * 100) / 100);
  };
  const scrubbing = useRef(false);

  // ---- key drag (retime) ----
  const kd = useRef<{ i: number; x0: number; t0: number; moved: boolean; tag: string } | null>(null);
  const onKeyDown = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button > 0) return;
    e.stopPropagation();
    ed.selectKey(i);
    kd.current = { i, x0: e.clientX, t0: demo.keys[i].t, moved: false, tag: `retime:${++retimeSeq}` };
    frozen.current = viewDur;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onKeyMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = kd.current;
    if (!d || d.i === 0) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    const t = Math.round((d.t0 + dx / pxPerSec()) / SNAP) * SNAP;
    ed.retimeKey(d.i, t, d.tag);
  };
  const onKeyUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = kd.current;
    kd.current = null;
    frozen.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (d?.moved) ed.seal();
  };

  const ticks = useMemo(() => {
    const major = viewDur > 12 ? 2 : 1;
    const out: { t: number; major: boolean }[] = [];
    for (let t = 0; t <= viewDur + 1e-6; t += 0.5) out.push({ t, major: Math.abs(t / major - Math.round(t / major)) < 1e-6 });
    return out;
  }, [viewDur]);

  const prevKey = () => { const i = [...demo.keys.keys()].reverse().find((j) => demo.keys[j].t < time - 1e-3); ed.selectKey(i ?? 0); };
  const nextKey = () => { const i = demo.keys.findIndex((k) => k.t > time + 1e-3); ed.selectKey(i < 0 ? demo.keys.length - 1 : i); };

  return (
    <div className="ed-time" data-region="timeline">
      <div className="ed-time-bar">
        <div className="transport">
          <button className="icon-btn" aria-label="Previous key" data-act="prev-key" onClick={prevKey}><IStepB /></button>
          <button className="play ed-play" aria-label={ed.playing ? 'Pause' : 'Play'} data-act="play" onClick={ed.togglePlay}>{ed.playing ? <IPause /> : <IPlay />}</button>
          <button className="icon-btn" aria-label="Next key" data-act="next-key" onClick={nextKey}><IStepF /></button>
        </div>
        <div className="ed-clock" aria-live="off">
          <span className="num" data-readout="time">{fmtT(time)}</span><span className="dim cond"> / {fmtT(dur)} s</span>
          <span className={`tag${ed.keyIndex >= 0 ? ' solid' : ''}`} data-readout="key">{ed.keyIndex >= 0 ? `Key ${ed.keyIndex + 1} / ${demo.keys.length}` : ed.playing ? 'Playing' : 'Between keys'}</span>
        </div>
        {showKeyTools ? (
          <div className="seg sm ed-speed" role="group" aria-label="Preview speed">
            {SPEEDS.map((s) => <button key={s} aria-pressed={ed.speed === s} data-speed={s} onClick={() => ed.setSpeed(s)}>{s === 1 ? '1×' : `${s}×`}</button>)}
          </div>
        ) : (
          <button className="btn sm ghost ed-speed one" data-act="speed" aria-label={`Preview speed ${ed.speed}×. Tap to change.`} onClick={() => ed.setSpeed(SPEEDS[(SPEEDS.indexOf(ed.speed) + 1) % SPEEDS.length])}>{ed.speed}×</button>
        )}
        {showKeyTools && <KeyTools ed={ed} />}
      </div>

      <div className="ed-track-wrap">
        <div className="ed-track" ref={track} role="slider" aria-label="Timeline" aria-valuemin={0} aria-valuemax={Math.round(dur * 100) / 100} aria-valuenow={Math.round(time * 100) / 100} tabIndex={0}
          onPointerDown={(e) => { if (e.button > 0) return; scrubbing.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrub(e.clientX); }}
          onPointerMove={(e) => { if (scrubbing.current) scrub(e.clientX); }}
          onPointerUp={(e) => { scrubbing.current = false; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* released */ } }}
          onPointerCancel={() => { scrubbing.current = false; }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); prevKey(); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); nextKey(); }
          }}>
          <div className="ed-ruler" aria-hidden="true">
            {ticks.map((k) => (
              <span key={k.t} className={`ed-tick${k.major ? ' major' : ''}`} style={{ left: pct(k.t) }}>{k.major && <b>{k.t}</b>}</span>
            ))}
          </div>
          <div className="ed-steps-lane" aria-hidden="true">
            <div className="ed-dur" style={{ width: pct(dur) }} />
            {demo.steps.map((s, i) => (
              <div key={i} className={`ed-stepseg${i === step ? ' on' : ''}`} style={{ left: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})` }} title={`${i + 1}. ${s.title}`}>
                <span>{String(i + 1).padStart(2, '0')} {s.title}</span>
              </div>
            ))}
          </div>
          <div className="ed-keys-lane">
            {demo.keys.map((k, i) => (
              <button key={i} type="button" className={`ed-key${i === ed.selKey ? ' sel' : ''}${i === ed.keyIndex ? ' on' : ''}${k.ease === 'hold' ? ' hold' : ''}`} style={{ left: pct(k.t) }} data-key={i} data-t={k.t}
                aria-label={`Key ${i + 1} at ${fmtT(k.t)} seconds${i === 0 ? '' : ' — drag to retime'}`} aria-pressed={i === ed.selKey}
                onPointerDown={onKeyDown(i)} onPointerMove={onKeyMove} onPointerUp={onKeyUp} onPointerCancel={onKeyUp}>
                <i />
              </button>
            ))}
          </div>
          <div className="ed-playhead" style={{ left: pct(time) }} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
