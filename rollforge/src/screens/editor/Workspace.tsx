// The editor workspace: owns the undoable document, the playhead and selection, drives the 3D stage and autosaves.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { href } from '../../app/router';
import { db, localIso, useProfile } from '../../data/db';
import type { CameraPreset, TechniqueDemo } from '../../engine/demo';
import type { AthleteId, SolveIssue } from '../../engine/pose';
import type { PlaybackState, Quality, Stage } from '../../engine/stage';
import { hasErrors, validateMotion, validateStructure, type DemoWarning } from '../../engine/validate';
import { requestClip } from '../../engine/clips';
import { LOOK_A, LOOK_B, matchBodies } from '../../engine/looks';
import {
  CAMERA_LABEL, CAMERA_PRESETS,
  addKey, canRedo, canUndo, commit, deleteKey, duplicateKey, duration, initHistory, keyIndexAt, nearestKey, redo, retimeKey, seal, undo, warningCounts,
  type EditorPart, type History,
} from '../../logic/editorState';
import { IBack, IDownload, IEye, ILayers, IRedo, IUndo } from '../../ui/icons';
import { Loader, useToast, arrowKeys, tabPanel } from '../../ui/kit';
import { DemoPlayer, StageView } from '../../ui/StageView';
import { ChecksPanel } from './ChecksPanel';
import { useLatest, useMedia } from './controls';
import { DemoPanel, exportCurrent } from './DemoPanel';
import { Handles } from './Handles';
import { PoseInspector } from './PoseInspector';
import { StepsPanel } from './StepsPanel';
import { Timeline } from './Timeline';
import type { Ed, InspectorTab } from './types';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

/** localStorage key of the last-moment stash written when the page is hidden or closed with unsaved edits. */
export const pendingKey = (id: string) => `rollforge.editor.pending:${id}`;
function clearPending(id: string) { try { localStorage.removeItem(pendingKey(id)); } catch { /* storage unavailable */ } }
/** Read and remove a stashed, not yet stored state of a demo (unvalidated JSON, or null). */
export function takePending(id: string): unknown {
  try {
    const raw = localStorage.getItem(pendingKey(id));
    if (raw === null) return null;
    localStorage.removeItem(pendingKey(id));
    return JSON.parse(raw);
  } catch { return null; }
}
const SAVE_LABEL: Record<SaveState, string> = { saved: 'Saved', dirty: 'Unsaved', saving: 'Saving', error: 'Save failed' };
const AUTOSAVE_MS = 600;
const VALIDATE_MS = 350;

