// MY GAME: what you choose to do, beside what your log shows, the places where your game does not connect (with
// several options, never one answer), and your plans for gi, no-gi, competition, open mat and objectives.
import { useMemo, useState } from 'react';
import { cameFrom, href } from '../../app/router';
import { useStoredProgress, useStoredSessions } from '../../app/useCoach';
import { db, useLive, useProfile } from '../../data/db';
import { patchProgress } from '../../data/actions';
import { CURRICULUM } from '../../data/curriculum';
import { loadMyGame, saveMyGame } from '../../data/myGameStore';
import { TECHNIQUES, techniqueById } from '../../data/techniques';
import { POSITION_LABEL, PROFICIENCY_LABEL, type GamePlan, type PlanContext, type PositionId } from '../../data/types';
import { gameOptions, myGameView, planGaps, plansFor, PLAN_CONTEXT_LABEL, type GameItem, type LogPosition, type MyGame } from '../../logic/myGame';
import { Chip, Collapsible, PageHeader, PageSkeleton, Seg, Section, Sheet, useSave } from '../../ui/kit';
import { TechRow, plural } from '../../ui/study';
import { sentenceCase } from '../../ui/names';
import { withShownNames } from '../../ui/shownNames';
import { IChevron, ICheck, IPlus, ISearch, ITree } from '../../ui/icons';
import '../../styles/study.css';

type ListKey = 'passing' | 'controls' | 'escapes' | 'submissions';
type PosKey = 'startPosition' | 'guard';
type ManyKey = 'strongest' | 'weakest';
type Picking = { key: ListKey } | { key: PosKey } | { key: ManyKey } | null;

const LABEL: Record<ListKey | PosKey | ManyKey, string> = {
  startPosition: 'Where you like to start', guard: 'Your guard', passing: 'How you pass', controls: 'Where you hold',
  escapes: 'How you escape', submissions: 'What you finish with', strongest: 'Your strongest positions', weakest: 'Your weakest positions',
};
const POSITIONS = Object.keys(POSITION_LABEL) as PositionId[];

function Picker({ picking, game, options, onClose, onSave }: {
  picking: NonNullable<Picking>; game: MyGame; options: ReturnType<typeof gameOptions>; onClose: () => void; onSave: (next: MyGame) => Promise<boolean>;
}) {
  const [q, setQ] = useState('');
  const { key } = picking;
  if (key === 'startPosition' || key === 'guard') {
    const list = key === 'guard' ? options.guards : options.startPositions;
    const set = async (p?: PositionId) => {
      const next = { ...game };
      if (p) next[key] = p; else delete next[key];
      if (await onSave(next)) onClose();
    };
    return (
      <Sheet title={LABEL[key]} onClose={onClose}>
        <div className="chips" role="group" aria-label={LABEL[key]}>
          {list.map((p) => <Chip key={p} on={game[key] === p} onClick={() => { void set(p); }}>{POSITION_LABEL[p]}</Chip>)}
          {game[key] && <button type="button" className="btn sm quiet" onClick={() => { void set(); }}>No preference</button>}
        </div>
      </Sheet>
    );
  }
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  if (key === 'strongest' || key === 'weakest') {
    return (
      <Sheet title={LABEL[key]} onClose={onClose} footer={<button className="btn primary block" onClick={onClose}>Done</button>}>
        <div className="chips" role="group" aria-label={LABEL[key]}>
          {POSITIONS.map((p) => <Chip key={p} on={game[key].includes(p)} onClick={() => { void onSave({ ...game, [key]: toggle(game[key], p) }); }}>{POSITION_LABEL[p]}</Chip>)}
        </div>
      </Sheet>
    );
  }
  const words = q.trim().toLowerCase();
  const list = options[key].filter((t) => !words || t.name.toLowerCase().includes(words));
  return (
    <Sheet title={LABEL[key]} onClose={onClose} footer={<button className="btn primary block" onClick={onClose}>Done · {game[key].length} chosen</button>}>
      <div className="search"><ISearch size={20} /><input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search techniques" /></div>
      <div className="list">
        {list.map((t) => {
          const on = game[key].includes(t.id);
          return (
            <button key={t.id} type="button" className="item" aria-pressed={on} onClick={() => { void onSave({ ...game, [key]: toggle(game[key], t.id) }); }}>
              <span className="grow item-t">{sentenceCase(t.name)}</span>
              {on ? <ICheck size={18} style={{ color: 'var(--ok)' }} /> : <IPlus size={18} style={{ color: 'var(--text-3)' }} />}
            </button>
          );
        })}
      </div>
      {!list.length && <p className="small muted">Nothing matches.</p>}
    </Sheet>
  );
}

