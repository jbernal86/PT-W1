// Global "LOG" sheet. Built for speed: defaults come from the last session, so a normal class is LOG → SAVE.
import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_ARTIFACT } from '../app/env';
import { db, kvGet, localIso, useLive } from '../data/db';
import { blankSession, saveSession } from '../data/actions';
import { OUTCOME_LABEL, POSITION_LABEL, SESSION_LABEL, type PositionId, type Session, type SessionTechnique, type SessionType, type TechniqueOutcome } from '../data/types';
import { TECHNIQUES, searchTechniques, techniqueName } from '../data/techniques';
import { parseLog, type ParsedLog } from '../logic/voiceParse';
import { useUI } from '../app/store';
import { Chip, Dots, Field, Seg, Sheet, Stepper, useToast } from '../ui/kit';
import { IBolt, ICheck, IClose, IMic, ISearch } from '../ui/icons';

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
  const isEdit = !!logEditId;

  useEffect(() => { kvGet('voice.enabled', false).then(setVoiceOn); }, []);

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
    toast('Applied — check it over, then save');
  };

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
      <div className="stack">
        <div className="chips">
          <Chip on={dayIs(0)} onClick={() => set({ date: dayOf(0) })}>Today</Chip>
          <Chip on={dayIs(1)} onClick={() => set({ date: dayOf(1) })}>Yesterday</Chip>
          <input className="chip" type="date" aria-label="Session date" value={s.date.slice(0, 10)} max={localIso().slice(0, 10)}
            onChange={(e) => e.target.value && set({ date: e.target.value + 'T' + s.date.slice(11) })} style={{ colorScheme: 'dark' }} />
        </div>
        <div className="chips">
          {TYPES.map((t) => <Chip key={t} on={s.type === t} onClick={() => set({ type: t })}>{SESSION_LABEL[t]}</Chip>)}
        </div>
        <Seg label="Attire" value={s.attire} onChange={(v) => set({ attire: v })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
      </div>

      <div className="grid-2">
        <div className="field"><span className="field-l">Duration</span><Stepper label="Duration in minutes" value={s.durationMin} onChange={(v) => set({ durationMin: v })} min={5} max={480} step={15} unit="MIN" /></div>
        <div className="field"><span className="field-l">Live rounds</span><Stepper label="Live rounds" value={s.rounds} onChange={(v) => set({ rounds: v })} min={0} max={40} /></div>
      </div>
      <div className="grid-2">
        <div className="field"><span className="field-l">Intensity</span><Dots label="Intensity, 1 easy to 5 all out" value={s.intensity} onChange={(v) => set({ intensity: v })} /></div>
        <div className="field"><span className="field-l">How it felt</span><Dots label="How it felt, 1 rough to 5 great" value={s.feel} onChange={(v) => set({ feel: v })} /></div>
      </div>

      <div className="stack tight">
        <span className="field-l">Techniques</span>
        {s.techniques.length > 0 && (
          <div className="list">
            {s.techniques.map((t) => (
              <div key={t.techniqueId} style={{ padding: '10px 12px' }}>
                <div className="row between">
                  <span className="item-t">{techniqueName(t.techniqueId)}</span>
                  <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Remove ${techniqueName(t.techniqueId)}`} onClick={() => dropTech(t.techniqueId)}><IClose size={18} /></button>
                </div>
                <div className="chips" style={{ marginTop: 6 }}>
                  {OUTCOMES.map((o) => <button key={o} className={`chip${o === 'got-caught' ? ' red' : ''}`} style={{ minHeight: 38, fontSize: 13, padding: '0 9px' }} aria-pressed={t.outcome === o} onClick={() => setTech(t.techniqueId, { outcome: o })}>{OUTCOME_LABEL[o]}</button>)}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="search">
          <ISearch size={20} />
          <input className="input" placeholder="Add a technique" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search techniques to add" />
        </div>
        {results.length > 0 && (
          <div className="list">
            {results.map((t) => (
              <button key={t.id} className="item" style={{ minHeight: 48 }} onClick={() => addTech(t.id)}>
                <span className="grow item-t">{t.name}</span><span className="tag">{POSITION_LABEL[t.position]}</span>
              </button>
            ))}
          </div>
        )}
        {!q && recentIds.filter((id) => !s.techniques.some((t) => t.techniqueId === id)).length > 0 && (
          <div className="chips">
            {recentIds.filter((id) => !s.techniques.some((t) => t.techniqueId === id)).slice(0, 6).map((id) => <Chip key={id} onClick={() => addTech(id)}>+ {techniqueName(id)}</Chip>)}
          </div>
        )}
      </div>

      <Field label="Notes">
        <textarea className="textarea" placeholder="What clicked, what did not. You can also dictate with your keyboard's mic, then tap Fill from notes." value={s.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <div className="row wrap">
        <button className="btn sm" onClick={runParse} disabled={!s.notes.trim()}><IBolt size={16} />Fill from notes</button>
        {voiceOn && speechCtor() && (
          <button className="btn sm" aria-pressed={listening} onClick={dictate}><IMic size={16} />{listening ? 'Stop' : 'Dictate'}</button>
        )}
        <button className="btn sm quiet" onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Fewer fields' : 'More fields'}</button>
      </div>
      {parsed && (
        <div className="panel raised stack tight">
          <span className="label">Proposed from your notes</span>
          {parsed.understood.length ? (
            <ul className="prose small">{parsed.understood.map((u, i) => <li key={i} style={{ textTransform: 'capitalize' }}>{u}</li>)}</ul>
          ) : <p className="small muted">Nothing recognisable yet. Try phrases like “90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle choke”.</p>}
          <div className="row">
            <button className="btn sm ghost" onClick={() => setParsed(null)}>Dismiss</button>
            {parsed.understood.length > 0 && <button className="btn sm" onClick={acceptParse}><ICheck size={16} />Apply</button>}
          </div>
          <p className="tiny dim">Parsed on this device with simple text rules. Nothing is saved until you press Save.</p>
        </div>
      )}

      {more && (
        <div className="stack">
          <div className="hr-label label">More</div>
          <div className="grid-2">
            <div className="field"><span className="field-l">Subs for</span><Stepper label="Submissions for" value={s.subsFor} onChange={(v) => set({ subsFor: v })} max={50} /></div>
            <div className="field"><span className="field-l">Subs against</span><Stepper label="Submissions against" value={s.subsAgainst} onChange={(v) => set({ subsAgainst: v })} max={50} /></div>
          </div>
          <div className="stack tight">
            <span className="field-l">Positions worked</span>
            <div className="chips">{POSITIONS.map((p) => <Chip key={p} on={s.positions.includes(p)} onClick={() => togglePos(p)}>{POSITION_LABEL[p]}</Chip>)}</div>
          </div>
          <Field label="What went well"><input className="input" value={s.wins ?? ''} onChange={(e) => set({ wins: e.target.value })} /></Field>
          <Field label="What I struggled with"><input className="input" value={s.struggles ?? ''} onChange={(e) => set({ struggles: e.target.value })} /></Field>
          <div className="grid-2">
            <Field label="Instructor"><input className="input" value={s.instructor ?? ''} onChange={(e) => set({ instructor: e.target.value })} /></Field>
            <Field label="Time"><input className="input" type="time" value={s.date.slice(11, 16)} onChange={(e) => e.target.value && set({ date: s.date.slice(0, 11) + e.target.value + ':00' })} style={{ colorScheme: 'dark' }} /></Field>
          </div>
          <Field label="Tags" hint="Comma separated"><input className="input" value={s.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
        </div>
      )}
    </Sheet>
  );
}
