// Ruleset browser. Everything shown here is read from src/data/rulesets.json; nothing is restated from memory.
// The Verified / Unverified wording comes only from each ruleset's `verified` flag.
import { useMemo } from 'react';
import { href } from '../../app/router';
import { RULESETS, RULES_ACCESSED_ON, rulesetById, type Ruleset, type WeightClass } from '../../data/rulesets';
import { IChevron } from '../../ui/icons';
import { Empty, fmtDate } from '../../ui/kit';
import { AuthorityNote, BackLink, IExternal, IScoreboard, Provenance, VerifiedTag, shortName, verificationText } from './shared';

export function RulesScreen({ id }: { id?: string }) {
  if (!id) return <RulesIndex />;
  const ruleset = rulesetById(id);
  if (!ruleset) {
    return (
      <div className="page">
        <BackLink to="/compete/rules">Rulesets</BackLink>
        <Empty title="Ruleset not found" action={<a className="btn" href={href('/compete/rules')}>All rulesets</a>}>
          There is no ruleset with the id “{id}” in the data.
        </Empty>
      </div>
    );
  }
  return <RulesetDetail r={ruleset} />;
}

function RulesIndex() {
  const accessed = fmtDate(RULES_ACCESSED_ON, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="page">
      <BackLink to="/compete">Competition</BackLink>
      <header className="stack tight">
        <span className="label red">Compete</span>
        <h1 className="display d-lg">Rulesets</h1>
        <p className="muted">Points, penalties, match lengths and illegal techniques, as read from each organiser's document on {accessed}.</p>
      </header>
      <AuthorityNote />
      {RULESETS.length === 0 ? (
        <Empty title="No ruleset data">The ruleset file is empty. Nothing can be shown until it is restored.</Empty>
      ) : (
        <div className="list">
          {RULESETS.map((r) => (
            <a className="item" key={r.id} href={href(`/compete/rules/${r.id}`)} data-testid="ruleset-item" data-verified={r.verified}>
              <div className="grow">
                <div className="item-t">{r.name}</div>
                <div className="item-s clamp-2">{r.edition}</div>
              </div>
              <VerifiedTag ruleset={r} />
              <IChevron className="chev" size={18} />
            </a>
          ))}
        </div>
      )}
      <p className="tiny dim">
        “Verified” means the numbers were read from the organiser's own current document on {accessed}. “Unverified” means the current edition could not be confirmed, or no official rule book was found. Either way, check the organiser's rules for your event.
      </p>
    </div>
  );
}

