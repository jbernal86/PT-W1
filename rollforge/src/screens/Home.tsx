// HOME. The first screen answers three things without scrolling: who am I and what rank, how is this week going against
// my target, and what is the one thing to work on today. "Before class" and "What went wrong" are one tap away. Everything
// else (other suggestions, study plan, shortcuts, journal) follows.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { localIso, useDaysOff, useProfile } from '../data/db';
import { attendance, dayKey, recordStart } from '../logic/attendance';
import { DaySheet, lastTrainedText } from '../ui/Attendance';
import { DAY_OFF_LABEL, SESSION_LABEL } from '../data/types';
import { TECHNIQUES, techniqueName } from '../data/techniques';
import { stageFor } from '../data/curriculum';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { AVATAR_IDLE } from '../demos/idle';
import type { Stage } from '../engine/stage';
import { streaks } from '../logic/analytics';
import { greeting, varied } from '../logic/home';
import { todaysFocus } from '../logic/training';
import { studyCount } from '../logic/studyPlan';
import { href, nav } from '../app/router';
import { useUI } from '../app/store';
import { KIND_LABEL, useCoach } from '../app/useCoach';
import { useNow } from '../app/useNow';
import { StageView } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { sentenceCase } from '../ui/names';
import { withShownNames } from '../ui/shownNames';
import { PageHeader, Belt, Collapsible, Meter, PageSkeleton, Section, fmtDate, rankLabel, relDay, useMedia } from '../ui/kit';
import { BackupReminder } from '../ui/BackupReminder';
import '../styles/study.css';
import { IArrow, IChevron, IFlag, ILab, ILearn, IPlus, IQuiz, ITimer, ITree } from '../ui/icons';
import { goalLabel, type Recommendation } from '../logic/coach';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LOG_ROUTE = '/train/log';
const FOCUS_FROM = { stated: 'Your words', problem: 'From your log', position: 'From your log', coach: 'Suggestion' } as const;

const IN_3D = TECHNIQUES.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id)).length;

/** Evidence tag for a suggestion: how much data is behind it. Shown wherever a sample-based suggestion appears. */
function EvidenceTag({ r }: { r: Recommendation }) {
  if (r.basis !== 'sample') return null;
  return <span className={`tag ${r.confidence === 'low' ? 'draft' : ''}`} title={`Based on a sample of ${r.n}`}>{r.confidence === 'low' ? 'Early signal' : r.confidence === 'medium' ? 'Moderate evidence' : 'Strong evidence'} · n={r.n}</span>;
}

/** Says when something is higher up because of a goal the user picked. */
function GoalTag({ r }: { r: Recommendation }) {
  return r.goal ? <span className="tag">Your goal: {goalLabel(r.goal)}</span> : null;
}

export function RecItem({ r }: { r: Recommendation }) {
  const body = (
    <>
      <div className="grow">
        <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
          <span className="tag">{KIND_LABEL[r.kind]}</span>
          <EvidenceTag r={r} />
          <GoalTag r={r} />
        </div>
        <div className="item-t">{withShownNames(r.title)}</div>
        <div className="item-s">{withShownNames(r.evidence)}</div>
      </div>
      {r.action && <IChevron className="chev" size={18} />}
    </>
  );
  return r.action ? <a className="item" href={href(r.action.route)}>{body}</a> : <div className="item">{body}</div>;
}