export function Workspace({ id, initial, quality, listHref }: { id: string; initial: TechniqueDemo; quality?: Quality; listHref: string }) {
  const toast = useToast();
  const profile = useProfile();
  const desktop = useMedia('(min-width: 960px)');

  // ---- document + history ----------------------------------------------------------------------
  const [hist, setHistState] = useState<History<TechniqueDemo>>(() => initHistory(initial));
  const histRef = useRef(hist);
  const setHist = useCallback((h: History<TechniqueDemo>) => { histRef.current = h; setHistState(h); }, []);
  const demo = hist.present;

  // ---- playhead, selection, ui -------------------------------------------------------------------
  const [time, setTimeState] = useState(0);
  const timeRef = useRef(0);
  const setTime = useCallback((t: number) => { timeRef.current = t; setTimeState(t); }, []);
  const [selKey, setSelKey] = useState(0);
  const [who, setWho] = useState<AthleteId>('A');
  const [part, setPart] = useState<EditorPart>('armL');
  const [tab, setTab] = useState<InspectorTab>('pose');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [preview, setPreview] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [issues, setIssues] = useState<SolveIssue[]>([]);
  const [overlays, setOverlays] = useState(true);
  const [fadeOther, setFadeOther] = useState(false);
  const [cam, setCam] = useState<CameraPreset | ''>('');
  const stageRef = useLatest(stage);

  const keyIndex = playing ? -1 : keyIndexAt(demo, time);
  const safeSelKey = Math.min(selKey, demo.keys.length - 1);
  const selKeyRef = useLatest(safeSelKey);

  // ---- stage sync --------------------------------------------------------------------------------
  const syncStage = useCallback((st: Stage, t: number) => {
    const d = histRef.current.present;
    st.demo = d;
    st.B.group.visible = !d.solo;
    st.seek(t);
    void st.plan(350);
    if (st.time !== timeRef.current) setTime(st.time);
    setIssues(st.issues);
  }, [setTime]);

  const firstFrame = useRef(true);
  const lastSteps = useRef(demo.steps);
  useEffect(() => {
    if (!stage) { firstFrame.current = true; return; }
    if (stage.playing) { stage.demo = demo; return; }
    syncStage(stage, timeRef.current);
    if (firstFrame.current) {
      firstFrame.current = false;
      stage.setCamera(demo.steps[0]?.camera ?? demo.camera ?? 'iso', false);
      stage.refreshVisuals();
    } else if (lastSteps.current !== demo.steps) stage.refreshVisuals();
    lastSteps.current = demo.steps;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, demo]);

  useEffect(() => {
    if (!stage) return;
    stage.showArrows = stage.showGrips = stage.showHighlights = overlays;
    const other = who === 'A' ? stage.B : stage.A, self = who === 'A' ? stage.A : stage.B;
    other.setFaded(fadeOther);
    self.setFaded(false);
    stage.refreshVisuals();
  }, [stage, overlays, fadeOther, who]);

  const playingRef = useRef(false);
  const onState = useCallback((s: PlaybackState) => {
    const was = playingRef.current;
    playingRef.current = s.playing;
    if (s.playing || was) setTime(s.time);
    if (was && !s.playing) {
      // playback stopped: the playhead is editable again
      if (stageRef.current) setIssues(stageRef.current.issues);
      setSelKey(nearestKey(histRef.current.present, s.time));
    }
    setPlaying(s.playing);
  }, [setTime, stageRef]);

  // ---- editing api -------------------------------------------------------------------------------
  const apply = useCallback((fn: (d: TechniqueDemo) => TechniqueDemo, tag?: string): TechniqueDemo => {
    const cur = histRef.current;
    const next = fn(cur.present);
    if (next === cur.present) return next;
    setHist(commit(cur, next, { tag, now: performance.now() }));
    return next;
  }, [setHist]);
  const sealGesture = useCallback(() => { const h = seal(histRef.current); if (h !== histRef.current) setHist(h); }, [setHist]);

  const seekTo = useCallback((t: number) => {
    const d = histRef.current.present;
    const tt = Math.max(0, Math.min(duration(d), t));
    setTime(tt);
    const st = stageRef.current;
    if (st) { st.pause(); syncStage(st, tt); }
    const i = keyIndexAt(d, tt);
    if (i >= 0) setSelKey(i);
    else setSelKey(nearestKey(d, tt));
  }, [setTime, stageRef, syncStage]);
  const selectKey = useCallback((i: number) => {
    const d = histRef.current.present;
    const j = Math.max(0, Math.min(d.keys.length - 1, i));
    seekTo(d.keys[j].t);
  }, [seekTo]);

  const afterHistoryJump = useCallback((h: History<TechniqueDemo>) => {
    setHist(h);
    const d = h.present;
    const t = Math.min(timeRef.current, duration(d));
    setTime(t);
    const i = keyIndexAt(d, t);
    setSelKey(i >= 0 ? i : nearestKey(d, t));
    stageRef.current?.pause();
  }, [setHist, setTime, stageRef]);
  const doUndo = useCallback(() => { if (canUndo(histRef.current)) afterHistoryJump(undo(histRef.current)); }, [afterHistoryJump]);
  const doRedo = useCallback(() => { if (canRedo(histRef.current)) afterHistoryJump(redo(histRef.current)); }, [afterHistoryJump]);

  const select = useCallback((w: AthleteId, p?: EditorPart) => {
    setWho(histRef.current.present.solo ? 'A' : w);
    if (p) setPart(p);
  }, []);

  const togglePlay = useCallback(() => {
    const st = stageRef.current;
    if (!st) return;
    if (st.playing) st.pause();
    else { st.demo = histRef.current.present; st.play(); }
  }, [stageRef]);
  const setSpeed = useCallback((s: number) => { setSpeedState(s); stageRef.current?.setSpeed(s); }, [stageRef]);
  useEffect(() => { stage?.setSpeed(speed); }, [stage, speed]);

  const addKeyHere = useCallback(() => {
    const st = stageRef.current;
    if (st?.playing) return;
    const t = timeRef.current;
    const r = addKey(histRef.current.present, t, st ? { A: st.A.solved, B: st.B.solved } : undefined);
    if (r.added) setHist(commit(seal(histRef.current), r.demo, { now: performance.now() }));
    else toast(`Key ${r.index + 1} is already here`);
    setSelKey(r.index);
    setTime(r.demo.keys[r.index].t);
    if (st) syncStage(st, r.demo.keys[r.index].t);
  }, [setHist, setTime, stageRef, syncStage, toast]);

  const dupKey = useCallback(() => {
    const d = histRef.current.present;
    const i = Math.min(selKeyRef.current, d.keys.length - 1);
    const r = duplicateKey(d, i);
    if (r.demo === d) { toast('No room for another key here'); return; }
    setHist(commit(seal(histRef.current), r.demo, { now: performance.now() }));
    setSelKey(r.index);
    setTime(r.demo.keys[r.index].t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHist, setTime, toast]);

  const delKey = useCallback(() => {
    const d = histRef.current.present;
    const i = Math.min(selKeyRef.current, d.keys.length - 1);
    if (d.keys.length <= 2) { toast('A demo needs at least two keys'); return; }
    const next = deleteKey(d, i);
    if (next === d) return;
    setHist(commit(seal(histRef.current), next, { now: performance.now() }));
    const j = Math.min(i, next.keys.length - 1);
    setSelKey(j);
    setTime(next.keys[j].t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHist, setTime, toast]);

  const retime = useCallback((i: number, t: number, tag: string) => {
    const next = apply((d) => retimeKey(d, i, t), tag);
    setSelKey(i);
    setTime(next.keys[i].t);
  }, [apply, setTime]);

  // ---- validation (debounced) --------------------------------------------------------------------
  const [warnings, setWarnings] = useState<DemoWarning[]>([]);
  const [checkedFor, setCheckedFor] = useState<TechniqueDemo | null>(null);
  const [bodyA, bodyB] = useMemo(() => matchBodies(profile?.look?.body ?? LOOK_A.body, profile?.opponentLook?.body ?? LOOK_B.body), [profile?.look?.body, profile?.opponentLook?.body]);
  useEffect(() => {
    let live = true;
    const h = window.setTimeout(async () => {
      const structure = validateStructure(demo);
      let w = structure;
      if (!hasErrors(structure)) {
        try {
          // the same movement the viewport plays
          const clip = await requestClip(demo, { bodyA, bodyB });
          if (!live) return;
          w = [...structure, ...validateMotion(demo, clip, { bodyA, bodyB })].sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
        } catch (e) { w = [...structure, { severity: 'error', kind: 'structure', message: `Validation could not run: ${e instanceof Error ? e.message : 'unknown error'}` }]; }
      }
      if (!live) return;
      setWarnings(w);
      setCheckedFor(demo);
    }, VALIDATE_MS);
    return () => { live = false; window.clearTimeout(h); };
  }, [demo, bodyA, bodyB]);
  const checking = checkedFor !== demo;
  const counts = useMemo(() => warningCounts(warnings), [warnings]);

  // ---- autosave (debounced) ----------------------------------------------------------------------
  const [save, setSave] = useState<SaveState>('saved');
  const savedDemo = useRef(initial);
  const writes = useRef(0);
  const retry = useRef(0);
  const flush = useCallback(async () => {
    const d = histRef.current.present;
    if (d === savedDemo.current) { if (!writes.current) setSave('saved'); return; }
    writes.current++;
    setSave('saving');
    let failed = false;
    try {
      await db.customDemos.put({ id, demo: d, updatedAt: localIso() });
      savedDemo.current = d;
    } catch (e) {
      console.error('[editor] autosave failed', e);
      failed = true;
    }
    writes.current--;
    if (failed) { setSave('error'); return; }
    if (histRef.current.present === d) { setSave('saved'); clearPending(id); }
    else if (!writes.current) {
      // the demo changed while this write was in flight (an edit, or an undo back to an older state): save again
      setSave('dirty');
      window.clearTimeout(retry.current);
      retry.current = window.setTimeout(() => { void flush(); }, AUTOSAVE_MS);
    }
  }, [id]);
  useEffect(() => {
    if (demo === savedDemo.current) { if (!writes.current) setSave('saved'); return; }
    setSave('dirty');
    const h = window.setTimeout(flush, AUTOSAVE_MS);
    return () => window.clearTimeout(h);
  }, [demo, flush]);
  useEffect(() => {
    // IndexedDB writes started while the page is being torn down may never commit, so the newest state is
    // also stashed synchronously; the next open of this demo picks it up (see takePending).
    const onHide = () => {
      const d = histRef.current.present;
      if (d !== savedDemo.current) { try { localStorage.setItem(pendingKey(id), JSON.stringify(d)); } catch { /* storage unavailable */ } }
      void flush();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      window.clearTimeout(retry.current);
      void flush(); // leaving the editor: write whatever is pending
    };
  }, [flush, id]);
  // the indicator must never say "Saved" while the demo on screen differs from the stored one
  const saveShown: SaveState = save === 'saved' && demo !== savedDemo.current ? 'dirty' : save;

  // ---- keyboard ----------------------------------------------------------------------------------
  useEffect(() => {
    if (preview) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tagName = el?.tagName ?? '';
      const typing = tagName === 'TEXTAREA' || tagName === 'SELECT' || (tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range') || !!el?.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
        if (typing) return; // let text fields keep their own undo
        e.preventDefault();
        if (e.shiftKey) doRedo(); else doUndo();
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'y') {
        if (typing) return;
        e.preventDefault();
        doRedo();
        return;
      }
      if (mod || e.altKey || typing) return;
      if (document.querySelector('.sheet')) return; // a dialog is open
      if (e.key === ' ') {
        if (tagName === 'BUTTON' || tagName === 'A') return; // space activates the focused control
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        addKeyHere();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        delKey();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, doUndo, doRedo, togglePlay, addKeyHere, delKey]);

  // ---- the session object ------------------------------------------------------------------------
  const ed: Ed = {
    demo, time, keyIndex, selKey: safeSelKey, who: demo.solo ? 'A' : who, part, playing, speed, stage, issues, warnings, checking,
    canUndo: canUndo(hist), canRedo: canRedo(hist),
    apply, seal: sealGesture, undo: doUndo, redo: doRedo, seekTo, selectKey, select, togglePlay, setSpeed,
    addKeyHere, duplicateKey: dupKey, deleteKey: delKey, retimeKey: retime, setTab,
  };

  // read-only hook for automated checks in development builds
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __rfEditor?: unknown }).__rfEditor = { get demo() { return histRef.current.present; }, get time() { return timeRef.current; }, get history() { return { past: histRef.current.past.length, future: histRef.current.future.length }; } };
    return () => { delete (window as unknown as { __rfEditor?: unknown }).__rfEditor; };
  }, []);

  const handleStage = useCallback((s: Stage | null) => setStage(s), []);
  const stageQuality: Quality | 'auto' = quality ?? profile?.quality ?? 'auto';
  // same threshold as validateDemo's reach warning (6 cm); the solver itself reports from 3 cm
  const reachHere = issues.filter((i) => !(demo.solo && i.athlete === 'B') && !(i.kind === 'reach' && i.amount < 0.06));

  const bar = (
    <header className="ed-bar">
      <a className="icon-btn" href={listHref} aria-label="Back to the editor list" title="All demos"><IBack /></a>
      <div className="ed-title">
        <span className="ed-name" title={demo.name}>{demo.name || 'Untitled'}</span>
        <span className="tag draft" title="Authored locally — not instructor reviewed">Draft</span>
      </div>
      <span className={`ed-save s-${saveShown}`} data-save-state={saveShown} role="status">{SAVE_LABEL[saveShown]}</span>
      <button className="icon-btn" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" data-act="undo" disabled={!ed.canUndo || preview} onClick={doUndo}><IUndo /></button>
      <button className="icon-btn" aria-label="Redo" title="Redo (Shift+Ctrl/Cmd+Z)" data-act="redo" disabled={!ed.canRedo || preview} onClick={doRedo}><IRedo /></button>
      <button className="icon-btn ed-hide-m" aria-label="Export JSON" title="Export JSON" data-act="export-bar" onClick={() => { exportCurrent(demo).then((ok) => toast(ok ? 'Demo exported' : 'Export was not saved')); }}><IDownload /></button>
      <button className={`btn sm ed-preview-btn${preview ? ' on' : ''}`} aria-pressed={preview} data-act="preview" onClick={() => { stage?.pause(); setPreview(!preview); }} title="Show the demo exactly as a learner sees it">
        <IEye size={18} /><span>{preview ? 'Back to editing' : 'Preview in player'}</span>
      </button>
    </header>
  );

  if (profile === undefined) return <div className="ed"><Loader label="Loading editor" /></div>;

  if (preview) {
    return (
      <div className="ed ed-previewing" data-mode="preview">
        {bar}
        <div className="ed-preview">
          <div className="ed-preview-in">
            <div className="note warn"><div><b>Learner view.</b> This is the standard player with your demo in it. Authored locally — not instructor reviewed.</div></div>
            <DemoPlayer demo={demo} lookA={profile?.look} lookB={profile?.opponentLook} environment={profile?.environment} quality={stageQuality} height="min(58dvh, 560px)" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ed" data-mode="edit">
      {bar}
      <StageView className="ed-view" lookA={profile?.look} lookB={profile?.opponentLook} environment={profile?.environment} quality={stageQuality} onStage={handleStage} onState={onState} labels={overlays}>
        <Handles ed={ed} />
        <div className="hud ed-hud-tl">
          <span className="tag solid">{ed.who} · {(ed.who === 'A' ? demo.roles.A : demo.roles.B) || 'Athlete'}</span>
          {reachHere.length > 0 && <button className="ed-hud-warn" data-readout="hud-reach" aria-label={`${reachHere.length} out of reach. Open the checks.`} onClick={() => setTab('checks')}><span className="tag red">{reachHere.length} out of reach</span></button>}
        </div>
        <div className="hud ed-hud-tr">
          <select className="select ed-select ed-cam" aria-label="Viewport camera" value={cam} onChange={(e) => { const c = e.target.value as CameraPreset | ''; setCam(c); if (c) stage?.setCamera(c, true); }}>
            <option value="">Camera</option>
            {CAMERA_PRESETS.filter((p) => !(demo.solo && p === 'povB')).map((p) => <option key={p} value={p}>{CAMERA_LABEL[p]}</option>)}
          </select>
          <button className="icon-btn" aria-label="Show arrows, labels and highlights" title="Show arrows, labels and highlights" aria-pressed={overlays} onClick={() => setOverlays(!overlays)}><IEye /></button>
          {!demo.solo && <button className="icon-btn" aria-label="Fade the other athlete" title="Fade the other athlete" aria-pressed={fadeOther} onClick={() => setFadeOther(!fadeOther)}><ILayers /></button>}
        </div>
      </StageView>
      <Timeline ed={ed} showKeyTools={desktop} />
      <div className="ed-insp" data-region="inspector">
        <div className="ed-tabs seg sm" role="tablist" aria-label="Inspector" onKeyDown={(e) => arrowKeys(e, 'tab')}>
          {([['pose', 'Pose'], ['steps', 'Steps'], ['demo', 'Demo'], ['checks', 'Checks']] as [InspectorTab, string][]).map(([t, label]) => (
            <button key={t} role="tab" id={`ed-insp-tab-${t}`} aria-controls={tab === t ? 'ed-insp-panel' : undefined} aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} data-tab={t} onClick={() => setTab(t)}>
              {label}
              {t === 'checks' && counts.error + counts.warn > 0 && <b className={`ed-badge${counts.error ? ' err' : ''}`} data-readout="check-badge">{counts.error + counts.warn}</b>}
            </button>
          ))}
        </div>
        <div className="ed-insp-body" {...tabPanel('ed-insp', tab)}>
          {tab === 'pose' && <PoseInspector ed={ed} mobile={!desktop} />}
          {tab === 'steps' && <StepsPanel ed={ed} />}
          {tab === 'demo' && <DemoPanel ed={ed} />}
          {tab === 'checks' && <ChecksPanel ed={ed} />}
        </div>
      </div>
    </div>
  );
}