function Choice({ label, value, onPick }: { label: string; value: string; onPick: () => void }) {
  return (
    <button type="button" className="item" onClick={onPick}>
      <span className="grow"><span className="item-s" style={{ display: 'block' }}>{label}</span><span className="item-t" style={{ display: 'block', color: value ? undefined : 'var(--text-3)' }}>{value || 'Choose'}</span></span>
      <IChevron className="chev" size={18} />
    </button>
  );
}

function Positions({ title, yours, log, onPick }: { title: string; yours: PositionId[]; log: LogPosition[]; onPick: () => void }) {
  return (
    <div className="stack tight">
      <div className="list"><Choice label={title} value={yours.map((p) => POSITION_LABEL[p]).join(', ')} onPick={onPick} /></div>
      {log.length > 0 && (
        <ul className="stack tight" style={{ paddingLeft: 2 }}>
          {log.map((l) => <li key={l.position} className="small muted"><b style={{ color: 'var(--text)' }}>{POSITION_LABEL[l.position]}</b> in your log: {withShownNames(l.evidence)}</li>)}
        </ul>
      )}
    </div>
  );
}

const names = (list: GameItem[] | string[]) => list.map((x) => sentenceCase(typeof x === 'string' ? techniqueById(x)?.name ?? x : x.name)).join(', ');
const GAPS_SHOWN = 4;