function RulesetDetail({ r }: { r: Ruleset }) {
  const sections = [
    { id: 'scoring', label: 'Scoring' },
    { id: 'advantages', label: 'Advantages' },
    { id: 'penalties', label: 'Penalties' },
    { id: 'durations', label: 'Match length' },
    { id: 'illegal', label: 'Illegal' },
    { id: 'weights', label: 'Weights' },
  ];
  const jump = (id: string) => document.getElementById(`cp-${id}`)?.scrollIntoView({ block: 'start' });
  return (
    <div className="page">
      <BackLink to="/compete/rules">Rulesets</BackLink>
      <header className="stack tight">
        <span className="label red">Ruleset</span>
        <h1 className="display d-md" style={{ overflowWrap: 'anywhere' }}>{r.name}</h1>
        <p className="muted small">{r.edition}</p>
      </header>

      <div className={`note ${r.verified ? '' : 'warn'}`} data-testid="ruleset-verification" data-verified={r.verified}>
        <div className="stack tight" style={{ minWidth: 0 }}>
          <div><b>{verificationText(r)}.</b> The organiser's current rule book is the authority; rules change between editions and events add their own.</div>
          <a className="cp-src" style={{ alignSelf: 'flex-start' }} href={r.sourceUrl} target="_blank" rel="noopener noreferrer">Open the source document<IExternal size={14} /></a>
        </div>
      </div>

      <div className="cp-jump">
        <div className="chips scroll" role="navigation" aria-label="Sections">
          {sections.map((s) => <button key={s.id} className="chip" onClick={() => jump(s.id)}>{s.label}</button>)}
        </div>
      </div>

      <RuleSection id="scoring" title="Scoring" r={r}>
        {r.scoring.length === 0 ? (
          <p className="muted small">The data lists no scoring actions for this ruleset.</p>
        ) : (
          <table className="cp-table">
            <thead><tr><th>Action</th><th className="n">Points</th></tr></thead>
            <tbody>
              {r.scoring.map((s) => (
                <tr key={s.id}>
                  <td>{s.action}{s.note && <span className="sub">{s.note}</span>}</td>
                  <td className="n">{s.points > 0 ? `+${s.points}` : s.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </RuleSection>

      <RuleSection id="advantages" title="Advantages" r={r}>
        <p>{r.advantages ? 'This ruleset uses advantages.' : 'The data records no advantages for this ruleset.'}</p>
      </RuleSection>

      <RuleSection id="penalties" title="Penalties" r={r}>
        <p style={{ overflowWrap: 'anywhere' }}>{r.penalties.description}</p>
      </RuleSection>

      <RuleSection id="durations" title="Match length" r={r}>
        {r.matchDurations.length === 0 ? (
          <p className="muted small">Not collected for this ruleset. That does not mean there is no limit.</p>
        ) : (
          <table className="cp-table">
            <thead><tr><th>Division</th><th>Belt</th><th className="n">Minutes</th></tr></thead>
            <tbody>
              {r.matchDurations.map((d, i) => (
                <tr key={i}>
                  <td>{d.division}</td>
                  <td style={{ textTransform: 'capitalize' }}>{d.belt}</td>
                  {d.minutes === null ? <td className="n"><span className="tag draft">Not confirmed</span></td> : <td className="n">{d.minutes}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </RuleSection>

      <RuleSection id="illegal" title="Illegal techniques by level" r={r}>
        <IllegalList r={r} />
      </RuleSection>

      <RuleSection id="weights" title="Weight classes" r={r}>
        <WeightTables r={r} />
      </RuleSection>

      {r.notes && (
        <section className="stack tight">
          <div className="section-h"><h2>Research notes</h2></div>
          <p className="muted small" style={{ overflowWrap: 'anywhere' }}>{r.notes}</p>
        </section>
      )}

      <a className="btn" style={{ alignSelf: 'flex-start' }} href={href('/compete/sim')}><IScoreboard size={20} />Try it in the simulator</a>
      <AuthorityNote />
    </div>
  );
}

function RuleSection({ id, title, r, children }: { id: string; title: string; r: Ruleset; children: React.ReactNode }) {
  return (
    <section className="panel cp-rulesec" id={`cp-${id}`} data-testid={`rules-${id}`}>
      <div className="panel-h">
        <h2 className="display d-sm">{title}</h2>
        <span className="tiny dim">{shortName(r.name)}</span>
      </div>
      {children}
      <Provenance ruleset={r} compact />
    </section>
  );
}

function IllegalList({ r }: { r: Ruleset }) {
  const groups = useMemo(() => {
    const m = new Map<string, Ruleset['illegal']>();
    for (const x of r.illegal) m.set(x.appliesTo, [...(m.get(x.appliesTo) ?? []), x]);
    return [...m.entries()];
  }, [r]);
  if (groups.length === 0) {
    return <p className="muted small">Not collected for this ruleset. An empty list here does not mean everything is legal: read the organiser's technique chart.</p>;
  }
  return (
    <div>
      {groups.map(([level, rows]) => (
        <div key={level}>
          <div className="cp-group">{level}</div>
          {rows.map((x, i) => (
            <div className="cp-ill" key={i}>
              {x.technique}
              {x.note && <span className="item-s" style={{ display: 'block' }}>{x.note}</span>}
            </div>
          ))}
        </div>
      ))}
      <p className="tiny dim" style={{ marginTop: 10 }}>A list like this is never complete. If a technique is not here, that does not make it legal at your level.</p>
    </div>
  );
}

function WeightTables({ r }: { r: Ruleset }) {
  const groups = useMemo(() => {
    const m = new Map<string, WeightClass[]>();
    for (const w of r.weightClasses) {
      const k = `${w.attire === 'gi' ? 'Gi' : 'No-gi'} · ${w.sex === 'male' ? 'male' : 'female'}`;
      m.set(k, [...(m.get(k) ?? []), w]);
    }
    return [...m.entries()];
  }, [r]);
  if (groups.length === 0) return <p className="muted small">Not collected for this ruleset. Take your weight class from the organiser's registration page.</p>;
  return (
    <div className="stack">
      {groups.map(([k, rows]) => (
        <div key={k}>
          <div className="cp-group">{k}</div>
          <table className="cp-table">
            <thead><tr><th>Class</th><th className="n">kg</th><th className="n">lb</th></tr></thead>
            <tbody>
              {rows.map((w, i) => (
                <tr key={i}>
                  <td>{w.name}</td>
                  <td className="n">{w.maxKg === null ? <span className="cond dim" style={{ fontSize: 14 }}>No limit</span> : w.maxKg}</td>
                  <td className="n">{w.maxLb === null ? <span className="cond dim" style={{ fontSize: 14 }}>{w.maxKg === null ? 'No limit' : '—'}</span> : w.maxLb}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="tiny dim">Upper limits. Whether you weigh in with the uniform on is set by the organiser.</p>
    </div>
  );
}
