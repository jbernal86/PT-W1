// PROGRESS: analytics with visible sample sizes, strengths / weaknesses, and the full coach list.
import { useMemo } from 'react';
import { useProfile, useProgress, useReviews, useSessions } from '../data/db';
import { CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, PROFICIENCY_ORDER, type Proficiency, type TechniqueCategory } from '../data/types';
import { TECHNIQUES } from '../data/techniques';
import {
  attireSplit, beltLevel, categoryCoverage, feelTrend, intensityTrend, matTime, positionExposure, proficiencyBreakdown, streaks, strengthsAndWeaknesses,
  submissionBalance, weeklyVolume, LOW_DATA_MIN_SESSIONS, type Insight, type Trend,
} from '../logic/analytics';
import { retention } from '../logic/srs';
import { COACH_DISCLAIMER, CONFIDENCE_THRESHOLDS, RULES } from '../logic/coach';
import { back, href } from '../app/router';
import { useUI } from '../app/store';
import { useCoach } from '../app/useCoach';
import { RecItem } from './Home';
import { Belt, Empty, Loader, rankLabel } from '../ui/kit';
import { IBack, IChevron, IFlag, IInfo, IPlus, ITree } from '../ui/icons';

const STATE_COLOR: Record<Proficiency, string> = {
  unseen: 'var(--ob-4)', introduced: '#4a4f59', drilling: '#7c828d', situational: '#aeb3bc', live: '#e9eaec', reliable: 'var(--red)', 'needs-review': 'var(--warn)',
};

