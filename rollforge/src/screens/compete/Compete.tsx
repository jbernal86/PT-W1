// Competition mode. Routes (all under /compete):
//   /compete                 hub: next tournament, record, tournaments, tools
//   /compete/t/new           new tournament
//   /compete/t/<id>          tournament detail (prep checklist, matches); ?edit=1 opens the editor
//   /compete/rules           ruleset list
//   /compete/rules/<id>      one ruleset
//   /compete/sim             scoring simulator (alias: /compete/simulator)
//   /compete/timer           round timer
import { useMemo, useState, type JSX } from 'react';
import { db, localDate } from '../../data/db';
import { cameFrom, href } from '../../app/router';
import type { MatchRecord, Tournament } from '../../data/types';
import { rulesetById } from '../../data/rulesets';
import { IChevron, IPlus, ITimer } from '../../ui/icons';
import { Empty, ErrorNote, Loader, fmtDate, PageHeader } from '../../ui/kit';
import { UndoNote } from '../../ui/UndoNote';
import { METHOD_LABEL, bucketTournaments, competitionRecord, daysUntil, recordLine, sortMatches, type CompetitionRecord } from './record';
import { IRuleBook, IScoreboard, fullDate, shortName, useLoad } from './shared';
import { MatchRow, MatchSheet, type MatchDraft } from './MatchSheet';
import { TournamentScreen } from './Tournament';
import { RulesScreen } from './Rules';
import { SimulatorScreen } from './Simulator';
import { TimerScreen } from './Timer';
import './compete.css';

export function CompeteScreen({ parts, query }: { parts: string[]; query: URLSearchParams }): JSX.Element {
  const [, section, id] = parts;
  switch (section) {
    case undefined: return <Hub />;
    case 't': return id ? <TournamentScreen id={id} query={query} /> : <Hub />;
    case 'rules': return <RulesScreen id={id} />;
    case 'sim':
    case 'simulator': return <SimulatorScreen />;
    case 'timer': return <TimerScreen />;
    default:
      return (
        <div className="page">
          <PageHeader title="Nothing here" back={{ label: 'Competition', to: href('/compete') }} />
          <p className="muted">That competition screen does not exist.</p>
        </div>
      );
  }
}

// ------------------------------------------------------------------------------------------------

function Hub() {
  const data = useLoad(async () => {
    const [tournaments, matches] = await Promise.all([db.tournaments.toArray(), db.matches.toArray()]);
    return { tournaments, matches };
  }, []);
  const [sheet, setSheet] = useState<MatchDraft | null>(null);

  if (data.state === 'loading') return <div className="page wide"><Loader label="Loading competition" /></div>;
  if (data.state === 'error') {
    return (
      <div className="page wide">
        <HubHeader />
        <ErrorNote>Your competition data could not be read. {data.message}</ErrorNote>
        <Tools />
      </div>
    );
  }
  const { tournaments, matches } = data.data;
  const nothing = tournaments.length === 0 && matches.length === 0;

  return (
    <div className="page wide">
      <HubHeader />
      <UndoNote place="tournament" />
      {nothing ? (
        <>
          <Empty
            title="Nothing logged here yet"
            action={<a className="btn" href={href('/compete/t/new')}><IPlus size={18} />Plan a tournament</a>}
          >
            Competing is optional, and plenty of people train for years without it. If you enter one, plan it here and keep your matches. The simulator, timer and rulesets below work either way.
          </Empty>
          <Tools />
          <button className="btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => setSheet({})}><IPlus size={18} />Log a match without a tournament</button>
        </>
      ) : (
        <HubBody tournaments={tournaments} matches={matches} onMatch={setSheet} />
      )}
      {sheet && <MatchSheet draft={sheet} tournaments={tournaments} onClose={() => setSheet(null)} />}
    </div>
  );
}

function HubHeader() {
  const [from] = useState(() => cameFrom('/compete', '/progress'));
  return (
    <PageHeader title="Competition" back={from} sub="Plan a tournament, learn the scoring, keep your record." />
  );
}

function Tools() {
  return (
    <section className="stack" aria-label="Tools">
      <div className="section-h"><h2>Tools</h2></div>
      <div className="cp-tools">
        <a className="cp-tool" href={href('/compete/sim')}>
          <IScoreboard />
          <div className="grow"><div className="item-t">Scoring simulator</div><div className="item-s">Keep score under a ruleset</div></div>
          <IChevron className="chev" size={18} />
        </a>
        <a className="cp-tool" href={href('/compete/timer')}>
          <ITimer />
          <div className="grow"><div className="item-t">Round timer</div><div className="item-s">Rounds, rest, beeps</div></div>
          <IChevron className="chev" size={18} />
        </a>
        <a className="cp-tool" href={href('/compete/rules')}>
          <IRuleBook />
          <div className="grow"><div className="item-t">Rulesets</div><div className="item-s">Points, penalties, illegal moves</div></div>
          <IChevron className="chev" size={18} />
        </a>
      </div>
    </section>
  );
}

