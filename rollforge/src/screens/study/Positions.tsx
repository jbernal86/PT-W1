// POSITIONS: pick a position and a side; see what matters first there, your ways forward, what they can do to you and
// what follows, each linked to its record and its demonstration. Everything comes from logic/positionExplorer.ts.
import { useEffect, useMemo } from 'react';
import { back, href, nav } from '../../app/router';
import { useStoredProgress } from '../../app/useCoach';
import { useProfile } from '../../data/db';
import { CURRICULUM } from '../../data/curriculum';
import { EXPLORER_POSITIONS } from '../../data/positionGuide';
import { demoById } from '../../demos';
import { POSITION_LABEL, PROFICIENCY_LABEL, type PositionId, type Rank } from '../../data/types';
import { TECHNIQUES } from '../../data/techniques';
import { explorePosition, explorerPositions, type ExplorerItem, type PositionView, type Side } from '../../logic/positionExplorer';
import { ActionBar, Collapsible, PageHeader, PageSkeleton, Seg } from '../../ui/kit';
import { TechRow } from '../../ui/study';
import { sentenceCase } from '../../ui/names';
import { withShownNames } from '../../ui/shownNames';
import { IChevron, ILab } from '../../ui/icons';
import { isStill } from '../../ui/still';
import '../../styles/study.css';

const DEFAULT_RANK: Rank = { system: 'adult', belt: 'white', stripes: 0 };
const SIDE_WORD: Record<Side, string> = { top: 'Top', bottom: 'Bottom' };
/** Nobody is on top on their feet: there the sides are who attacks and who defends. */
const sideWord = (position: PositionId, s: Side): string => (position === 'standing' ? (s === 'top' ? 'Attacking' : 'Defending') : SIDE_WORD[s]);
/** The explorer page that holds a record position which has no page of its own (De la Riva is an open guard). */
const explorerHolding = (id: string): PositionId | undefined => EXPLORER_POSITIONS.find((p) => p.includes.includes(id as PositionId))?.id;

function itemSub(x: ExplorerItem): string {
  const to = x.to ? `Leads to ${POSITION_LABEL[x.to.position].toLowerCase()}${x.to.side === 'either' ? '' : `, ${sideWord(x.to.position, x.to.side).toLowerCase()}`}` : '';
  const state = x.state !== 'unseen' ? PROFICIENCY_LABEL[x.state] : '';
  return [to, state, x.inGame ? 'In my game' : ''].filter(Boolean).join(' · ');
}
const Rows = ({ items }: { items: ExplorerItem[] }) => (
  <div className="list">{items.map((x) => <TechRow key={x.id} id={x.id} name={x.name} sub={itemSub(x) || undefined} demoId={x.demoId} />)}</div>
);
const Names = ({ items }: { items: ExplorerItem[] }) => (
  <div className="st-actions">{items.map((x) => <a key={x.id} className="btn sm st-wrap" href={href('/learn/t/' + x.id)}>{sentenceCase(x.name)}</a>)}</div>
);

function Group({ title, items, open }: { title: string; items: ExplorerItem[]; open?: boolean }) {
  if (!items.length) return null;
  return <Collapsible title={title} meta={items.length} defaultOpen={open}><Rows items={items} /></Collapsible>;
}

function Demos({ title, items }: { title: string; items: PositionView['demos'] }) {
  if (!items.length) return null;
  return (
    <Collapsible title={title} meta={items.length}>
      <div className="list">
        {items.map((d) => (
          <a key={d.id} className="item" href={href(d.to)}>
            <ILab size={18} style={{ flex: 'none' }} />
            <span className="grow"><span className="item-t" style={{ display: 'block' }}>{sentenceCase(d.name)}</span>{d.note && <span className="item-s" style={{ display: 'block' }}>{d.note}</span>}</span>
            <IChevron className="chev" size={18} />
          </a>
        ))}
      </div>
    </Collapsible>
  );
}

