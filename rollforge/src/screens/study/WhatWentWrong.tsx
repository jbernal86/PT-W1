// "What went wrong": pick the problem, see what your own journal shows about it (with the count), and get a short plan:
// what to read, a round to agree with a partner, what to ask, and what to bring back later.
import { useMemo, useState } from 'react';
import { back, cameFrom, href } from '../../app/router';
import { useCoachInput } from '../../app/useCoach';
import { useNow } from '../../app/useNow';
import { useProfile } from '../../data/db';
import { queueForReview } from '../../data/notes';
import { PROBLEM_NOTICE, problemById, type ProblemId } from '../../data/problems';
import { PROFICIENCY_LABEL, POSITION_LABEL } from '../../data/types';
import { demoById } from '../../demos';
import { problemPlan, rankProblems, sampleLine, PROBLEM_WINDOW_DAYS, type PlanWhen } from '../../logic/problems';
import { ActionBar, Collapsible, PageHeader, PageSkeleton, Section, useSave } from '../../ui/kit';
import { sentenceCase } from '../../ui/names';
import { IChevron, ILab, ILearn, IPlus, ICheck } from '../../ui/icons';
import { plural, SaveQuestion, TechRow, useStoredNotes } from '../../ui/study';

const WHEN_LABEL: Record<PlanWhen, string> = { now: 'Now', 'next-class': 'Next class', ask: 'Ask your instructor', 'after-class': 'After class', later: 'Later' };

function PickProblem() {
  const [from] = useState(() => cameFrom('/train/wrong', '/home'));
  const profile = useProfile();
  const input = useCoachInput(profile);
  const now = useNow();
  const ranked = useMemo(() => (input ? rankProblems(input.sessions, input.techniques, now) : null), [input, now]);
  if (!ranked) return <PageSkeleton rows={6} label="Reading your journal" />;
  const of = ranked[0]?.of ?? 0;
  return (
    <div className="page">
      <PageHeader title="What went wrong" back={from} sub="Pick one. You get what to read, what to drill and what to ask." />
      <p className="small muted">{of === 0
        ? `No mat sessions logged in the last ${PROBLEM_WINDOW_DAYS} days, so these are in no particular order.`
        : `Counted from your ${plural(of, 'mat session')} in the last ${PROBLEM_WINDOW_DAYS} days. The ones your journal shows most come first.`}</p>
      <div className="list">
        {ranked.map((e) => {
          const p = problemById(e.problemId)!;
          return (
            <a key={e.problemId} className="item" href={href('/train/wrong/' + e.problemId)}>
              <div className="grow">
                <div className="item-t">{p.title}</div>
                {e.sessions > 0 && <div className="item-s">Seen in {e.sessions} of {plural(e.of, 'session')}</div>}
              </div>
              <IChevron className="chev" size={18} />
            </a>
          );
        })}
      </div>
      <p className="small muted">Something else? <a className="source-link" href={href('/train/notes?add=question')}>Write it down as a question for your instructor</a>.</p>
      <p className="tiny dim">{PROBLEM_NOTICE}</p>
    </div>
  );
}