function WeekBars({ weeks, target }: { weeks: { weekStart: string; sessions: number }[]; target: number }) {
  const W = 320, H = 120, pad = 18;
  const max = Math.max(target, ...weeks.map((w) => w.sessions), 1);
  const bw = (W - pad) / weeks.length;
  const y = (v: number) => H - 18 - (v / max) * (H - 30);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sessions per week for the last ${weeks.length} weeks. ${weeks.map((w) => w.sessions).join(', ')}.`} style={{ width: '100%', height: 'auto' }}>
      <line className="axis" x1={pad} y1={H - 18} x2={W} y2={H - 18} />
      <line className="goal" x1={pad} y1={y(target)} x2={W} y2={y(target)} />
      <text x={0} y={y(target) + 4}>{target}</text>
      {weeks.map((w, i) => (
        <g key={w.weekStart}>
          <rect className={`bar${i === weeks.length - 1 ? ' hot' : ''}`} x={pad + i * bw + 2} y={y(w.sessions)} width={Math.max(2, bw - 4)} height={H - 18 - y(w.sessions)} opacity={w.sessions >= target || i === weeks.length - 1 ? 1 : 0.55} />
          {w.sessions > 0 && <text x={pad + i * bw + bw / 2} y={y(w.sessions) - 4} textAnchor="middle">{w.sessions}</text>}
          {(i === 0 || i === weeks.length - 1) && <text x={pad + i * bw + bw / 2} y={H - 4} textAnchor={i === 0 ? 'start' : 'end'}>{i === 0 ? w.weekStart.slice(5) : 'this wk'}</text>}
        </g>
      ))}
    </svg>
  );
}

function TrendLine({ t, label }: { t: Trend; label: string }) {
  const W = 320, H = 90;
  if (t.points.length < 2) return <p className="small muted">Needs at least two sessions.</p>;
  const x = (i: number) => 8 + (i / (t.points.length - 1)) * (W - 16);
  const y = (v: number) => H - 12 - ((v - 1) / 4) * (H - 24);
  const path = t.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rolling).toFixed(1)}`).join(' ');
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} over the last ${t.n} sessions, average ${t.mean?.toFixed(1)} out of 5.`} style={{ width: '100%', height: 'auto' }}>
      {[1, 3, 5].map((v) => <g key={v}><line className="axis" x1={8} x2={W - 8} y1={y(v)} y2={y(v)} opacity={0.5} /><text x={0} y={y(v) + 3}>{v}</text></g>)}
      {t.points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={2.5} fill="var(--ti-1)" />)}
      <path d={path} fill="none" stroke="var(--red)" strokeWidth={2} />
    </svg>
  );
}

function InsightList({ items, empty }: { items: Insight[]; empty: string }) {
  if (!items.length) return <p className="small muted">{empty}</p>;
  return (
    <div className="list">
      {items.map((it) => {
        const to = it.kind === 'technique' ? '/learn/t/' + it.id : it.kind === 'position' ? '/learn?pos=' + it.id : '/learn?cat=' + it.id;
        return (
          <a key={it.kind + it.id} className="item" href={href(to)}>
            <div className="grow"><div className="item-t">{it.label}</div><div className="item-s">{it.evidence}</div></div>
            <span className="tag">n={it.n}</span><IChevron className="chev" size={18} />
          </a>
        );
      })}
    </div>
  );
}

function CoachPage() {
  const profile = useProfile();
  const { recs } = useCoach(profile);
  return (
    <div className="page">
      <button className="linkish row" onClick={() => back('/progress')}><IBack size={16} />Progress</button>
      <header className="stack tight"><h1 className="display d-lg">Coach</h1><p className="muted">What to work on next, with the rule and the numbers behind every suggestion.</p></header>
      <div className="note"><IInfo size={18} /><div>{COACH_DISCLAIMER}</div></div>
      {recs.length ? <div className="list">{recs.map((r) => <RecItem key={r.id} r={r} />)}</div> : <Empty title="No suggestions right now">Log a few sessions and rate some techniques. The rules need something to read.</Empty>}
      {recs.length > 0 && (
        <section className="stack tight">
          <div className="section-h"><h2>Why each one</h2></div>
          {recs.map((r) => <div key={r.id} className="panel stack tight"><span className="item-t">{r.title}</span><p className="small muted">{r.why}</p><p className="tiny dim">{r.evidence} · {r.basis === 'record' ? 'read directly from your records' : `sample of ${r.n}, ${r.confidence} confidence`}</p></div>)}
        </section>
      )}
      <section className="stack tight">
        <div className="section-h"><h2>How the coach thinks</h2></div>
        <p className="small muted">These are all of its rules. There is no model, no network call and no hidden scoring. Confidence comes only from sample size: under {CONFIDENCE_THRESHOLDS.medium} is an early signal, {CONFIDENCE_THRESHOLDS.medium}–{CONFIDENCE_THRESHOLDS.high - 1} moderate, {CONFIDENCE_THRESHOLDS.high}+ strong.</p>
        <div className="list">{RULES.map((r) => <div key={r.id} className="item" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}><div className="grow"><div className="label">{r.id}</div><div className="small">{r.description}</div></div></div>)}</div>
        <p className="tiny dim">An optional external AI coach is not connected. It stays off unless you set it up in Settings, and nothing leaves this device until you do.</p>
      </section>
    </div>
  );
}

export function Progress({ parts }: { parts: string[] }) {
  const profile = useProfile();
  const sessions = useSessions();
  const progress = useProgress();
  const reviews = useReviews();
  const openLog = useUI((s) => s.openLog);
  const { recs } = useCoach(profile);
  const now = useMemo(() => new Date(), []);

  const a = useMemo(() => {
    if (!profile) return null;
    const level = beltLevel(profile.rank);
    return {
      mat: matTime(sessions), vol: weeklyVolume(sessions, now, 12), st: streaks(sessions, now, profile.weeklyTarget), attire: attireSplit(sessions),
      pos: positionExposure(sessions, TECHNIQUES), subs: submissionBalance(sessions, 90, now), prof: proficiencyBreakdown(progress, TECHNIQUES),
      cov: categoryCoverage(progress, TECHNIQUES, { maxLevel: level }), sw: strengthsAndWeaknesses(sessions, progress, TECHNIQUES, now, { belt: level }),
      intensity: intensityTrend(sessions), feel: feelTrend(sessions), ret: retention(reviews, now, 30), level,
    };
  }, [profile, sessions, progress, reviews, now]);

  if (parts[1] === 'coach') return <CoachPage />;
  if (!profile || !a) return <Loader />;

  const tracked = a.prof.n - a.prof.overall.unseen;
  const cats = (Object.keys(a.cov.categories) as TechniqueCategory[]).filter((c) => a.cov.categories[c].total > 0);
  const maxPos = Math.max(1, ...a.pos.ranked.map((r) => r.sessions));

  return (
    <div className="page wide">
      <header className="stack tight">
        <h1 className="display d-lg">Progress</h1>
        <div className="row between wrap"><span className="cond" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>{rankLabel(profile.rank)}</span><a className="linkish" href={href('/settings/profile')}>Update rank</a></div>
        <Belt rank={profile.rank} />
      </header>

      <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <div className="stat"><span className="label">Mat time</span><span className="num">{a.mat.hours}<small>H</small></span><span className="stat-n">{a.mat.sessions} mat session{a.mat.sessions === 1 ? '' : 's'}{a.mat.firstSession ? ` since ${a.mat.firstSession}` : ''}</span></div>
        <div className="stat"><span className="label">Live rounds</span><span className="num">{a.mat.rounds}</span><span className="stat-n">logged rounds</span></div>
        <div className="stat"><span className="label">Weeks on target</span><span className="num">{a.st.current}</span><span className="stat-n">best {a.st.best} · target {a.st.target}/week</span></div>
        <div className="stat"><span className="label">Techniques tracked</span><span className="num">{tracked}<small>/ {a.prof.n}</small></span><span className="stat-n">{a.prof.overall.reliable} reliable · {a.prof.overall.live} live</span></div>
      </div>

      {sessions.length === 0 && <Empty title="No training data yet" action={<button className="btn primary" onClick={() => openLog()}><IPlus size={18} />Log a session</button>}>Charts fill in as you log. Nothing here is estimated or made up; every number shows how many sessions it is based on.</Empty>}

      <div className="split">
        <div className="stack loose">
          <section className="panel stack">
            <div className="section-h"><h2>Sessions per week</h2><span className="tiny dim">n = {a.vol.n} in 12 weeks</span></div>
            <WeekBars weeks={a.vol.weeks} target={a.st.target} />
            <p className="tiny dim">Dashed line is your weekly target. The current week is red.</p>
          </section>

          <section className="panel stack">
            <div className="section-h"><h2>Technique states</h2><span className="tiny dim">{a.prof.n} records</span></div>
            <div style={{ display: 'flex', height: 16, border: '1px solid var(--line)' }} role="img" aria-label={[...PROFICIENCY_ORDER, 'needs-review' as Proficiency].map((s) => `${PROFICIENCY_LABEL[s]} ${a.prof.overall[s]}`).join(', ')}>
              {([...PROFICIENCY_ORDER, 'needs-review'] as Proficiency[]).map((s) => a.prof.overall[s] > 0 && <i key={s} style={{ width: `${(a.prof.overall[s] / a.prof.n) * 100}%`, background: STATE_COLOR[s] }} />)}
            </div>
            <div className="row wrap" style={{ gap: '6px 14px' }}>
              {([...PROFICIENCY_ORDER, 'needs-review'] as Proficiency[]).map((s) => <span key={s} className="row tiny" style={{ gap: 6 }}><i style={{ width: 10, height: 10, background: STATE_COLOR[s], border: '1px solid var(--line-2)' }} />{PROFICIENCY_LABEL[s]} <b style={{ color: 'var(--text)' }}>{a.prof.overall[s]}</b></span>)}
            </div>
            <p className="tiny dim">Self-assessed states. They describe your study, not your rank.</p>
          </section>

          <section className="panel stack">
            <div className="section-h"><h2>Coverage by category</h2><span className="tiny dim">up to {a.level} belt level</span></div>
            <div className="stack tight">
              {cats.map((c) => {
                const r = a.cov.categories[c];
                return (
                  <a key={c} href={href('/learn?cat=' + c)} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 54px', gap: 10, alignItems: 'center', minHeight: 32 }}>
                    <span className="small">{CATEGORY_LABEL[c]}</span>
                    <span style={{ position: 'relative', height: 10, background: 'var(--ob-4)' }}>
                      <i style={{ position: 'absolute', inset: 0, width: `${(r.drillingShare ?? 0) * 100}%`, background: 'var(--ti-1)' }} />
                      <i style={{ position: 'absolute', inset: 0, width: `${(r.liveShare ?? 0) * 100}%`, background: 'var(--red)' }} />
                    </span>
                    <span className="tiny dim" style={{ textAlign: 'right' }}>{r.drilling}/{r.total}</span>
                  </a>
                );
              })}
            </div>
            <div className="row tiny" style={{ gap: 14 }}><span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, background: 'var(--ti-1)' }} />Drilling or better</span><span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, background: 'var(--red)' }} />Hitting it live</span></div>
          </section>

          {a.pos.ranked.length > 0 && (
            <section className="panel stack">
              <div className="section-h"><h2>Where you spend your time</h2><span className="tiny dim">n = {a.pos.sessionsWithPositions} of {a.pos.n} sessions</span></div>
              <div className="stack tight">
                {a.pos.ranked.slice(0, 8).map((r) => (
                  <div key={r.position} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 28px', gap: 10, alignItems: 'center' }}>
                    <span className="small">{POSITION_LABEL[r.position]}</span>
                    <span style={{ height: 10, background: 'var(--ob-4)' }}><i style={{ display: 'block', height: '100%', width: `${(r.sessions / maxPos) * 100}%`, background: 'var(--ti-2)' }} /></span>
                    <span className="tiny dim" style={{ textAlign: 'right' }}>{r.sessions}</span>
                  </div>
                ))}
              </div>
              <p className="tiny dim">Sessions that touched each position, from positions and techniques you logged.</p>
            </section>
          )}

          {sessions.length >= 2 && (
            <section className="panel stack">
              <div className="section-h"><h2>Intensity and feel</h2><span className="tiny dim">last {a.intensity.n} sessions</span></div>
              <span className="label">Intensity · avg {a.intensity.mean?.toFixed(1) ?? '–'}</span>
              <TrendLine t={a.intensity} label="Intensity" />
              <span className="label">How it felt · avg {a.feel.mean?.toFixed(1) ?? '–'}</span>
              <TrendLine t={a.feel} label="How sessions felt" />
              <p className="tiny dim">Dots are sessions; the line is a 3-session rolling average.</p>
            </section>
          )}
        </div>

        <div className="stack loose">
          <section className="stack">
            <div className="section-h"><h2>Coach</h2><a href={href('/progress/coach')}>All and how it works</a></div>
            {recs.length ? <div className="list">{recs.slice(0, 4).map((r) => <RecItem key={r.id} r={r} />)}</div> : <p className="small muted">No suggestions right now.</p>}
          </section>

          <section className="stack">
            <div className="section-h"><h2>Strengths</h2><span className="tiny dim">last {a.sw.windowDays} days · n = {a.sw.n}</span></div>
            {a.sw.lowData ? <p className="small muted">Needs at least {LOW_DATA_MIN_SESSIONS} mat sessions in the window before it says anything. You have {a.sw.n}. No guesses until then.</p> : <InsightList items={a.sw.strengths} empty="Nothing stands out yet. Log technique outcomes (hit, defended) to surface strengths." />}
          </section>
          <section className="stack">
            <div className="section-h"><h2>Weaknesses</h2></div>
            {a.sw.lowData ? <p className="small muted">Same threshold applies.</p> : <InsightList items={a.sw.weaknesses} empty="No clear gaps in the data. Log what catches you to make this useful." />}
          </section>

          <section className="grid-2">
            <div className="stat"><span className="label">Subs for · 90 d</span><span className="num">{a.subs.subsFor}</span><span className="stat-n">{a.subs.forPerRound === null ? 'no rounds logged' : `${a.subs.forPerRound.toFixed(2)} per round · n = ${a.subs.n}`}</span></div>
            <div className="stat"><span className="label">Subs against · 90 d</span><span className="num">{a.subs.subsAgainst}</span><span className="stat-n">{a.subs.againstPerRound === null ? 'no rounds logged' : `${a.subs.againstPerRound.toFixed(2)} per round · n = ${a.subs.n}`}</span></div>
            <div className="stat"><span className="label">Gi / No-gi</span><span className="num">{a.attire.gi}<small>/ {a.attire.nogi}</small></span><span className="stat-n">n = {a.attire.n} mat sessions</span></div>
            <div className="stat"><span className="label">30-day recall</span><span className="num">{a.ret.rate === null ? '–' : Math.round(a.ret.rate * 100)}<small>{a.ret.rate === null ? '' : '%'}</small></span><span className="stat-n">{a.ret.n ? `n = ${a.ret.n} reviews` : 'no reviews yet'}</span></div>
          </section>

          <section className="stack tight">
            <a className="panel row" href={href('/game')}><ITree size={24} /><div className="grow"><div className="item-t">My game</div><div className="item-s">Game plans, decision trees, “What happens next?”</div></div><IChevron size={18} /></a>
            <a className="panel row" href={href('/compete')}><IFlag size={24} /><div className="grow"><div className="item-t">Competition</div><div className="item-s">Tournaments, record, rules, scoring simulator, timer</div></div><IChevron size={18} /></a>
          </section>
        </div>
      </div>
    </div>
  );
}
