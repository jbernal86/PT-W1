// Global "LOG" sheet. Built for speed with one thumb: defaults come from the last session, so a normal class is LOG, SAVE.
// Field order follows how often each thing changes: when, what kind, what you worked on, how it went, then the rest.
import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_ARTIFACT } from '../app/env';
import { newLogKey, useDraftState } from '../app/useDraft';
import { db, kvGet, localIso, useLive } from '../data/db';
import { blankSession, saveSession } from '../data/actions';
import {
  OUTCOME_LABEL, POSITION_LABEL, SESSION_LABEL, type PositionId, type PositionOutcome, type Session, type SessionTechnique, type SessionType, type TechniqueOutcome,
} from '../data/types';
import { TECHNIQUES, searchTechniques, techniqueById, techniqueName } from '../data/techniques';
import { PROBLEMS } from '../data/problems';
import { nextFocusFromText, previousSessions } from '../logic/studyNotes';
import { sentenceCase } from '../ui/names';
import { parseLog, unusedSentences, type ParsedLog } from '../logic/voiceParse';
import {
  EARLIEST_SESSION, MAX_DURATION, MIN_DURATION, DURATION_STEP, effectiveSubs, mergeParsed, newSpeech, parseTags, pendingOutcome, pendingTechnique, resolvePending, sessionDateProblem, sessionToSave,
  stepDuration, subsTouchedIn, togglePosition, type PendingAnswer, type SessionForm, type SpeechResults,
} from '../logic/sessionForm';
import { useUI } from '../app/store';
import { Chip, Dots, DraftNote, ErrorNote, Field, Loader, Seg, Sheet, Stepper, fmtDate, useSave, useToast } from '../ui/kit';
import { IBolt, ICheck, IClose, IDown, IEdit, IMic, ISearch } from '../ui/icons';
import '../styles/flows.css';

const shownName = (id: string) => sentenceCase(techniqueName(id));

const TYPES: SessionType[] = ['class', 'open-mat', 'drilling', 'private', 'competition', 'seminar', 'solo', 'conditioning'];
const OUTCOMES: TechniqueOutcome[] = ['learned', 'drilled', 'hit', 'attempted', 'got-caught', 'defended'];
const POSITIONS: PositionId[] = ['standing', 'closed-guard', 'open-guard', 'half-guard', 'side-control', 'mount', 'back-control', 'turtle', 'leg-entanglement'];
/** Where people get held, most common first. */
const HELD_IN: PositionId[] = ['side-control', 'mount', 'back-control', 'half-guard', 'closed-guard', 'turtle', 'knee-on-belly', 'north-south', 'front-headlock', 'leg-entanglement', 'open-guard', 'standing'];
const HELD: { outcome: PositionOutcome; label: string }[] = [{ outcome: 'stuck', label: 'Stuck in' }, { outcome: 'escaped', label: 'Escaped from' }];
const categoryOf = (id: string) => techniqueById(id)?.category;

/** The optional links and next-time fields are left off the entry when nothing was put in them. */
function withoutEmpty(s: Session): Session {
  const out = { ...s };
  if (out.next?.trim()) out.next = out.next.trim(); else delete out.next;
  if (!out.problems?.length) delete out.problems;
  if (!out.nextTechniqueIds?.length) delete out.nextTechniqueIds;
  if (!out.planId) delete out.planId;
  if (!out.previousSessionId) delete out.previousSessionId;
  return out;
}