function HubBody({ tournaments, matches, onMatch }: { tournaments: Tournament[]; matches: MatchRecord[]; onMatch: (d: MatchDraft) => void }) {
  const today = localDate();
  const buckets = useMemo(() => bucketTournaments(tournaments, today), [tournaments, today]);
  const record = useMemo(() => competitionRecord(matches), [matches]);
  const byTournament = useMemo(() => {
    const m = new Map<string, MatchRecord[]>();
    for (const x of matches) if (x.tournamentId) m.set(x.tournamentId, [...(m.get(x.tournamentId) ?? []), x]);
    return m;
  }, [matches]);
  const known = new Set(tournaments.map((t) => t.id));
  const loose = sortMatches(matches.filter((m) => !m.tournamentId || !known.has(m.tournamentId)));

  return (
    <>
      <NextUp next={buckets.next} today={today} />
      <div className="cols-2">
      <div className="stack loose">
      <Tools />
      <RecordBlock record={record} />
      </div>

      <div className="stack loose">
      <section className="stack">
        <div className="section-h"><h2>Tournaments</h2><a className="cp-tap" href={href('/compete/t/new')} aria-label="Add a tournament">Add</a></div>
        {tournaments.length === 0 && <p className="muted small">No tournaments yet. Matches below were logged on their own.</p>}
        {buckets.overdue.length > 0 && (
          <TournamentList title="Date has passed" hint="Mark each one done or withdrawn." list={buckets.overdue} today={today} byTournament={byTournament} />
        )}
        {buckets.upcoming.length > 0 && <TournamentList title="Planned" list={buckets.upcoming} today={today} byTournament={byTournament} />}
        {buckets.past.length > 0 && <TournamentList title="Done" list={buckets.past} today={today} byTournament={byTournament} />}
      </section>

      <section className="stack">
        <div className="section-h"><h2>Other matches</h2><button className="linkish cp-tap" onClick={() => onMatch({})} aria-label="Add a match">Add</button></div>
        {loose.length === 0 ? (
          <p className="muted small">Matches logged without a tournament show up here: in-house comps, superfights, a friendly at another gym.</p>
        ) : (
          <div className="list">{loose.map((m) => <MatchRow key={m.id} match={m} showDate onOpen={() => onMatch({ match: m })} />)}</div>
        )}
      </section>
      </div>
      </div>
    </>
  );
}

function NextUp({ next, today }: { next: Tournament | null; today: string }) {
  if (!next) {
    return (
      <section className="panel stack tight">
        <span className="label">Next up</span>
        <p className="muted">No tournament planned.</p>
        <a className="btn" style={{ alignSelf: 'flex-start' }} href={href('/compete/t/new')}><IPlus size={18} />Plan a tournament</a>
      </section>
    );
  }
  const days = daysUntil(next.date, today);
  const ruleset = rulesetById(next.rulesetId);
  return (
    <a className="panel tick cp-next" href={href(`/compete/t/${next.id}`)}>
      <div className="stack tight" style={{ minWidth: 0 }}>
        <span className="label">Next up</span>
        <h2 className="display d-md" style={{ overflowWrap: 'anywhere' }}>{next.name}</h2>
        <div className="muted small">{fullDate(next.date)}{next.location ? ` · ${next.location}` : ''}</div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tag">{ruleset ? shortName(ruleset.name) : next.rulesetId}</span>
          <span className="tag">{next.attire === 'gi' ? 'Gi' : 'No-gi'}</span>
          {next.weightClass && <span className="tag">{next.weightClass}</span>}
        </div>
      </div>
      <div className="count">
        {days === 0 ? (
          <span className="num" data-testid="days-out">Today</span>
        ) : (
          <>
            <span className="num" data-testid="days-out">{days}</span>
            <span className="label">{days === 1 ? 'day out' : 'days out'}</span>
          </>
        )}
      </div>
    </a>
  );
}