function Plan({ id }: { id: ProblemId }) {
  const profile = useProfile();
  const input = useCoachInput(profile);
  const notes = useStoredNotes();
  const now = useNow();
  const write = useSave();
  const [queued, setQueued] = useState(false);
  const plan = useMemo(() => (input ? problemPlan(id, {
    rank: input.profile.rank, sessions: input.sessions, progress: input.progress, techniques: input.techniques, curriculum: input.curriculum, now,
  }) : null), [input, id, now]);
  if (!input || !plan) return <PageSkeleton rows={5} label="Reading your journal" />;

  const { problem, evidence, focus } = plan;
  const context = { problemId: id, position: problem.explore.position };
  const review = async () => {
    if (focus && await write(() => queueForReview(focus.id), `${sentenceCase(focus.name)} added to today’s review`)) setQueued(true);
  };
  const demos = plan.demoIds.flatMap((d) => demoById(d) ?? []);
  const linked = (notes ?? []).filter((n) => n.problemId === id && n.status === 'open');

  return (
    <div className="page has-actionbar">
      <PageHeader title={problem.short} back={{ label: 'What went wrong', onClick: () => back('/train/wrong') }} sub={problem.title} />
      {plan.youthNote && <div className="note">{plan.youthNote}</div>}

      <section className="panel tick stack tight" aria-label="From your journal">
        <span className="label">From your journal</span>
        <p className="item-t">{sampleLine(evidence)}</p>
        {evidence.reasons.length > 0 && <ul className="prose">{evidence.reasons.map((r) => <li key={r.kind}>{r.text}</li>)}</ul>}
        {evidence.related.map((r) => <p key={r.kind} className="small dim">{r.text}</p>)}
      </section>

      <Section title="Your plan">
        <ol className="st-plan">
          {plan.steps.map((s) => (
            <li key={s.when}>
              <span className="label">{WHEN_LABEL[s.when]}</span>
              <p>{s.text}</p>
              {s.when === 'ask' && <SaveQuestion notes={notes} note={{ ...context, text: s.text }} />}
              {s.when === 'later' && focus && (queued
                ? <span className="tag ok"><ICheck size={12} style={{ marginRight: 4 }} />In today’s review</span>
                : <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => { void review(); }}><IPlus size={16} />Add to review</button>)}
            </li>
          ))}
        </ol>
      </Section>

      {focus && (
        <Section title="Start with">
          <div className="list">
            <TechRow id={focus.id} name={focus.name} demoId={focus.demoId}
              sub={<>{focus.why}<br />{PROFICIENCY_LABEL[focus.state]}{focus.due ? ' · review due' : ''}{focus.demoId ? '' : ' · No 3D animation yet'}</>} />
          </div>
        </Section>
      )}

      <div className="folds">
        <Collapsible title="Why it happens" defaultOpen>
          <p>{problem.understanding}</p>
          <ul className="prose">{problem.concepts.map((c) => <li key={c}>{c}</li>)}</ul>
        </Collapsible>
        <Collapsible title="Techniques" meta={plan.techniques.length}>
          {plan.techniques.length ? (
            <div className="list">{plan.techniques.map((t) => <TechRow key={t.id} id={t.id} name={t.name} demoId={t.demoId} sub={<>{t.why}<br />{PROFICIENCY_LABEL[t.state]}{t.due ? ' · review due' : ''}{t.demoId ? '' : ' · No 3D animation yet'}</>} />)}</div>
          ) : <p className="small muted">Nothing from this list is suggested at your level. Ask your instructor what to work on.</p>}
        </Collapsible>
        <Collapsible title="Mistakes to watch for" meta={plan.mistakes.length}>
          <ul className="prose bad">{plan.mistakes.map((m) => <li key={m.text}>{m.text}</li>)}</ul>
        </Collapsible>
        <Collapsible title="Drills with a partner" meta={plan.drills.length}>
          <p className="small muted">Agree the round with your partner or coach first, and tap early.</p>
          <ul className="prose">{plan.drills.map((d) => <li key={d.text}>{d.text}</li>)}</ul>
        </Collapsible>
        <Collapsible title="Questions to ask" meta={plan.questions.length}>
          <ul className="st-questions">{plan.questions.map((q) => <li key={q}><p>{q}</p><SaveQuestion notes={notes} note={{ ...context, text: q }} /></li>)}</ul>
        </Collapsible>
        {demos.length > 0 && (
          <Collapsible title="3D demonstrations" meta={demos.length}>
            <div className="list">{demos.map((d) => (
              <a key={d.id} className="item" href={href('/lab/d/' + d.id)}><ILab size={18} style={{ flex: 'none' }} /><span className="grow item-t">{sentenceCase(d.name)}</span><IChevron className="chev" size={18} /></a>
            ))}</div>
            <p className="tiny dim">Draft animations, not reviewed by an instructor. Each shows only what its title says.</p>
          </Collapsible>
        )}
        {linked.length > 0 && (
          <Collapsible title="Your notes on this" meta={linked.length}>
            <ul className="prose">{linked.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
            <a className="linkish" href={href('/train/notes')}>Open notes</a>
          </Collapsible>
        )}
      </div>

      <a className="btn ghost" href={href(`/learn/positions/${problem.explore.position}?side=${problem.explore.side}`)}><ILearn size={18} />Explore {POSITION_LABEL[problem.explore.position].toLowerCase()}, {problem.explore.side}</a>
      <p className="tiny dim">{plan.notice}</p>

      {focus && (
        <ActionBar>
          <a className="btn primary grow" href={href('/learn/t/' + focus.id)}>{focus.demoId ? 'Watch it in 3D' : 'Read the technique'}</a>
        </ActionBar>
      )}
    </div>
  );
}

export function WhatWentWrong({ id }: { id?: string }) {
  if (!id) return <PickProblem />;
  if (!problemById(id)) {
    return (
      <div className="page">
        <PageHeader title="Not found" back={{ label: 'What went wrong', onClick: () => back('/train/wrong') }} sub="That problem is not on the list." />
      </div>
    );
  }
  return <Plan key={id} id={id as ProblemId} />;
}
