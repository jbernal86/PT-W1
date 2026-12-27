// Global "LOG" sheet. Built for speed with one thumb: defaults come from the last session, so a normal class is LOG, SAVE.
// Field order follows how often each thing changes: when, what kind, what you worked on, how it went, then the rest.
import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_ARTIFACT } from '../app/env';
import { db, kvGet, localIso, useLive } from '../data/db';
import { blankSession, saveSession } from '../data/actions';
import { OUTCOME_LABEL, POSITION_LABEL, SESSION_LABEL, type PositionId, type Session, type SessionTechnique, type SessionType, type TechniqueOutcome } from '../data/types';
import { TECHNIQUES, searchTechniques, techniqueName } from '../data/techniques';
import { parseLog, type ParsedLog } from '../logic/voiceParse';
import { useUI } from '../app/store';
import { Chip, Dots, Field, Seg, Sheet, Stepper, fmtDate, useToast } from '../ui/kit';
import { IBolt, ICheck, IClose, IDown, IEdit, IMic, ISearch } from '../ui/icons';
import '../styles/flows.css';

const TYPES: SessionType[] = ['class', 'open-mat', 'drilling', 'private', 'competition', 'seminar', 'solo', 'conditioning'];
const OUTCOMES: TechniqueOutcome[] = ['learned', 'drilled', 'hit', 'attempted', 'got-caught', 'defended'];
const POSITIONS: PositionId[] = ['standing', 'closed-guard', 'open-guard', 'half-guard', 'side-control', 'mount', 'back-control', 'turtle', 'leg-entanglement'];

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string };
const speechCtor = (): (new () => Rec) | null => {
  if (IS_ARTIFACT) return null; // the Claude app's frame refuses the microphone
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export function QuickLog() {
  const { logDraft, logEditId, closeLog } = useUI();
  const toast = useToast();
  const recentIds = useLive(async () => {
    const ss = await db.sessions.orderBy('date').reverse().limit(6).toArray();
    const seen: string[] = [];
    for (const s of ss) for (const t of s.techniques) if (!seen.includes(t.techniqueId)) seen.push(t.techniqueId);
    return seen.slice(0, 8);
  }, [], [] as string[]);

  const [s, setS] = useState<Session | null>(null);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const [parsed, setParsed] = useState<ParsedLog | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const proposalRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const isEdit = !!logEditId;

  useEffect(() => { kvGet('voice.enabled', false).then(setVoiceOn); }, []);
  useEffect(() => () => { rec.current?.stop(); }, []);
  useEffect(() => { if (parsed) proposalRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [parsed]);

  // start from the last session's shape so a routine class is two taps
  useEffect(() => {
    let alive = true;
    (async () => {
      if (s) return;
      if (logEditId) {
        const existing = await db.sessions.get(logEditId);
        if (alive && existing) { setS(existing); setMore(true); }
        return;
      }
      const prev = await db.sessions.orderBy('date').last();
      if (!alive) return;
      setS(blankSession({ ...(prev ? { type: prev.type === 'competition' ? 'class' : prev.type, attire: prev.attire, durationMin: prev.durationMin, rounds: prev.rounds } : {}), ...logDraft }));
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logEditId]);

  const results = useMemo(() => (q.trim() ? searchTechniques({ q }).slice(0, 8) : []), [q]);
  if (!s) return null;
  const set = (patch: Partial<Session>) => setS({ ...s, ...patch });

  const addTech = (id: string, outcome: TechniqueOutcome = 'drilled') => {
    if (s.techniques.some((t) => t.techniqueId === id)) return;
    set({ techniques: [...s.techniques, { techniqueId: id, outcome }] });
    setQ('');
  };
  const setTech = (id: string, patch: Partial<SessionTechnique>) => set({ techniques: s.techniques.map((t) => (t.techniqueId === id ? { ...t, ...patch } : t)) });
  const dropTech = (id: string) => set({ techniques: s.techniques.filter((t) => t.techniqueId !== id) });
  const togglePos = (p: PositionId) => set({ positions: s.positions.includes(p) ? s.positions.filter((x) => x !== p) : [...s.positions, p] });

  const dayOf = (offset: number) => { const d = new Date(); d.setDate(d.getDate() - offset); return localIso(d); };
  const dayIs = (offset: number) => s.date.slice(0, 10) === dayOf(offset).slice(0, 10);

  const save = async () => {
    const got = s.techniques.filter((t) => t.outcome === 'got-caught').length;
    const hit = s.techniques.filter((t) => t.outcome === 'hit' && TECHNIQUES.find((x) => x.id === t.techniqueId)?.category === 'submission').length;
    await saveSession({ ...s, subsAgainst: Math.max(s.subsAgainst, more ? 0 : got), subsFor: Math.max(s.subsFor, more ? 0 : hit) }, !isEdit);
    toast(isEdit ? 'Session updated' : 'Session logged');
    closeLog();
  };

  const runParse = () => {
    if (!s.notes.trim()) return;
    setParsed(parseLog(s.notes, TECHNIQUES));
  };
  const acceptParse = () => {
    if (!parsed) return;
    const p = parsed.patch;
    const merged = [...s.techniques];
    for (const t of p.techniques ?? []) if (!merged.some((x) => x.techniqueId === t.techniqueId)) merged.push(t);
    set({ ...p, techniques: merged });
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
    if (p.intensity !== undefined) add('Intensity', `${p.intensity} of 5`, `${s.intensity} of 5`);
    if (p.feel !== undefined) add('How it felt', `${p.feel} of 5`, `${s.feel} of 5`);
    if (p.subsFor !== undefined) add('Subs for', String(p.subsFor), String(s.subsFor));
    if (p.subsAgainst !== undefined) add('Subs against', String(p.subsAgainst), String(s.subsAgainst));
    for (const t of p.techniques ?? []) {
      const have = s.techniques.some((x) => x.techniqueId === t.techniqueId);
      rows.push({ k: have ? 'Already added' : 'Technique', v: `${techniqueName(t.techniqueId)} · ${OUTCOME_LABEL[t.outcome]}` });
    }
    return rows;
  })();

  const canDictate = voiceOn && !!speechCtor();
  const recent = q ? [] : recentIds.filter((id) => !s.techniques.some((t) => t.techniqueId === id)).slice(0, 6);

  const dictate = () => {
    const C = speechCtor();
    if (!C) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new C();
    r.continuous = true; r.interimResults = false; r.lang = navigator.language || 'en-US';
    r.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + ' ';
      setS((cur) => (cur ? { ...cur, notes: (cur.notes ? cur.notes.trimEnd() + ' ' : '') + text.trim() } : cur));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <Sheet title={isEdit ? 'Edit session' : 'Log session'} onClose={closeLog}
      footer={<><button className="btn ghost" onClick={closeLog}>Cancel</button><button className="btn primary grow" onClick={save}><ICheck size={20} />{isEdit ? 'Save changes' : 'Save session'}</button></>}>
      <div ref={topRef} className="fl-log">
        {isEdit && (
          <div className="fl-editing" role="note">
            <IEdit size={18} style={{ flex: 'none', color: 'var(--red)' }} />
            <div><b>Editing {fmtDate(s.date)}, {SESSION_LABEL[s.type].toLowerCase()}.</b> Saving replaces this journal entry. Technique progress already counted from it stays as it is.</div>
          </div>
        )}

        <div className="fl-log-sec">
          <div className="fl-log-when">
            <Chip on={dayIs(0)} onClick={() => set({ date: dayOf(0) })}>Today</Chip>
            <Chip on={dayIs(1)} onClick={() => set({ date: dayOf(1) })}>Yesterday</Chip>
            <input className={`chip${dayIs(0) || dayIs(1) ? '' : ' on'}`} type="date" aria-label="Session date" value={s.date.slice(0, 10)} max={localIso().slice(0, 10)}
              onChange={(e) => e.target.value && set({ date: e.target.value + 'T' + s.date.slice(11) })} style={{ colorScheme: dayIs(0) || dayIs(1) ? 'dark' : 'light' }} />
          </div>
          <div className="chips scroll" role="group" aria-label="Session type">
            {TYPES.map((t) => <Chip key={t} on={s.type === t} onClick={() => set({ type: t })}>{SESSION_LABEL[t]}</Chip>)}
          </div>
        </div>

        <div className="fl-log-sec">
          <Seg label="Attire" value={s.attire} onChange={(v) => set({ attire: v })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
          <div className="fl-pair">
            <div className="field"><span className="field-l">Duration</span><Stepper label="Duration in minutes" value={s.durationMin} onChange={(v) => set({ durationMin: v })} min={5} max={480} step={15} unit="MIN" /></div>
            <div className="field"><span className="field-l">Live rounds</span><Stepper label="Live rounds" value={s.rounds} onChange={(v) => set({ rounds: v })} min={0} max={40} /></div>
          </div>
        </div>

        <div className="fl-log-sec">
          <div className="fl-sec"><span className="field-l">Techniques{s.techniques.length ? ` · ${s.techniques.length}` : ''}</span><span className="fl-hint">Tap what happened with each</span></div>
          {s.techniques.map((t) => (
            <div key={t.techniqueId} className="fl-tech">
              <div className="fl-tech-h">
                <span className="item-t grow">{techniqueName(t.techniqueId)}</span>
                <button className="icon-btn" style={{ width: 40, height: 40 }} aria-label={`Remove ${techniqueName(t.techniqueId)}`} onClick={() => dropTech(t.techniqueId)}><IClose size={18} /></button>
              </div>
              <div className="fl-outcomes" role="group" aria-label={`What happened with ${techniqueName(t.techniqueId)}`}>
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
                  <span className="grow item-t">{t.name}</span><span className="tag">{s.techniques.some((x) => x.techniqueId === t.id) ? 'Added' : POSITION_LABEL[t.position]}</span>
                </button>
              ))}
            </div>
          )}
          {q.trim() && results.length === 0 && <p className="fl-hint">No technique matches “{q.trim()}”. Put it in the notes instead.</p>}
          {recent.length > 0 && (
            <div className="fl-recent" aria-label="Recently logged techniques">
              {recent.map((id) => <Chip key={id} onClick={() => addTech(id)}><span>+ {techniqueName(id)}</span></Chip>)}
            </div>
          )}
        </div>

        <div className="field">
          <div className="fl-sec"><span className="field-l">Intensity</span><span className="fl-hint">1 easy · 5 all out</span></div>
          <Dots label="Intensity, 1 easy to 5 all out" value={s.intensity} onChange={(v) => set({ intensity: v })} />
        </div>
        <div className="field">
          <div className="fl-sec"><span className="field-l">How it felt</span><span className="fl-hint">1 rough · 5 great</span></div>
          <Dots label="How it felt, 1 rough to 5 great" value={s.feel} onChange={(v) => set({ feel: v })} />
        </div>

        <div className="fl-log-sec">
          <Field label="Notes">
            <textarea className="textarea" rows={3} placeholder="What clicked, what did not. For example: 90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle." value={s.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <div className="fl-notes-actions">
            <button className="btn sm" onClick={runParse} disabled={!s.notes.trim()}><IBolt size={16} />Fill from notes</button>
            {canDictate && <button className="btn sm" aria-pressed={listening} onClick={dictate}><IMic size={16} />{listening ? 'Stop dictating' : 'Dictate'}</button>}
          </div>
          <p className="fl-hint">Fill from notes proposes the duration, rounds, attire and techniques it finds in what you wrote. You review it before anything changes.{canDictate ? ' Dictate types what you say into the notes, using your browser’s speech recognition.' : ' To speak instead of typing, use the microphone key on your keyboard.'}</p>
          {parsed && (
            <div className="fl-proposal" ref={proposalRef} role="region" aria-label="Proposed from your notes">
              <span className="label" style={{ color: 'var(--text)' }}>Proposed from your notes</span>
              {proposal.length > 0 ? (
                <div className="fl-sum">
                  {proposal.map((r, i) => <div key={i}><span className="k">{r.k}</span><span className="v">{r.was && <s>{r.was}</s>}{r.v}</span></div>)}
                </div>
              ) : <p className="small muted">Nothing recognisable yet. Try phrases like “90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle choke”.</p>}
              <div className="row">
                <button className="btn ghost" onClick={() => setParsed(null)}>Dismiss</button>
                {proposal.length > 0 && <button className="btn grow" style={{ borderColor: 'var(--text)' }} onClick={acceptParse}><ICheck size={18} />Apply to this session</button>}
              </div>
              <p className="fl-hint">Read on this device with simple text rules. Your notes stay as written, and nothing is saved until you press {isEdit ? 'Save changes' : 'Save session'}.</p>
            </div>
          )}
        </div>

        <button type="button" className="hr-label label" onClick={() => setMore(!more)} aria-expanded={more} style={{ minHeight: 44, width: '100%' }}>
          <span className="row" style={{ gap: 6 }}>{more ? 'Fewer fields' : 'More fields'}<IDown size={16} style={{ transform: more ? 'rotate(180deg)' : undefined }} /></span>
        </button>
        {more && (
          <div className="stack">
            <div className="fl-pair">
              <div className="field"><span className="field-l">Subs for</span><Stepper label="Submissions for" value={s.subsFor} onChange={(v) => set({ subsFor: v })} max={50} /></div>
              <div className="field"><span className="field-l">Subs against</span><Stepper label="Submissions against" value={s.subsAgainst} onChange={(v) => set({ subsAgainst: v })} max={50} /></div>
            </div>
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
            <Field label="Tags" hint="Comma separated"><input className="input" value={s.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
          </div>
        )}
      </div>
    </Sheet>
  );
}