function Plans({ plans }: { plans: GamePlan[] }) {
  const [context, setContext] = useState<PlanContext | 'all'>('all');
  const [attire, setAttire] = useState<'both' | 'gi' | 'nogi'>('both');
  const shown = plansFor(plans, { ...(context === 'all' ? {} : { context }), ...(attire === 'both' ? {} : { attire }) });
  return (
    <Section title="Plans" count={plans.length || undefined} tight>
      {plans.length > 0 && (
        <>
          <div className="chips scroll" role="group" aria-label="Plans for">
            <Chip on={context === 'all'} onClick={() => setContext('all')}>All</Chip>
            {(Object.keys(PLAN_CONTEXT_LABEL) as PlanContext[]).map((c) => <Chip key={c} on={context === c} onClick={() => setContext(c)}>{PLAN_CONTEXT_LABEL[c]}</Chip>)}
          </div>
          <Seg small label="Attire" value={attire} onChange={setAttire} options={[{ value: 'both', label: 'Any' }, { value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
        </>
      )}
      {shown.length > 0 ? (
        <div className="list">
          {shown.map((p) => {
            const gaps = planGaps(p, TECHNIQUES);
            return (
              <a key={p.id} className="item" href={href('/game/' + p.id)}>
                <div className="grow">
                  <div className="item-t">{p.name}</div>
                  <div className="item-s">{PLAN_CONTEXT_LABEL[p.context ?? 'general']} · {p.attire === 'gi' ? 'Gi' : p.attire === 'nogi' ? 'No-gi' : 'Gi and no-gi'}{p.objective ? ` · ${p.objective}` : ''}</div>
                  {gaps.length > 0 && <div className="item-s">{plural(gaps.length, 'loose end')}: {withShownNames(gaps[0].text)}</div>}
                </div>
                <IChevron className="chev" size={18} />
              </a>
            );
          })}
        </div>
      ) : <p className="small muted">{plans.length ? 'No plan for this yet.' : 'A plan maps what you do from a position and what happens next: one for the gi, one for no-gi, one for a tournament or one objective.'}</p>}
      <div className="st-actions">
        <a className="btn sm primary" href={href(`/game?new=${context === 'all' ? 'general' : context}`)}><IPlus size={16} />New plan</a>
        {plans.length > 0 && <a className="btn sm quiet" href={href('/game')}><ITree size={16} />All plans</a>}
      </div>
    </Section>
  );
}

export function MyGameScreen() {
  const [from] = useState(() => cameFrom('/game/mine', '/home'));
  const profile = useProfile();
  const progress = useStoredProgress();
  const sessions = useStoredSessions();
  const game = useLive(() => loadMyGame(TECHNIQUES), []);
  const plans = useLive(() => db.gamePlans.orderBy('updatedAt').reverse().toArray(), []);
  const write = useSave();
  const [picking, setPicking] = useState<Picking>(null);
  const [allGaps, setAllGaps] = useState(false);
  const view = useMemo(() => (profile && progress && sessions && game
    ? myGameView({ game, progress, sessions, techniques: TECHNIQUES, curriculum: CURRICULUM, rank: profile.rank, now: new Date() }) : null), [profile, progress, sessions, game]);
  const options = useMemo(() => (profile ? gameOptions(TECHNIQUES, profile.rank, CURRICULUM) : null), [profile]);
  if (!view || !options || !plans) return <PageSkeleton />;
  const g = view.game;
  const save = (next: MyGame) => write(() => saveMyGame(next));
  const gaps = allGaps ? view.gaps : view.gaps.slice(0, GAPS_SHOWN);
  // gaps mean something once there are two choices to connect
  const chosen = [g.startPosition, g.guard].filter(Boolean).length + g.passing.length + g.controls.length + g.escapes.length + g.submissions.length;

  return (
    <div className="page">
      <PageHeader title="My game" back={from} sub="What you choose to do, and how it connects" actions={<a className="btn sm" href={href('/game')}><ITree size={16} />Plans</a>} />
      {view.youthNote && <div className="note warn" role="note"><div>{view.youthNote}</div></div>}

      <Section title="Your choices" tight>
        <div className="list">
          {(['startPosition', 'guard'] as const).map((k) => <Choice key={k} label={LABEL[k]} value={g[k] ? POSITION_LABEL[g[k]!] : ''} onPick={() => setPicking({ key: k })} />)}
          {(['passing', 'controls', 'escapes', 'submissions'] as const).map((k) => <Choice key={k} label={LABEL[k]} value={names(g[k])} onPick={() => setPicking({ key: k })} />)}
        </div>
        {view.empty && <p className="small muted">Choose a few, or tap “Add to my game” on any technique. Gaps are pointed out once you have two choices.</p>}
      </Section>

      {chosen >= 2 && view.gaps.length > 0 && (
        <Section title="Gaps" count={view.gaps.length} tight>
          <ul className="st-questions">
            {gaps.map((gap) => (
              <li key={gap.id}>
                <p>{withShownNames(gap.text)}</p>
                <div className="list" style={{ alignSelf: 'stretch' }}>
                  {gap.suggestions.slice(0, 3).map((x) => (
                    <div key={x.id} className="st-pair">
                      <a className="item" href={href('/learn/t/' + x.id)} style={{ minHeight: 48 }}><span className="grow item-t">{sentenceCase(x.name)}</span>{x.demoId && <span className="tag">3D</span>}<IChevron className="chev" size={18} /></a>
                      <button type="button" className="btn sm" aria-label={`Add ${x.name} to my game`} onClick={() => { void write(() => patchProgress(x.id, { inGame: true }), 'Added to my game'); }}><IPlus size={16} />Add</button>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {view.gaps.length > GAPS_SHOWN && <button type="button" className="btn sm quiet" style={{ alignSelf: 'flex-start' }} onClick={() => setAllGaps(!allGaps)}>{allGaps ? 'Show fewer' : `Show all ${view.gaps.length}`}</button>}
          <p className="tiny dim">These are options, not a style you have to copy.</p>
        </Section>
      )}

      <Section title="Strong and weak" tight>
        <Positions title={LABEL.strongest} yours={view.strongest.yours} log={view.strongest.log} onPick={() => setPicking({ key: 'strongest' })} />
        <Positions title={LABEL.weakest} yours={view.weakest.yours} log={view.weakest.log} onPick={() => setPicking({ key: 'weakest' })} />
        <p className="tiny dim">{view.logSample.enough ? `The log lines use ${plural(view.logSample.sessions, 'mat session')} from the last ${view.logSample.windowDays} days.` : `Your log shows a pattern once it holds enough sessions: ${plural(view.logSample.sessions, 'mat session')} in the last ${view.logSample.windowDays} days so far.`}</p>
      </Section>

      {(view.reliable.length > 0 || view.developing.length > 0) && (
        <div className="folds">
          {view.developing.length > 0 && (
            <Collapsible title="Still developing" meta={view.developing.length}>
              <div className="list">{view.developing.map((t) => <TechRow key={t.id} id={t.id} name={t.name} sub={PROFICIENCY_LABEL[t.state]} demoId={t.demoId} />)}</div>
            </Collapsible>
          )}
          {view.reliable.length > 0 && (
            <Collapsible title="Reliable" meta={view.reliable.length}>
              <div className="list">{view.reliable.map((t) => <TechRow key={t.id} id={t.id} name={t.name} demoId={t.demoId} />)}</div>
            </Collapsible>
          )}
        </div>
      )}

      <Plans plans={plans} />
      {picking && <Picker picking={picking} game={g} options={options} onClose={() => setPicking(null)} onSave={save} />}
    </div>
  );
}