type Rec = { start: () => void; stop: () => void; onresult: ((e: SpeechResults) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string };
const speechCtor = (): (new () => Rec) | null => {
  if (IS_ARTIFACT) return null; // the Claude app's frame refuses the microphone
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const formOf = (s: Session): SessionForm => ({ s, tags: s.tags.join(', '), touched: subsTouchedIn(s, categoryOf) });

/** The class or open mat saved last: what a new entry starts from. A private lesson or a competition is not a usual day. */
async function lastUsual(): Promise<Session | undefined> {
  const usual = await db.sessions.where('type').anyOf('class', 'open-mat').toArray();
  const later = (a: Session, b: Session) => b.createdAt.localeCompare(a.createdAt) || b.date.localeCompare(a.date);
  return usual.sort(later)[0];
}

interface Start { form: SessionForm; opened?: Session; /** the day picked for a new entry */ day?: string; /** what the defaults came from */ from?: Session }

/** Reads what the form starts from, then opens it. */
export function QuickLog() {
  const { logDraft, logEditId, closeLog } = useUI();
  const toast = useToast();
  const [start, setStart] = useState<Start | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (logEditId) {
        const existing = await db.sessions.get(logEditId);
        if (!alive) return;
        if (existing) setStart({ form: formOf(existing), opened: existing });
        else { toast('That session is no longer in your journal', { error: true }); closeLog(); }
        return;
      }
      // start from the last class's shape so a routine class is two taps. If it cannot be read, plain defaults do.
      const prev = await lastUsual().catch(() => undefined);
      if (alive) setStart({ form: formOf(blankSession({ ...(prev ? { type: prev.type, attire: prev.attire, durationMin: prev.durationMin, rounds: prev.rounds } : {}), ...logDraft })), day: logDraft?.date, from: prev });
    })().catch(() => { if (alive) { toast('That session could not be opened. Try again.', { error: true }); closeLog(); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logEditId]);
  if (!start) return logEditId ? <Sheet title="Edit session" onClose={closeLog}><Loader label="Opening" /></Sheet> : null;
  return <LogForm key={start.form.s.id} start={start} extra={logDraft?.techniques} onClose={closeLog} />;
}

function LogForm({ start: { form: start, opened, day, from }, extra, onClose }: { start: Start; extra?: SessionTechnique[]; onClose: () => void }) {
  const isEdit = !!opened;
  const toast = useToast();
  const write = useSave();
  const recentIds = useLive(async () => {
    const ss = await db.sessions.orderBy('date').reverse().limit(6).toArray();
    const seen: string[] = [];
    for (const x of ss) for (const t of x.techniques) if (!seen.includes(t.techniqueId)) seen.push(t.techniqueId);
    return seen.slice(0, 8);
  }, [], [] as string[]);
  const plans = useLive(() => db.gamePlans.orderBy('updatedAt').reverse().toArray(), [], []);
  const earlier = useLive(() => db.sessions.orderBy('date').reverse().limit(40).toArray(), [], []);

  // everything typed or tapped is kept on this device until it is saved or discarded
  const d = useDraftState<SessionForm>(isEdit ? `log:${opened.id}` : newLogKey(day), start);
  const { s, tags, touched } = d.value;
  const [q, setQ] = useState('');
  // the short form unless there is already something in the details
  const [more, setMore] = useState(() => isEdit || !!(s.positionOutcomes?.length || s.problems?.length || s.intensity || s.feel));
  const [parsed, setParsed] = useState<ParsedLog | null>(null);
  const [answers, setAnswers] = useState<Record<string, PendingAnswer>>({});
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const rec = useRef<Rec | null>(null);
  const heard = useRef(0);
  const proposalRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => { kvGet('voice.enabled', false).then(setVoiceOn).catch(() => {}); }, []);
  useEffect(() => () => { rec.current?.stop(); }, []);
  useEffect(() => { if (parsed) proposalRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [parsed]);
  // "Log this technique" while an unfinished entry is waiting: add it to that entry
  useEffect(() => {
    if (d.note && extra?.length) setForm((f) => ({ ...f, s: { ...f.s, techniques: [...f.s.techniques, ...extra.filter((t) => !f.s.techniques.some((x) => x.techniqueId === t.techniqueId))] } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const results = useMemo(() => (q.trim() ? searchTechniques({ q }).slice(0, 8) : []), [q]);
  const setForm = (fn: (f: SessionForm) => SessionForm) => d.setValue(fn);
  const set = (patch: Partial<Session>) => setForm((f) => ({ ...f, s: { ...f.s, ...patch } }));
  const setNotes = (fn: (notes: string) => string) => { setParsed(null); setForm((f) => ({ ...f, s: { ...f.s, notes: fn(f.s.notes) } })); };

  const addTech = (id: string, outcome: TechniqueOutcome = 'drilled') => {
    if (s.techniques.some((t) => t.techniqueId === id)) return;
    set({ techniques: [...s.techniques, { techniqueId: id, outcome }] });
    setQ('');
  };
  const setTech = (id: string, patch: Partial<SessionTechnique>) => set({ techniques: s.techniques.map((t) => (t.techniqueId === id ? { ...t, ...patch } : t)) });
  const dropTech = (id: string) => set({ techniques: s.techniques.filter((t) => t.techniqueId !== id) });
  const togglePos = (p: PositionId) => set({ positions: s.positions.includes(p) ? s.positions.filter((x) => x !== p) : [...s.positions, p] });
  const subs = effectiveSubs(s, touched, categoryOf);
  const setSubs = (k: 'subsFor' | 'subsAgainst', v: number) => setForm((f) => ({ ...f, s: { ...f.s, [k]: v }, touched: { ...f.touched, [k]: true } }));

  const dayOf = (offset: number) => { const x = new Date(); x.setDate(x.getDate() - offset); return localIso(x); };
  const dayIs = (offset: number) => s.date.slice(0, 10) === dayOf(offset).slice(0, 10);
  const dateProblem = sessionDateProblem(s.date, new Date());

  const toggle = <T extends string>(list: T[] | undefined, x: T): T[] => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);
  const fromNotes = useMemo(() => nextFocusFromText(s.notes, TECHNIQUES), [s.notes]);
  const nextChoices = [...new Set([...(s.nextTechniqueIds ?? []), ...s.techniques.map((t) => t.techniqueId)])];
  const carriesOn = previousSessions(s, earlier, TECHNIQUES, 5);
  // an entry already linked stays in the list even when nothing is shared any more
  const linked = earlier.find((x) => x.id === s.previousSessionId);
  if (linked && !carriesOn.some((x) => x.session.id === linked.id)) carriesOn.push({ session: linked, shared: [] });

  const save = async () => {
    if (busy.current) return; // a second tap while the first is still writing
    if (dateProblem) { toast(dateProblem); topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    busy.current = true;
    setSaving(true);
    const entry = withoutEmpty(sessionToSave(d.value, new Date(), categoryOf));
    const ok = await write(() => saveSession(entry, !isEdit, opened), isEdit ? 'Session updated' : 'Session logged');
    if (ok) { d.done(); if (!isEdit) useUI.setState({ afterLog: entry.id }); onClose(); return; }
    d.keep(); // a refused save keeps the typing, even when the other tab cleared the draft
    busy.current = false;
    setSaving(false);
  };
  const leave = () => {
    if (d.dirty) {
      d.keep();
      toast(isEdit ? 'Changes kept, not saved yet.' : day ? 'Kept. Tap that day again to finish it.' : 'Kept. Tap LOG to finish it.');
    }
    onClose();
  };

  const runParse = () => { setAnswers({}); setParsed(s.notes.trim() ? parseLog(s.notes, TECHNIQUES) : null); };
  const answer = (key: string, a: PendingAnswer) => setAnswers((cur) => ({ ...cur, [key]: { ...cur[key], skip: false, ...a } }));
  const resolved = parsed ? resolvePending(parsed.pending, answers) : { techniques: [], open: 0 };
  const acceptParse = () => {
    if (!parsed || resolved.open) return;
    setForm((f) => ({ ...f, ...mergeParsed(f.s, f.touched, parsed.patch, resolved.techniques, categoryOf) }));
    setMore(true); // what was read from the notes is shown where it went
    setParsed(null);
    toast('Applied. Check it over, then save');
    topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // what "Fill from notes" proposes, field by field, next to what the form holds now
  const proposal = (() => {
    if (!parsed) return [];
    const p = parsed.patch;
    const rows: { k: string; v: string; was?: string }[] = [];
    const add = (k: string, v: string, was: string) => { if (v !== was) rows.push({ k, v, was }); else rows.push({ k, v }); };
    if (p.date) add('Date', fmtDate(p.date), fmtDate(s.date));
    if (p.type) add('Type', SESSION_LABEL[p.type], SESSION_LABEL[s.type]);
    if (p.attire) add('Attire', p.attire === 'gi' ? 'Gi' : 'No-gi', s.attire === 'gi' ? 'Gi' : 'No-gi');
    if (p.durationMin !== undefined) add('Duration', `${p.durationMin} min`, `${s.durationMin} min`);
    if (p.rounds !== undefined) add('Live rounds', String(p.rounds), String(s.rounds));
    if (p.intensity !== undefined) add('Intensity', `${p.intensity} of 5`, s.intensity ? `${s.intensity} of 5` : 'not rated');
    if (p.feel !== undefined) add('How it felt', `${p.feel} of 5`, s.feel ? `${s.feel} of 5` : 'not rated');
    if (p.subsFor !== undefined) add('Subs for', String(p.subsFor), String(subs.subsFor));
    if (p.subsAgainst !== undefined) add('Subs against', String(p.subsAgainst), String(subs.subsAgainst));
    const times = (n?: number) => (n && n > 1 ? ` ×${n}` : '');
    for (const t of p.techniques ?? []) {
      const have = s.techniques.find((x) => x.techniqueId === t.techniqueId);
      rows.push({ k: 'Technique', v: `${shownName(t.techniqueId)} · ${OUTCOME_LABEL[t.outcome]}${times(t.count)}`, ...(have && have.outcome !== t.outcome ? { was: OUTCOME_LABEL[have.outcome] } : {}) });
    }
    for (const o of p.positionOutcomes ?? []) rows.push({ k: o.outcome === 'stuck' ? 'Stuck in' : 'Escaped from', v: `${POSITION_LABEL[o.position]}${times(o.count)}` });
    const worked = (p.positions ?? []).filter((x) => !s.positions.includes(x) && !p.positionOutcomes?.some((o) => o.position === x));
    if (worked.length) rows.push({ k: 'Positions', v: worked.map((x) => POSITION_LABEL[x]).join(', ') });
    return rows;
  })();
  const unused = useMemo(() => (parsed ? unusedSentences(s.notes, TECHNIQUES) : []), [parsed]); // eslint-disable-line react-hooks/exhaustive-deps

  // said only while it is true: an untouched new entry still showing what was copied
  const copied = !isEdit && !d.note && from && s.durationMin === from.durationMin && s.rounds === from.rounds ? from : null;
  const canDictate = voiceOn && !!speechCtor();
  const recent = q ? [] : recentIds.filter((id) => !s.techniques.some((t) => t.techniqueId === id)).slice(0, 6);

  const dictate = () => {
    const C = speechCtor();
    if (!C) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new C();
    r.continuous = true; r.interimResults = false; r.lang = navigator.language || 'en-US';
    heard.current = 0;
    r.onresult = (e) => {
      const { text, done } = newSpeech(e, heard.current); // each event repeats everything heard so far
      heard.current = done;
      if (text) setNotes((notes) => (notes ? notes.trimEnd() + ' ' : '') + text);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <Sheet title={isEdit ? 'Edit session' : 'Log session'} onClose={leave} keepsTyping
      footer={asking
        ? <><button className="btn ghost grow" onClick={() => setAsking(false)}>Keep editing</button><button className="btn danger grow" onClick={() => { d.discard(); onClose(); }}>{isEdit ? 'Discard changes' : 'Discard entry'}</button></>
        : <><button className="btn ghost" onClick={() => (d.dirty ? setAsking(true) : onClose())}>{d.dirty ? 'Discard' : 'Cancel'}</button><button className="btn primary grow" onClick={save} disabled={saving}><ICheck size={20} />{isEdit ? 'Save changes' : 'Save session'}</button></>}>
      <div ref={topRef} className="fl-log">
        <DraftNote note={d.note === 'stale' && !isEdit ? 'restored' : d.note} onDiscard={() => { d.discard(); setParsed(null); }} />
        {isEdit && (
          <div className="fl-editing" role="note">
            <IEdit size={18} style={{ flex: 'none', color: 'var(--red)' }} />
            <div><b>Editing {fmtDate(s.date)}, {SESSION_LABEL[s.type].toLowerCase()}.</b> Saving replaces this journal entry. Techniques you add count toward your progress; what was already counted is not counted again.</div>
          </div>
        )}

        <div className="fl-log-sec">
          <div className="fl-log-when">
            <Chip on={dayIs(0)} onClick={() => set({ date: dayOf(0) })}>Today</Chip>
            <Chip on={dayIs(1)} onClick={() => set({ date: dayOf(1) })}>Yesterday</Chip>
            <input className={`chip${dayIs(0) || dayIs(1) ? '' : ' on'}`} type="date" aria-label="Session date" value={s.date.slice(0, 10)} min={EARLIEST_SESSION} max={localIso().slice(0, 10)}
              onChange={(e) => e.target.value && set({ date: e.target.value + 'T' + s.date.slice(11) })} style={{ colorScheme: dayIs(0) || dayIs(1) ? 'dark' : 'light' }} />
          </div>
          {dateProblem && <ErrorNote>{dateProblem}</ErrorNote>}
          <div className="chips scroll" role="group" aria-label="Session type">
            {TYPES.map((t) => <Chip key={t} on={s.type === t} onClick={() => set({ type: t })}>{SESSION_LABEL[t]}</Chip>)}
          </div>
        </div>

        <div className="fl-log-sec">
          <Seg label="Attire" value={s.attire} onChange={(v) => set({ attire: v })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
          <div className="fl-pair">
            <div className="field"><span className="field-l">Duration</span><Stepper label="Duration in minutes" value={s.durationMin} onChange={(v) => { if (v !== s.durationMin) set({ durationMin: stepDuration(s.durationMin, v > s.durationMin) }); }} min={MIN_DURATION} max={MAX_DURATION} step={DURATION_STEP} unit="MIN" /></div>
            <div className="field"><span className="field-l">Live rounds</span><Stepper label="Live rounds" value={s.rounds} onChange={(v) => set({ rounds: v })} min={0} max={40} /></div>
          </div>
          {copied && <p className="fl-hint">Duration and rounds copied from your last {SESSION_LABEL[copied.type].toLowerCase()}.</p>}
        </div>

        <div className="fl-log-sec">
          <div className="fl-sec"><span className="field-l">Techniques{s.techniques.length ? ` · ${s.techniques.length}` : ''}</span><span className="fl-hint">Tap what happened with each</span></div>
          {s.techniques.map((t) => (
            <div key={t.techniqueId} className="fl-tech">
              <div className="fl-tech-h">
                <span className="item-t grow">{shownName(t.techniqueId)}</span>
                <button className="icon-btn" aria-label={`Remove ${shownName(t.techniqueId)}`} onClick={() => dropTech(t.techniqueId)}><IClose size={18} /></button>
              </div>
              <div className="fl-outcomes" role="group" aria-label={`What happened with ${shownName(t.techniqueId)}`}>
                {OUTCOMES.map((o) => <button key={o} type="button" className={o === 'got-caught' ? 'caught' : undefined} aria-pressed={t.outcome === o} onClick={() => setTech(t.techniqueId, { outcome: o })}>{OUTCOME_LABEL[o]}</button>)}
              </div>
            </div>
          ))}
          <div className="search">
            <ISearch size={20} />
            <input className="input" placeholder="Add a technique" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search techniques to add" enterKeyHint="search" autoComplete="off" />
          </div>
          {results.length > 0 && (
            <div className="list">
              {results.map((t) => (
                <button key={t.id} className="item" style={{ minHeight: 48 }} onClick={() => addTech(t.id)} disabled={s.techniques.some((x) => x.techniqueId === t.id)}>
                  <span className="grow item-t">{sentenceCase(t.name)}</span><span className="tag">{s.techniques.some((x) => x.techniqueId === t.id) ? 'Added' : POSITION_LABEL[t.position]}</span>
                </button>
              ))}
            </div>
          )}
          {q.trim() && results.length === 0 && <p className="fl-hint">No technique matches “{q.trim()}”. Put it in the notes instead.</p>}
          {recent.length > 0 && (
            <div className="fl-recent" aria-label="Recently logged techniques">
              {recent.map((id) => <Chip key={id} onClick={() => addTech(id)}><span>+ {shownName(id)}</span></Chip>)}
            </div>
          )}
        </div>

        <div className="fl-log-sec">
          <Field label="Notes">
            <textarea className="textarea" rows={3} placeholder="What clicked, what did not. For example: 90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle." value={s.notes} onChange={(e) => { const v = e.target.value; setNotes(() => v); }} />
          </Field>
          <div className="fl-notes-actions">
            <button className="btn sm" onClick={runParse} disabled={!s.notes.trim()}><IBolt size={16} />Fill from notes</button>
            {canDictate && <button className="btn sm" aria-pressed={listening} onClick={dictate}><IMic size={16} />{listening ? 'Stop dictating' : 'Dictate'}</button>}
          </div>
          <p className="fl-hint">Fill from notes reads duration, rounds, moves and positions from what you wrote. Nothing changes until you apply it.{canDictate ? ' Dictate uses your browser’s speech recognition.' : ''}</p>
          {parsed && (
            <div className="fl-proposal" ref={proposalRef} role="region" aria-label="Proposed from your notes">
              <span className="label" style={{ color: 'var(--text)' }}>Proposed from your notes</span>
              {proposal.length > 0 ? (
                <div className="fl-sum">
                  {proposal.map((r, i) => <div key={i}><span className="k">{r.k}</span><span className="v">{r.was && <s>{r.was}</s>}{r.v}</span></div>)}
                </div>
              ) : !parsed.pending.length && !parsed.unknown.length && <p className="small muted">Nothing recognizable yet. Try phrases like “90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle choke”.</p>}
              {parsed.pending.map((p) => {
                const a = answers[p.key];
                const id = pendingTechnique(p, a);
                const outcome = pendingOutcome(p, a);
                return (
                  <div key={p.key} className="fl-tech" role="group" aria-label={`Not sure about ${p.text}`}>
                    <div className="fl-tech-h">
                      <span className="grow small">{a?.skip ? 'Left in the notes: ' : 'Not sure: '}<b>“{p.text}”</b></span>
                      <Chip on={a?.skip} onClick={() => answer(p.key, { skip: !a?.skip })}>Skip</Chip>
                    </div>
                    {!a?.skip && p.candidates.length > 1 && <>
                      <span className="fl-hint">Which one was it?</span>
                      <div className="chips">{p.candidates.map((c) => <Chip key={c} on={id === c} onClick={() => answer(p.key, { techniqueId: c })}>{shownName(c)}</Chip>)}</div>
                    </>}
                    {!a?.skip && (p.candidates.length === 1 || id) && <>
                      <span className="fl-hint">What happened with {shownName(id!)}?</span>
                      <div className="fl-outcomes" role="group" aria-label={`What happened with ${shownName(id!)}`}>
                        {OUTCOMES.map((o) => <button key={o} type="button" className={o === 'got-caught' ? 'caught' : undefined} aria-pressed={outcome === o} onClick={() => answer(p.key, { outcome: o })}>{OUTCOME_LABEL[o]}</button>)}
                      </div>
                    </>}
                  </div>
                );
              })}
              {parsed.unknown.length > 0 && <p className="small muted">Not in the technique library, so only kept in your notes: <b>{parsed.unknown.join(', ')}</b>.</p>}
              {unused.length > 0 && <p className="small muted">Nothing to fill in from: {unused.slice(0, 4).map((x) => `“${x.length > 90 ? x.slice(0, 89) + '…' : x}”`).join(' ')}{unused.length > 4 ? ` and ${unused.length - 4} more` : ''}</p>}
              <div className="row">
                <button className="btn ghost" onClick={() => setParsed(null)}>Dismiss</button>
                {(proposal.length > 0 || parsed.pending.length > 0) && <button className="btn grow" style={{ borderColor: 'var(--text)' }} onClick={acceptParse} disabled={resolved.open > 0}><ICheck size={18} />{resolved.open ? `${resolved.open} to answer or skip` : 'Apply to this session'}</button>}
              </div>
              <p className="fl-hint">Read on this device with simple text rules. Your notes stay as written, and nothing is saved until you press {isEdit ? 'Save changes' : 'Save session'}.</p>
            </div>
          )}
        </div>

        <div className="fl-log-sec">
          <Field label="Next time"><input className="input" placeholder="One thing to work on" value={s.next ?? ''} onChange={(e) => set({ next: e.target.value })} /></Field>
          {fromNotes && !s.next?.trim() && (
            <button type="button" className="btn sm st-wrap" style={{ alignSelf: 'flex-start', textTransform: 'none', letterSpacing: 0 }}
              onClick={() => set({ next: fromNotes.text, nextTechniqueIds: [...new Set([...(s.nextTechniqueIds ?? []), ...fromNotes.techniqueIds])] })}>
              Use from your notes: “{fromNotes.text.length > 80 ? fromNotes.text.slice(0, 79) + '…' : fromNotes.text}”
            </button>
          )}
          {nextChoices.length > 0 && (
            <div className="stack tight">
              <span className="fl-hint">Work on again</span>
              <div className="chips scroll" role="group" aria-label="Techniques to work on next">
                {nextChoices.map((id) => <Chip key={id} on={s.nextTechniqueIds?.includes(id)} onClick={() => set({ nextTechniqueIds: toggle(s.nextTechniqueIds, id) })}>{shownName(id)}</Chip>)}
              </div>
            </div>
          )}
        </div>

        <button type="button" className="hr-label label" onClick={() => setMore(!more)} aria-expanded={more} style={{ minHeight: 44, width: '100%' }}>
          <span className="row" style={{ gap: 6 }}>{more ? 'Fewer details' : 'Add details: positions, what went wrong, how it felt'}<IDown size={16} style={{ transform: more ? 'rotate(180deg)' : undefined }} /></span>
        </button>
        {more && (
          <div className="stack">
            <div className="fl-log-sec">
              <div className="fl-sec"><span className="field-l">Positions</span><span className="fl-hint">Tap where you were held, or got out</span></div>
              {HELD.map(({ outcome, label }) => (
                <div key={outcome} className="stack tight">
                  <span className="fl-hint">{label}</span>
                  <div className="chips scroll" role="group" aria-label={label}>
                    {HELD_IN.map((p) => (
                      <Chip key={p} red={outcome === 'stuck'} on={!!s.positionOutcomes?.some((o) => o.position === p && o.outcome === outcome)}
                        onClick={() => setForm((f) => ({ ...f, s: { ...f.s, positionOutcomes: togglePosition(f.s.positionOutcomes, p, outcome) } }))}>{POSITION_LABEL[p]}</Chip>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="fl-log-sec">
              <div className="fl-sec"><span className="field-l">What went wrong</span><span className="fl-hint">Optional</span></div>
              <div className="chips scroll" role="group" aria-label="What went wrong">
                {PROBLEMS.map((p) => <Chip key={p.id} red on={s.problems?.includes(p.id)} onClick={() => set({ problems: toggle(s.problems, p.id) })}>{p.short}</Chip>)}
              </div>
            </div>

            <div className="field">
              <div className="fl-sec"><span className="field-l">Intensity</span><span className="fl-hint">1 easy · 5 all out</span></div>
              <Dots label="Intensity, 1 easy to 5 all out" value={s.intensity} onChange={(v) => set({ intensity: v === s.intensity ? 0 : v })} />
            </div>
            <div className="field">
              <div className="fl-sec"><span className="field-l">How it felt</span><span className="fl-hint">1 rough · 5 great</span></div>
              <Dots label="How it felt, 1 rough to 5 great" value={s.feel} onChange={(v) => set({ feel: v === s.feel ? 0 : v })} />
            </div>
            <div className="fl-pair">
              <div className="field"><span className="field-l">Subs for</span><Stepper label="Submissions for" value={subs.subsFor} onChange={(v) => setSubs('subsFor', v)} max={50} /></div>
              <div className="field"><span className="field-l">Subs against</span><Stepper label="Submissions against" value={subs.subsAgainst} onChange={(v) => setSubs('subsAgainst', v)} max={50} /></div>
            </div>
            <p className="fl-hint">Counted from the techniques above until you change a number. Being swept or passed is not a submission.</p>
            <div className="stack tight">
              <span className="field-l">Positions worked</span>
              <div className="chips">{POSITIONS.map((p) => <Chip key={p} on={s.positions.includes(p)} onClick={() => togglePos(p)}>{POSITION_LABEL[p]}</Chip>)}</div>
            </div>
            <Field label="What went well"><input className="input" value={s.wins ?? ''} onChange={(e) => set({ wins: e.target.value })} /></Field>
            <Field label="What I struggled with"><input className="input" value={s.struggles ?? ''} onChange={(e) => set({ struggles: e.target.value })} /></Field>
            <div className="fl-pair">
              <Field label="Instructor"><input className="input" value={s.instructor ?? ''} onChange={(e) => set({ instructor: e.target.value })} /></Field>
              <Field label="Time"><input className="input" type="time" value={s.date.slice(11, 16)} onChange={(e) => e.target.value && set({ date: s.date.slice(0, 11) + e.target.value + ':00' })} style={{ colorScheme: 'dark' }} /></Field>
            </div>
            {(plans.length > 0 || s.planId) && (
              <Field label="Game plan used">
                <select className="select" value={s.planId ?? ''} onChange={(e) => set({ planId: e.target.value })}>
                  <option value="">None</option>
                  {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  {s.planId && !plans.some((p) => p.id === s.planId) && <option value={s.planId}>A plan that is no longer there</option>}
                </select>
              </Field>
            )}
            {(carriesOn.length > 0 || s.previousSessionId) && (
              <Field label="Carries on from" hint="An earlier session on the same thing">
                <select className="select" value={s.previousSessionId ?? ''} onChange={(e) => set({ previousSessionId: e.target.value })}>
                  <option value="">Nothing</option>
                  {carriesOn.map(({ session, shared }) => <option key={session.id} value={session.id}>{`${fmtDate(session.date)} · ${shared.slice(0, 2).join(', ') || SESSION_LABEL[session.type]}`}</option>)}
                </select>
              </Field>
            )}
            <Field label="Tags" hint="Comma separated"><input className="input" value={tags} onChange={(e) => { const v = e.target.value; setForm((f) => ({ ...f, tags: v })); }} onBlur={() => setForm((f) => ({ ...f, tags: parseTags(f.tags).join(', ') }))} /></Field>
          </div>
        )}
      </div>
    </Sheet>
  );
}
