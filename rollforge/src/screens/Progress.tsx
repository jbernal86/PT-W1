// PROGRESS: how am I doing, in numbers. Consistency against your own target first, then mat time, what is strong and what
// needs work, each with its sample size, then the detail. A section with too little behind it is left out, not drawn empty.
// What to do about it is on Before class. Nothing here measures or predicts rank.
import { useMemo, useState } from 'react';
import { useDaysOff, useProfile } from '../data/db';
import { AttendanceCalendar } from '../ui/Attendance';
import { CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, PROFICIENCY_ORDER, type Proficiency, type TechniqueCategory } from '../data/types';
import { TECHNIQUES } from '../data/techniques';
import {
  attireSplit, beltLevel, categoryCoverage, feelTrend, intensityTrend, matTime, positionExposure, proficiencyBreakdown, streaks, strengthsAndWeaknesses,
  submissionBalance, weeklyVolume, type Insight, type Trend,
} from '../logic/analytics';
import { retention } from '../logic/srs';
import { COACH_DISCLAIMER, CONFIDENCE_THRESHOLDS, RULES } from '../logic/coach';
import { back, href } from '../app/router';
import { useUI } from '../app/store';
import { KIND_LABEL, useCoach, useStoredProgress, useStoredReviews, useStoredSessions } from '../app/useCoach';
import { useNow } from '../app/useNow';
import { IS_ARTIFACT } from '../app/env';
import { sentenceCase } from '../ui/names';
import { withShownNames } from '../ui/shownNames';
import { useWidth } from '../ui/useWidth';
import { FocusMoves } from '../ui/FocusMoves';
import { todaysFocus } from '../logic/training';
import type { Recommendation } from '../logic/coach';
import { Belt, Collapsible, Empty, PageHeader, PageSkeleton, rankLabel, Section } from '../ui/kit';
import { IChevron, IFlag, IInfo, IPlus, ITree } from '../ui/icons';
import { Notice } from '../ui/flows/parts';
import '../styles/flows.css';
import { ProgressStudy } from '../ui/ProgressStudy';