function PositionList() {
  const profile = useProfile();
  const list = explorerPositions(profile?.rank ?? DEFAULT_RANK);
  return (
    <div className="page">
      <PageHeader title="Positions" sub="Pick where you are and which side of it" back={{ label: 'Moves', onClick: () => back('/learn') }} />
      <ul className="list">
        {list.map((p) => (
          <li key={p.id} className="st-pos">
            <span className="grow">{p.label}</span>
            {(['top', 'bottom'] as const).map((s) => (
              <a key={s} className="btn sm" href={href(`/learn/positions/${p.id}?side=${s}`)} aria-label={`${sideWord(p.id, s)}, ${p.label}: ${p.sides[s]}`}>{sideWord(p.id, s)}</a>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Position({ view }: { view: PositionView }) {
  const { demos, main3d } = view;
  // a demo with one pose shows a position; only the others are moves
  const stills = demos.filter((d) => { const demo = demoById(d.id); return !!demo && isStill(demo); });
  const moves = demos.filter((d) => !stills.includes(d));
  const forward = view.transitions.length + view.escapes.length + view.sweeps.length + view.submissions.length;
  const first: keyof PositionView | null = view.escapes.length && view.side === 'bottom' ? 'escapes' : view.transitions.length ? 'transitions' : view.submissions.length ? 'submissions' : null;
  return (
    <>
      {view.youthNote && <div className="note warn" role="note"><div>{view.youthNote}</div></div>}
      <section className="panel tick stack tight" aria-label="What matters first">
        <span className="label">What matters first · {view.sideLabel}</span>
        <ul className="prose small">{view.priorities.map((p) => <li key={p}>{withShownNames(p)}</li>)}</ul>
      </section>
      <div className="folds">
        <Group title="Escapes" items={view.escapes} open={first === 'escapes'} />
        <Group title="Ways forward" items={view.transitions} open={first === 'transitions'} />
        <Group title="Sweeps" items={view.sweeps} />
        <Group title="Submissions" items={view.submissions} open={first === 'submissions'} />
        <Group title="Defenses" items={view.defenses} />
        <Group title="What they can do to you" items={view.threats} />
        <Group title="Answers to that" items={view.answers} />
        {view.reactions.length > 0 && (
          <Collapsible title="How they react" meta={view.reactions.length}>
            <ul className="st-questions">
              {view.reactions.map((r) => (
                <li key={r.id}>
                  <a className="linkish st-link" href={href('/learn/t/' + r.id)}>{sentenceCase(r.name)}</a>
                  <ul className="prose small">{r.reactions.map((x) => <li key={x}>{withShownNames(x)}</li>)}</ul>
                  {r.counters.length > 0 && <><span className="tiny dim">Counters to it</span><Names items={r.counters} /></>}
                </li>
              ))}
            </ul>
          </Collapsible>
        )}
        {view.followUps.length > 0 && (
          <Collapsible title="What comes next" meta={view.followUps.length}>
            <ul className="st-questions">
              {view.followUps.map((r) => (
                <li key={r.id}>
                  <span className="small muted">After {sentenceCase(r.name).toLowerCase()}</span>
                  <Names items={r.next} />
                </li>
              ))}
            </ul>
          </Collapsible>
        )}
        <Group title="Holding and moving" items={view.basics} open={!forward} />
        <Group title="Related" items={view.related} />
        <Demos title="Positions" items={stills} />
        <Demos title="3D demonstrations" items={moves} />
      </div>
      <p className="tiny dim">Your coach’s version wins.</p>
      {main3d && (
        <ActionBar label="Position">
          <a className="btn primary block st-wrap" href={href(main3d.to)}><ILab size={18} />{main3d.label}</a>
        </ActionBar>
      )}
    </>
  );
}

export function Positions({ id, query }: { id?: string; query: URLSearchParams }) {
  const profile = useProfile();
  const progress = useStoredProgress();
  const rank = profile?.rank ?? DEFAULT_RANK;
  const list = explorerPositions(rank);
  const found = list.find((p) => p.id === id);
  const side: Side = query.get('side') === 'top' ? 'top' : 'bottom';
  const view = useMemo(() => (found && profile ? explorePosition(found.id, side, { rank: profile.rank, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: progress ?? [] }) : null), [found?.id, side, profile, progress]); // eslint-disable-line react-hooks/exhaustive-deps
  const holder = id && !found ? explorerHolding(id) : undefined;
  const redirect = holder && list.some((p) => p.id === holder) ? `/learn/positions/${holder}?side=${side}` : undefined;
  useEffect(() => { if (redirect) nav(redirect, true); }, [redirect]);
  if (redirect) return <PageSkeleton />;
  if (!id || (profile && !found)) return <PositionList />;
  if (!found || !view) return <PageSkeleton />;
  const open = (p: PositionId, s: Side) => nav(`/learn/positions/${p}?side=${s}`, true);
  return (
    <div className={view.main3d ? 'page has-actionbar fl-fill' : 'page'}>
      <PageHeader title={view.label} eyebrow="Position" back={{ label: 'Positions', onClick: () => back('/learn/positions') }} />
      <Seg label="Side" value={side} onChange={(s) => open(found.id, s)} options={(['top', 'bottom'] as const).map((value) => ({ value, label: sideWord(found.id, value) }))} />
      <select className="select" aria-label="Position" value={found.id} onChange={(e) => open(e.target.value as PositionId, side)}>
        {list.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <Position view={view} />
    </div>
  );
}
