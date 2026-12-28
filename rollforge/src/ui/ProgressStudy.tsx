// On Progress: where you struggle and what has gone quiet, each with the count it rests on, and the questions that
// follow for your instructor. From logic/training.ts.
import { useMemo } from 'react';
import { href } from '../app/router';
import { useTrainingInput } from '../app/useCoach';
import { useProfile } from '../data/db';
import { problemById } from '../data/problems';
import { POSITION_LABEL, PROFICIENCY_LABEL } from '../data/types';
import { forgottenTechniques, suggestedQuestions, weaknessAnalysis } from '../logic/training';
import { Collapsible } from './kit';
import { TechRow, plural } from './study';
import { IChevron } from './icons';

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="stack tight"><span className="label">{title}</span>{children}</div>;
}

export function ProgressStudy() {
  const profile = useProfile();
  const input = useTrainingInput(profile);
  const data = useMemo(() => {
    if (!input) return null;
    const now = new Date();
    return { w: weaknessAnalysis(input, now), f: forgottenTechniques(input, now), q: suggestedQuestions(input, now) };
  }, [input]);
  if (!data) return null;
  const { w, f, q } = data;
  return (
    <section aria-label="Look closer">
      <div className="section-h" style={{ marginBottom: 8 }}><h2>Look closer</h2></div>
      <div className="folds">
        <Collapsible title="Where you struggle" meta={`n = ${w.n}`}>
          <p className="tiny dim">{plural(w.n, 'mat session')} in the last {w.windowDays} days.{w.enough ? '' : ' Too few to call anything a weakness yet; these are only the counts.'}</p>
          {w.problems.length > 0 && (
            <Block title="Problems in your journal">
              <div className="list">
                {w.problems.slice(0, 4).map((p) => (
                  <a key={p.problemId} className="item" href={href('/train/wrong/' + p.problemId)}>
                    <div className="grow"><div className="item-t">{problemById(p.problemId)?.short}</div><div className="item-s">In {p.sessions} of {p.of} sessions</div></div>
                    <IChevron className="chev" size={18} />
                  </a>
                ))}
              </div>
            </Block>
          )}
          {w.positions.length > 0 && (
            <Block title="Stuck in">
              <ul className="prose small">{w.positions.slice(0, 4).map((p) => <li key={p.position}>{POSITION_LABEL[p.position]}: stuck {plural(p.stuck, 'time')}, escaped {plural(p.escaped, 'time')}</li>)}</ul>
            </Block>
          )}
          {w.caughtBy.length > 0 && (
            <Block title="Caught by">
              <div className="list">{w.caughtBy.map((c) => <TechRow key={c.id} id={c.id} name={c.name} sub={plural(c.count, 'time')} />)}</div>
            </Block>
          )}
          {w.unfinished.length > 0 && (
            <Block title="Tried and not yet landed">
              <div className="list">{w.unfinished.map((c) => <TechRow key={c.id} id={c.id} name={c.name} sub={`Hit ${c.hit} of ${plural(c.attempted, 'try', 'tries')}`} />)}</div>
            </Block>
          )}
          {!w.problems.length && !w.positions.length && !w.caughtBy.length && !w.unfinished.length && <p className="small muted">Nothing logged against you. Mark what got stuck or caught you when you log and it shows here.</p>}
        </Collapsible>
        <Collapsible title="Gone quiet" meta={f.total || undefined}>
          {f.items.length > 0 ? (
            <div className="list">{f.items.slice(0, 8).map((t) => <TechRow key={t.id} id={t.id} name={t.name} sub={`${PROFICIENCY_LABEL[t.state]} · not seen for ${t.daysSince} days`} demoId={t.demoId} />)}</div>
          ) : <p className="small muted">Nothing you rated drilling or better has been absent for {f.days} days.</p>}
          <p className="tiny dim">Checked {plural(f.checked, 'rated technique')} against your journal and reviews.</p>
        </Collapsible>
      </div>
      {q.length > 0 && <a className="btn sm" style={{ alignSelf: 'flex-start', marginTop: 12 }} href={href('/train/notes')}>Questions for your instructor · {q.length}<IChevron size={16} /></a>}
    </section>
  );
}