function WeekBars({ weeks, target }: { weeks: { weekStart: string; sessions: number }[]; target: number }) {
  const { ref, width: W, text } = useWidth();
  const H = Math.round(Math.min(180, 96 + W * 0.08) + text * 2), foot = text + 8, pad = text + 6;
  const max = Math.max(target, ...weeks.map((w) => w.sessions), 1);
  const bw = (W - pad) / weeks.length;
  const y = (v: number) => H - foot - (v / max) * (H - foot - text - 6);
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={H} role="img" aria-label={`Sessions per week for the last ${weeks.length} weeks, your target is ${target}. ${weeks.map((w) => w.sessions).join(', ')}.`}>
        <line className="axis" x1={pad} y1={H - foot} x2={W} y2={H - foot} />
        <line className="goal" x1={pad} y1={y(target)} x2={W} y2={y(target)} />
        <text x={0} y={y(target) + text / 3}>{target}</text>
        {weeks.map((w, i) => (
          <g key={w.weekStart}>
            <rect className={`bar${i === weeks.length - 1 ? ' hot' : ''}`} x={pad + i * bw + 2} y={y(w.sessions)} width={Math.max(2, bw - 4)} height={H - foot - y(w.sessions)} opacity={w.sessions >= target || i === weeks.length - 1 ? 1 : 0.55} />
            {w.sessions > target && <line className="goal over" x1={pad + i * bw + 2} x2={pad + (i + 1) * bw - 2} y1={y(target)} y2={y(target)} />}
            {w.sessions > 0 && <text x={pad + i * bw + bw / 2} y={y(w.sessions) - 4} textAnchor="middle">{w.sessions}</text>}
            {(i === 0 || i === weeks.length - 1) && <text x={i === 0 ? pad + 2 : W} y={H - 4} textAnchor={i === 0 ? 'start' : 'end'}>{i === 0 ? `${weeks.length - 1} weeks ago` : 'this week'}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

function TrendLine({ t, label }: { t: Trend; label: string }) {
  const { ref, width: W, text } = useWidth();
  const H = 90, left = text + 6;
  const x = (i: number) => left + 4 + (i / (t.points.length - 1)) * (W - left - 8);
  const y = (v: number) => H - 12 - ((v - 1) / 4) * (H - 24);
  const path = t.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rolling).toFixed(1)}`).join(' ');
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={H} role="img" aria-label={`${label} over the last ${t.n} sessions, average ${t.mean?.toFixed(1)} out of 5.`}>
        {[1, 3, 5].map((v) => <g key={v}><line className="axis" x1={left} x2={W} y1={y(v)} y2={y(v)} opacity={0.5} /><text x={0} y={y(v) + text / 3}>{v}</text></g>)}
        {t.points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={2.5} fill="var(--ti-1)" />)}
        <path d={path} fill="none" stroke="var(--text)" strokeWidth={2} />
      </svg>
    </div>
  );
}

function InsightList({ items }: { items: Insight[] }) {
  const [all, setAll] = useState(false);
  const CAP = 4;
  return (
    <div className="list">
      {(all ? items : items.slice(0, CAP)).map((it) => {
        const to = it.kind === 'technique' ? '/learn/t/' + it.id : it.kind === 'position' ? '/learn?pos=' + it.id : '/learn?cat=' + it.id;
        return (
          <a key={it.kind + it.id} className="item" href={href(to)}>
            <div className="grow"><div className="item-t">{it.kind === 'technique' ? sentenceCase(it.label) : it.label}</div><div className="item-s">{it.evidence}</div></div>
            <span className="tag">n={it.n}</span><IChevron className="chev" size={18} />
          </a>
        );
      })}
      {items.length > CAP && <button type="button" className="item linkish" style={{ minHeight: 44, justifyContent: 'center' }} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
    </div>
  );
}

const CONFIDENCE_LABEL: Record<Recommendation['confidence'], string> = { low: 'Early signal', medium: 'Moderate evidence', high: 'Strong evidence' };

/** One suggestion with everything behind it: what kind, how much data, the numbers, the reason, and where to act. */
function RecCard({ r }: { r: Recommendation }) {
  return (
    <article className="panel fl-rec">
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="tag">{KIND_LABEL[r.kind]}</span>
        {r.basis === 'sample'
          ? <span className={`tag ${r.confidence === 'low' ? 'draft' : ''}`}>{CONFIDENCE_LABEL[r.confidence]} · n={r.n}</span>
          : <span className="tag">Read from your records</span>}
      </div>
      <h2 className="item-t">{withShownNames(r.title)}</h2>
      <p className="fl-rec-why"><b className="label" style={{ marginRight: 6 }}>Why</b>{withShownNames(r.why)}</p>
      <p className="fl-rec-ev">{withShownNames(r.evidence)}{r.basis === 'sample' ? ` Confidence is ${r.confidence} because the sample is ${r.n}.` : ''}</p>
      {r.action && <a className="btn sm" href={href(r.action.route)} style={{ alignSelf: 'flex-start', minHeight: 44 }}>{r.action.label}<IChevron size={16} /></a>}
    </article>
  );
}

function CoachPage() {
  const profile = useProfile();
  const now = useNow();
  const { recs, loading, input } = useCoach(profile, now);
  // the same focus Home and the Coach tab show, so the full list never leads with different advice
  const focus = input && input.sessions.length ? todaysFocus({ ...input, notes: [] }, now).focus : null;
  // "no suggestions" is only true once the journal has been read
  if (loading) return <PageSkeleton rows={4} label="Reading your training" />;
  return (
    <div className="page">
      <PageHeader title="Coach" back={{ label: 'Progress', onClick: () => back('/progress') }} sub="What to work on next, and the numbers behind it." />
      <Notice icon={<IInfo size={18} />} summary={<><b>Fixed rules, not an AI and not an instructor.</b> Read the limits</>}>
        {COACH_DISCLAIMER}
      </Notice>
      {focus && (
        <Section title="Today’s focus">
          <div>
            <div className="item-t">{withShownNames(focus.title)}</div>
            <div className="item-s">{withShownNames(focus.why)}</div>
            <FocusMoves focus={focus} />
          </div>
        </Section>
      )}
      {recs.length ? (
        <section className="stack" aria-label="Suggestions">
          <div className="section-h"><h2>{focus ? 'Also worth doing' : 'Suggestions'}<span className="count"> {recs.filter((r) => r.title !== focus?.title).length}</span></h2><span className="tiny dim">most useful first</span></div>
          {recs.filter((r) => r.title !== focus?.title).map((r) => <RecCard key={r.id} r={r} />)}
        </section>
      ) : (
        <Empty title="No suggestions right now" action={<a className="btn" href={href('/train/log')}><IPlus size={18} />Log a session</a>}>
          The rules need something to read. Log a few sessions with techniques, and rate some techniques in the library.
        </Empty>
      )}
      <div className="folds">
        <Collapsible title="How the coach decides" meta={`${RULES.length} rules`}>
          <p className="small muted">These are all of its rules. {IS_ARTIFACT ? 'They use no AI and no score is hidden.' : 'There is no AI, nothing is sent anywhere and no score is hidden.'} How sure a suggestion is depends only on how much you have logged: under {CONFIDENCE_THRESHOLDS.medium} is an early signal, {CONFIDENCE_THRESHOLDS.medium} to {CONFIDENCE_THRESHOLDS.high - 1} moderate, {CONFIDENCE_THRESHOLDS.high} or more strong.</p>
          <div className="list">{RULES.map((r) => <div key={r.id} className="item" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}><div className="grow"><div className="label">{r.id}</div><div className="small">{r.description}</div></div></div>)}</div>
        </Collapsible>
      </div>
      <p className="fl-hint">{IS_ARTIFACT
        ? 'These suggestions are made on this device by the rules above. The Coach tab is different: when you ask it something, your log is sent to Claude.'
        : 'There is no AI coach in ROLLFORGE. Suggestions are made on this device, and nothing leaves it.'}</p>
    </div>
  );
}

const STATES = [...PROFICIENCY_ORDER, 'needs-review'] as Proficiency[];

export function Progress({ parts }: { parts: string[] }) {
  const profile = useProfile();
  const sessions = useStoredSessions();
  const daysOff = useDaysOff();
  const progress = useStoredProgress();
  const reviews = useStoredReviews();
  const openLog = useUI((s) => s.openLog);
  const now = useNow();

  const a = useMemo(() => {
    if (!profile || !sessions || !progress || !reviews) return null;
    const level = beltLevel(profile.rank);
    return {
      mat: matTime(sessions), vol: weeklyVolume(sessions, now, 12), st: streaks(sessions, now, profile.weeklyTarget), attire: attireSplit(sessions),
      pos: positionExposure(sessions, TECHNIQUES), subs: submissionBalance(sessions, 90, now), prof: proficiencyBreakdown(progress, TECHNIQUES),
      cov: categoryCoverage(progress, TECHNIQUES, { maxLevel: level }), sw: strengthsAndWeaknesses(sessions, progress, TECHNIQUES, now, { belt: level }),
      intensity: intensityTrend(sessions), feel: feelTrend(sessions), ret: retention(reviews, now, 30), level,
    };
  }, [profile, sessions, progress, reviews, now]);

  if (parts[1] === 'coach') return <CoachPage />;
  if (!profile || !sessions || !a) return <PageSkeleton rows={6} label="Reading your training" />;

  const tracked = a.prof.n - a.prof.overall.unseen;
  const cats = (Object.keys(a.cov.categories) as TechniqueCategory[]).filter((c) => a.cov.categories[c].total > 0);
  const maxPos = Math.max(1, ...a.pos.ranked.map((r) => r.sessions));
  const target = a.st.target;
  const weeksHit = a.vol.weeks.filter((w) => w.sessions >= target).length;
  const left = Math.max(0, target - a.st.thisWeek);
  const none = sessions.length === 0;
  // what has enough behind it to be worth drawing
  // one hit or one catch is not yet a strength or a weakness
  const strong = a.sw.lowData ? [] : a.sw.strengths.filter((i) => i.n > 1);
  const weak = a.sw.lowData ? [] : a.sw.weaknesses.filter((i) => i.n > 1);
  const trends = a.intensity.points.length >= 2 || a.feel.points.length >= 2;
  const numbers = !none || a.ret.n > 0;
  const detail = tracked > 0 || a.pos.ranked.length > 0 || trends || numbers;

  return (
    <div className="page wide">
      <PageHeader title="Progress" sub="From what you have logged. Nothing is estimated." />

      <a className="fl-rank" href={href('/settings/profile')}>
        <Belt rank={profile.rank} small />
        <div className="grow">
          <div className="label">Rank you entered</div>
          <div className="item-t" style={{ textTransform: 'capitalize', fontSize: '0.9375rem' }}>{rankLabel(profile.rank)}</div>
        </div>
        <IChevron className="chev" size={18} style={{ color: 'var(--text-3)', flex: 'none' }} />
      </a>

      <div className="split fl-split">
        <div className="stack loose">
          <section className="panel tick fl-hero" aria-label="Consistency">
            <div className="row between"><span className="label">Consistency · this week</span><a className="linkish" href={href('/settings/training')}>Target {target} a week</a></div>
            {none ? (
              <p className="small muted">Your weeks show here once you log a session.</p>
            ) : (
              <>
                <div className="fl-hero-top">
                  <div className="num fl-hero-num">{a.st.thisWeek}<small> / {target}</small></div>
                  <div className="fl-hero-side">
                    <span className="fl-verdict">{left === 0 ? 'Target met' : `${left} to go`}</span>
                    <span className="tiny dim">{weeksHit} of the last {a.vol.weeks.length} weeks on target</span>
                    <span className="tiny dim">{a.st.current > 0 ? `${a.st.current} in a row · best ${a.st.best}` : `best run ${a.st.best} week${a.st.best === 1 ? '' : 's'}`}</span>
                  </div>
                </div>
                <WeekBars weeks={a.vol.weeks} target={target} />
                <p className="tiny dim">Sessions per week. The dashed line is your own target; this week is red. n = {a.vol.n} session{a.vol.n === 1 ? '' : 's'} in {a.vol.weeks.length} weeks.</p>
              </>
            )}
            {none && <button className="btn primary block" onClick={() => openLog()}><IPlus size={18} />Log your first session</button>}
          </section>

          {/* not a padded panel: seven days need the width to stay easy to tap */}
          <section className="stack tight" aria-label="Days trained and not trained">
            <span className="label">Days trained and not trained</span>
            <AttendanceCalendar sessions={sessions} daysOff={daysOff} created={profile.createdAt} now={now} />
          </section>

          {!none && (
            <section className="fl-strip" aria-label="Totals">
              <div><span className="k">Mat time</span><span className="num">{Math.round(a.mat.hours * 10) / 10}<small>H</small></span><span className="n">n = {a.mat.sessions} session{a.mat.sessions === 1 ? '' : 's'}</span></div>
              <div><span className="k">Live rounds</span><span className="num">{a.mat.rounds}</span><span className="n">logged</span></div>
              <div><span className="k">Techniques</span><span className="num">{tracked}<small>/ {a.prof.n}</small></span><span className="n">tracked</span></div>
            </section>
          )}

          {(strong.length > 0 || weak.length > 0) && (
            <div className="fl-two">
              {strong.length > 0 && (
                <section className="stack tight" aria-label="What is strong">
                  <div className="section-h"><h2>Strong</h2><span className="tiny dim">last {a.sw.windowDays} days · n = {a.sw.n}</span></div>
                  <InsightList items={strong} />
                </section>
              )}
              {weak.length > 0 && (
                <section className="stack tight" aria-label="What needs work">
                  <div className="section-h"><h2>Needs work</h2><span className="tiny dim">last {a.sw.windowDays} days · n = {a.sw.n}</span></div>
                  <InsightList items={weak} />
                </section>
              )}
            </div>
          )}
        </div>

        <div className="stack loose">
          <ProgressStudy />

          {detail && <section aria-label="Detail">
            <div className="section-h" style={{ marginBottom: 8 }}><h2>The detail</h2></div>
            <div className="folds">
              {tracked > 0 && <Collapsible title="Technique states" meta={`${tracked} of ${a.prof.n}`} defaultOpen>
                <div style={{ display: 'flex', height: 16, border: '1px solid var(--line)' }} role="img" aria-label={STATES.map((st) => `${PROFICIENCY_LABEL[st]} ${a.prof.overall[st]}`).join(', ')}>
                  {STATES.map((st) => a.prof.overall[st] > 0 && <i key={st} style={{ width: `${(a.prof.overall[st] / a.prof.n) * 100}%` }} className={`st-bar p-${st}`} />)}
                </div>
                <div className="fl-legend">
                  {STATES.map((st) => <span key={st}><i className={`st-bar p-${st}`} />{PROFICIENCY_LABEL[st]} <b>{a.prof.overall[st]}</b></span>)}
                </div>
                <p className="tiny dim">Self-assessed states across {a.prof.n} moves. They describe your study, not your rank.</p>
              </Collapsible>}

              {tracked > 0 && <Collapsible title="Coverage by category" meta={`to ${a.level} level`}>
                <div className="fl-bars">
                  {cats.map((c) => {
                    const r = a.cov.categories[c];
                    return (
                      <a key={c} href={href('/learn?cat=' + c)}>
                        <span className="t">{CATEGORY_LABEL[c]}</span>
                        <span className="b"><i style={{ width: `${(r.drillingShare ?? 0) * 100}%`, background: 'var(--st-drilling)' }} /><i style={{ width: `${(r.liveShare ?? 0) * 100}%`, background: 'var(--st-live)' }} /></span>
                        <span className="v">{r.drilling}/{r.total}</span>
                      </a>
                    );
                  })}
                </div>
                <div className="fl-legend"><span><i style={{ background: 'var(--st-drilling)' }} />Drilling or better</span><span><i style={{ background: 'var(--st-live)' }} />Hitting it live</span></div>
                <p className="tiny dim">Counts are techniques in the library up to the {a.level} belt study level, by the states you set.</p>
              </Collapsible>}

              {a.pos.ranked.length > 0 && <Collapsible title="Where you spend your time" meta={`n = ${a.pos.sessionsWithPositions}`}>
                <div className="fl-bars">
                  {a.pos.ranked.slice(0, 8).map((r) => (
                    <div key={r.position}>
                      <span className="t">{POSITION_LABEL[r.position]}</span>
                      <span className="b"><i style={{ width: `${(r.sessions / maxPos) * 100}%`, background: 'var(--ti-2)' }} /></span>
                      <span className="v">{r.sessions}</span>
                    </div>
                  ))}
                </div>
                <p className="tiny dim">Sessions that touched each position, from the positions and techniques you logged. n = {a.pos.sessionsWithPositions} of {a.pos.n} sessions carry that detail.</p>
              </Collapsible>}

              {trends && <Collapsible title="Intensity and feel" meta={`n = ${a.intensity.n}`}>
                {a.intensity.points.length >= 2 && <>
                  <span className="label">Intensity · average {a.intensity.mean?.toFixed(1) ?? '–'} of 5</span>
                  <TrendLine t={a.intensity} label="Intensity" />
                </>}
                {a.feel.points.length >= 2 && <>
                  <span className="label">How it felt · average {a.feel.mean?.toFixed(1) ?? '–'} of 5</span>
                  <TrendLine t={a.feel} label="How sessions felt" />
                </>}
                <p className="tiny dim">Dots are sessions, oldest on the left. The line is a 3-session rolling average.</p>
              </Collapsible>}

              {numbers && <Collapsible title="Submissions, attire, recall" meta="more numbers">
                <div className="fl-strip" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div><span className="k">Subs for · 90 d</span><span className="num">{a.subs.subsFor}</span><span className="n">{a.subs.forPerRound === null ? 'no rounds logged' : `${a.subs.forPerRound.toFixed(2)} a round · n = ${a.subs.n}`}</span></div>
                  <div><span className="k">Subs against · 90 d</span><span className="num">{a.subs.subsAgainst}</span><span className="n">{a.subs.againstPerRound === null ? 'no rounds logged' : `${a.subs.againstPerRound.toFixed(2)} a round · n = ${a.subs.n}`}</span></div>
                  <div><span className="k">Gi / no-gi</span><span className="num">{a.attire.gi}<small>/ {a.attire.nogi}</small></span><span className="n">n = {a.attire.n} mat sessions</span></div>
                  <div><span className="k">30-day recall</span><span className="num">{a.ret.rate === null ? '–' : Math.round(a.ret.rate * 100)}{a.ret.rate !== null && <small>%</small>}</span><span className="n">{a.ret.n ? `n = ${a.ret.n} reviews` : 'no reviews yet'}</span></div>
                </div>
              </Collapsible>}
            </div>
          </section>}

          <p className="fl-hint">Nothing on this page measures or predicts a promotion. Belts and stripes are your instructor’s decision.</p>

          <nav className="fl-links" aria-label="More">
            <a className="panel stack tight" href={href('/game/mine')}><ITree size={22} /><div><div className="item-t">My game</div><div className="item-s">Choices, gaps and plans</div></div></a>
            <a className="panel stack tight" href={href('/compete')}><IFlag size={22} /><div><div className="item-t">Competition</div><div className="item-s">Tournaments, rules, timer</div></div></a>
          </nav>
        </div>
      </div>
    </div>
  );
}