/** Chest-up, three-quarter view with the athlete on the right of the frame, leaving the left for name and rank. */
function frameAthlete(s: Stage) {
  const head = s.A.bonePos('head');
  const yaw = 0.52;
  const dist = 1.95;
  const dir = [Math.sin(yaw), 0.06, Math.cos(yaw)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const halfW = dist * Math.tan((s.camera.fov * Math.PI) / 360) * s.camera.aspect;
  const shift = Math.min(0.78, halfW * 0.46);
  const t: [number, number, number] = [head.x - right[0] * shift, head.y - 0.34, head.z - right[2] * shift];
  s.setCameraPose([t[0] + dir[0] * dist, t[1] + dir[1] * dist, t[2] + dir[2] * dist], t);
}

export function Home() {
  const profile = useProfile();
  const openLog = useUI((s) => s.openLog);
  const clock = useNow();
  const { recs, input, loading } = useCoach(profile, clock);
  const stageRef = useRef<Stage | null>(null);
  const wide = useMedia('(min-width: 960px)');

  const now = useMemo(() => new Date(), [clock, input]); // eslint-disable-line react-hooks/exhaustive-deps
  const { sessions, progress } = useMemo(() => ({ sessions: input?.sessions ?? [], progress: input?.progress ?? [] }), [input]);
  const focus = useMemo(() => (input && input.sessions.length ? todaysFocus({ ...input, notes: [] }, now).focus : null), [input, now]);
  const look = useMemo(() => (profile ? { ...profile.look, ...rankToLook(profile.rank) } : undefined), [profile]);
  const st = useMemo(() => streaks(sessions, now, profile?.weeklyTarget ?? 3), [sessions, now, profile?.weeklyTarget]);
  const daysOff = useDaysOff();
  const week = useMemo(() => {
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return DAYS.map((_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { off: daysOff.some((x) => x.id === key), trained: sessions.some((s) => s.date.slice(0, 10) === key), today: d.toDateString() === now.toDateString(), future: d > now };
    });
  }, [sessions, daysOff, now]);

  const reduce = !!profile?.reduceMotion;
  const [today, setToday] = useState(false);
  const gap = useMemo(() => attendance(sessions, daysOff, recordStart(sessions, daysOff, profile?.createdAt ?? localIso(now)), now), [sessions, daysOff, profile?.createdAt, now]);
  const todayKey = dayKey(now);
  const todayDay = { key: todayKey, day: now.getDate(), today: true, state: sessions.some((s) => s.date.slice(0, 10) === todayKey) ? 'trained' as const : daysOff.find((d) => d.id === todayKey)?.reason ?? 'blank' as const };
  const onStage = useCallback((s: Stage | null) => {
    stageRef.current = s;
    if (!s) return;
    s.ready.then(() => {
      if (stageRef.current !== s) return;
      frameAthlete(s);
      if (!reduce && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) { s.setLoopStep(true); s.play(); }
    });
  }, [reduce]);
  useEffect(() => {
    const onResize = () => { if (stageRef.current) frameAthlete(stageRef.current); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // nothing about the user is said until it has been read: a full journal must never be greeted as an empty one
  if (!profile || !look || loading || !input) return <PageSkeleton rows={4} />;
  const stage = stageFor(profile.rank);
  const studied = stage ? studyCount(stage, input.marks, new Map(progress.map((p) => [p.techniqueId, p]))) : { done: 0, total: 0 };
  const last = sessions[0];

  const more = varied(recs.filter((r) => !(sessions.length === 0 && r.action?.route === LOG_ROUTE)), 3, []);
  const weekNote = st.thisWeek >= st.target ? 'Target met' : `${st.target - st.thisWeek} to go`;

  const hero = (
    <section className="hero" aria-label="Your athlete, rank and week">
      <StageView demo={AVATAR_IDLE} solo interactive={false} lookA={look} environment={profile.environment} quality={profile.quality} labels={false} className="hero-stage" onStage={onStage} fallback={<p className="hero-no3d tiny muted">This device cannot show your athlete in 3D</p>}>
        <div className="hero-over" style={{ background: 'linear-gradient(90deg, rgba(7,8,10,.94) 0%, rgba(7,8,10,.82) 38%, rgba(7,8,10,0) 72%)' }}>
          {wide && (
            <div className="hero-id">
              <span className="label">{greeting(now)}</span>
              <h1 className="hero-name">{profile.name || 'Athlete'}</h1>
            </div>
          )}
          <div className="hero-rank">
            <Belt rank={profile.rank} small />
            <div className="row"><span className="cond">{rankLabel(profile.rank)}</span><a className="linkish hero-custom" href={href('/settings/athlete')}>Customize</a></div>
          </div>
        </div>
      </StageView>
      <div className="hero-week">
        <div>
          <span className="label" style={{ display: 'block', marginBottom: 4 }}>This week</span>
          <div className="big">{st.thisWeek}<small> / {st.target}</small></div>
        </div>
        <div className="stack tight">
          <div className="week-days" role="img" aria-label={`${st.thisWeek} of ${st.target} sessions logged this week`}>
            {week.map((d, i) => (
              <div key={i}>
                <i className={`${d.trained ? 'on' : d.off ? 'off' : ''}${d.future && !d.trained ? ' future' : ''}${d.today ? ' today' : ''}`} />
                <span className={d.today ? 'today' : undefined}>{DAYS[i]}</span>
              </div>
            ))}
          </div>
          <span className="tiny dim">{weekNote}{st.current > 0 ? ` · ${st.current} week${st.current > 1 ? 's' : ''} on target` : ''} · {lastTrainedText(gap)}</span>
          <button type="button" className="linkish" style={{ alignSelf: 'flex-start', minHeight: 44 }} onClick={() => setToday(true)}>{todayDay.state === 'trained' ? 'Missed a day?' : todayDay.state === 'blank' ? 'Didn’t train today?' : `Today: ${DAY_OFF_LABEL[todayDay.state].toLowerCase()}. Change`}</button>
        </div>
      </div>
    </section>
  );

  const nextCard = (
    <section className="next" aria-label="Today’s focus">
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="label">Today’s focus</span>
        {focus && <span className="tag">{FOCUS_FROM[focus.source]}</span>}
      </div>
      {focus ? (
        <div>
          <h2 className="next-t">{withShownNames(focus.title)}</h2>
          <p className="next-s clamp-2">{withShownNames(focus.why)}</p>
          <p className="tiny dim" style={{ marginTop: 4 }}>{withShownNames(focus.evidence)}</p>
        </div>
      ) : (
        <div>
          <h2 className="next-t">Log your first session</h2>
          <p className="next-s">It takes two taps. Your focus, reviews and progress all build from what you log.</p>
        </div>
      )}
      <div className="st-two">
        {focus
          ? <button className="btn primary" onClick={() => nav('/train/next')}>Before class</button>
          : <button className="btn primary" onClick={() => openLog()}><IPlus size={20} />Log a session</button>}
        <a className="btn" href={href('/train/wrong')}>What went wrong</a>
      </div>
    </section>
  );

  const work = more.length > 0 && (
    <div className="folds">
      <Collapsible title="Work on next" meta={more.length} defaultOpen={wide}>
        <div className="list">{more.map((r) => <RecItem key={r.id} r={r} />)}</div>
        <a className="linkish" style={{ alignSelf: 'flex-start', minHeight: 44, display: 'inline-flex', alignItems: 'center' }} href={href('/progress/coach')}>All suggestions</a>
        <p className="tiny dim">Suggestions use only what you have logged on this device. Your instructor comes first.</p>
      </Collapsible>
    </div>
  );

  const tiles = (
    <Section title="Go to">
      <nav className="tiles" aria-label="Shortcuts">
        {[
          { to: '/lab', Icon: ILab, t: '3D Lab', s: `${IN_3D} techniques in 3D so far` },
          { to: '/learn', Icon: ILearn, t: 'Moves', s: `All ${TECHNIQUES.length}, by position` },
          { to: '/game/mine', Icon: ITree, t: 'My game', s: 'Choices, gaps and plans' },
          { to: '/train/quiz', Icon: IQuiz, t: 'Quiz', s: 'Test your recall' },
          { to: '/compete/timer', Icon: ITimer, t: 'Round timer', s: 'Rounds and rest' },
          { to: '/compete', Icon: IFlag, t: 'Competition', s: 'Rules, scoring, record' },
        ].map(({ to, Icon, t, s }) => (
          <a key={to} className="tile" href={href(to)}>
            <Icon size={22} />
            <div><div className="t">{t}</div><div className="s">{s}</div></div>
          </a>
        ))}
      </nav>
    </Section>
  );

  const study = stage && (
    <Section title="Study plan" action={<a href={href('/learn/curriculum')}>Open</a>}>
      <a className="panel stack tight" href={href('/learn/curriculum')}>
        <div className="row between"><span className="item-t">{stage.title}</span><span className="num" style={{ fontSize: '1.375rem' }}>{studied.done}<span className="dim"> / {studied.total}</span></span></div>
        <Meter value={studied.total ? studied.done / studied.total : 0} />
        <span className="tiny dim">A study guide only. Promotions are your instructor’s decision.</span>
      </a>
    </Section>
  );

  const lastSession = (
    <Section title="Last session" action={<a href={href('/train')}>Journal</a>}>
      {last ? (
        <div className="list">
          <a className="item" href={href('/train/s/' + last.id)}>
            <div className="grow">
              <div className="item-t">{SESSION_LABEL[last.type]} · {last.attire === 'gi' ? 'Gi' : 'No-gi'}</div>
              <div className="item-s">{relDay(last.date)} · {fmtDate(last.date)} · {last.durationMin} min · {last.rounds} round{last.rounds === 1 ? '' : 's'}</div>
              {last.techniques.length > 0 && <div className="item-s">{last.techniques.slice(0, 3).map((t) => sentenceCase(techniqueName(t.techniqueId))).join(', ')}</div>}
            </div>
            <IChevron className="chev" size={18} />
          </a>
        </div>
      ) : <p className="muted small">No sessions yet. Your journal starts with the first one you log.</p>}
    </Section>
  );

  // On a phone the name is a plain heading and today's focus comes straight after it; the athlete follows. On a laptop
  // the two sit side by side. The hero stays the same child of the first column, so resizing never rebuilds the 3D stage.
  return (
    <div className="page wide">
      <div className="split stack loose">
        <div className="stack loose">
          {!wide && <PageHeader title={profile.name || 'Athlete'} eyebrow={greeting(now)} />}
          {!wide && nextCard}
          {hero}{wide && tiles}{wide && study}
        </div>
        <div className="stack loose">{wide && nextCard}<BackupReminder />{work}{wide && lastSession}</div>
      </div>
      {today && <DaySheet day={todayDay} onClose={() => setToday(false)} />}
      {!wide && tiles}
      {!wide && study}
      {!wide && lastSession}
    </div>
  );
}