function RecordBlock({ record }: { record: CompetitionRecord }) {
  if (record.n === 0) {
    return (
      <section className="stack">
        <div className="section-h"><h2>Record</h2></div>
        <p className="muted small">No matches logged yet. Add them inside a tournament, or on their own below.</p>
      </section>
    );
  }
  const max = Math.max(1, ...record.byMethod.map((m) => m.total));
  const used = record.byMethod.filter((m) => m.total > 0);
  return (
    <section className="stack" data-testid="record">
      <div className="section-h">
        <h2>Record</h2>
        <span className="tiny dim" data-testid="record-n">From {record.n} {record.n === 1 ? 'match' : 'matches'}</span>
      </div>
      <div className="cp-wld">
        <div className="stat"><span className="label">Wins</span><span className="num" data-testid="rec-wins">{record.wins}</span></div>
        <div className="stat"><span className="label">Losses</span><span className="num" data-testid="rec-losses">{record.losses}</span></div>
        <div className="stat"><span className="label">Draws</span><span className="num" data-testid="rec-draws">{record.draws}</span></div>
      </div>
      {record.n < 5 && <p className="tiny dim">Small sample: {record.n} {record.n === 1 ? 'match is' : 'matches are'} not enough to read a pattern from.</p>}

      <div className="panel">
        <div className="panel-h"><span className="label">By method</span><span className="tiny dim">n = {record.n}</span></div>
        <div className="cp-methods">
          {used.map((m) => (
            <div className="cp-method" key={m.method} data-testid={`method-${m.method}`}>
              <span className="cond">{METHOD_LABEL[m.method]}</span>
              <div className="bar" role="img" aria-label={`${m.wins} won, ${m.losses} lost, ${m.draws} drawn`}>
                <i className="w" style={{ width: `${(m.wins / max) * 100}%` }} />
                <i className="l" style={{ width: `${(m.losses / max) * 100}%` }} />
                <i className="d" style={{ width: `${(m.draws / max) * 100}%` }} />
              </div>
              <span className="cnt">{m.wins} W · {m.losses} L{m.draws ? ` · ${m.draws} D` : ''}</span>
            </div>
          ))}
        </div>
        <div className="cp-legend tiny dim" style={{ marginTop: 10 }}>
          <span><i style={{ background: 'var(--text)' }} />Won</span>
          <span><i style={{ background: 'var(--ti-1)' }} />Lost</span>
          {record.draws > 0 && <span><i style={{ background: 'var(--line-2)' }} />Drawn</span>}
        </div>
      </div>

      <div className="grid-2">
        <div className="stat">
          <span className="label">Submissions for</span>
          <span className="num" data-testid="subs-for">{record.subsFor}</span>
          <span className="stat-n">of {record.wins} {record.wins === 1 ? 'win' : 'wins'}</span>
        </div>
        <div className="stat">
          <span className="label">Submissions against</span>
          <span className="num" data-testid="subs-against">{record.subsAgainst}</span>
          <span className="stat-n">of {record.losses} {record.losses === 1 ? 'loss' : 'losses'}</span>
        </div>
      </div>
    </section>
  );
}

function TournamentList({ title, hint, list, today, byTournament }: { title: string; hint?: string; list: Tournament[]; today: string; byTournament: Map<string, MatchRecord[]> }) {
  return (
    <div className="stack tight">
      <div className="hr-label"><span className="label">{title}</span></div>
      {hint && <p className="tiny dim">{hint}</p>}
      <div className="list">
        {list.map((t) => {
          const ms = byTournament.get(t.id) ?? [];
          const rec = competitionRecord(ms);
          const days = daysUntil(t.date, today);
          const ruleset = rulesetById(t.rulesetId);
          return (
            <a className="item" key={t.id} href={href(`/compete/t/${t.id}`)} data-testid="tournament-item">
              <div className="grow">
                <div className="item-t">{t.name}</div>
                <div className="item-s">
                  {fmtDate(t.date, { day: 'numeric', month: 'short', year: 'numeric' })} · {ruleset ? shortName(ruleset.name) : t.rulesetId} · {t.attire === 'gi' ? 'Gi' : 'No-gi'}
                  {ms.length > 0 ? ` · ${recordLine(rec)} in ${ms.length}` : ''}
                </div>
              </div>
              {t.status === 'planned' && days >= 0 && <span className="tag">{days === 0 ? 'Today' : `${days} d`}</span>}
              {t.status === 'done' && t.placing && <span className="tag solid">{t.placing}</span>}
              {t.status === 'withdrawn' && <span className="tag">Withdrawn</span>}
              <IChevron className="chev" size={18} />
            </a>
          );
        })}
      </div>
    </div>
  );
}
