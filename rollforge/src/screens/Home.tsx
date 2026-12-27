import { useMemo } from 'react';
import { useProfile, useProgress, useSessions } from '../data/db';
import { SESSION_LABEL } from '../data/types';
import { techniqueName } from '../data/techniques';
import { stageFor } from '../data/curriculum';
import { AVATAR_IDLE } from '../demos';
import { dueQueue } from '../logic/srs';
import { streaks } from '../logic/analytics';
import { href } from '../app/router';
import { useUI } from '../app/store';
import { KIND_LABEL, useCoach } from '../app/useCoach';
import { StageView } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { Belt, Loader, Meter, fmtDate, rankLabel, relDay } from '../ui/kit';
import { IArrow, IChevron, IFlag, ILab, ILearn, IPlus, IQuiz, ITimer, ITree } from '../ui/icons';
import type { Recommendation } from '../logic/coach';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 5 ? 'Late session' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function RecItem({ r }: { r: Recommendation }) {
  const body = (
    <>
      <div className="grow">
        <div className="row" style={{ gap: 6, marginBottom: 4 }}>
          <span className="tag">{KIND_LABEL[r.kind]}</span>
          {r.basis === 'sample' && <span className={`tag ${r.confidence === 'low' ? 'draft' : ''}`} title={`Based on a sample of ${r.n}`}>{r.confidence === 'low' ? 'Early signal' : r.confidence === 'medium' ? 'Moderate evidence' : 'Strong evidence'} · n={r.n}</span>}
        </div>
        <div className="item-t">{r.title}</div>
        <div className="item-s">{r.evidence}</div>
      </div>
      {r.action && <IChevron className="chev" size={18} />}
    </>
  );
  return r.action ? <a className="item" href={href(r.action.route)}>{body}</a> : <div className="item">{body}</div>;
}

export function Home() {
  const profile = useProfile();
  const sessions = useSessions();
  const progress = useProgress();
  const openLog = useUI((s) => s.openLog);
  const { recs } = useCoach(profile);

  const now = useMemo(() => new Date(), []);
  const look = useMemo(() => (profile ? { ...profile.look, ...rankToLook(profile.rank) } : undefined), [profile]);
  const st = useMemo(() => streaks(sessions, now, profile?.weeklyTarget ?? 3), [sessions, now, profile?.weeklyTarget]);
  const due = useMemo(() => dueQueue(progress, now), [progress, now]);
  const week = useMemo(() => {
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return DAYS.map((_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { trained: sessions.some((s) => s.date.slice(0, 10) === key), today: d.toDateString() === now.toDateString(), future: d > now };
    });
  }, [sessions, now]);

  if (!profile || !look) return <Loader />;
  const stage = stageFor(profile.rank);
  const stageItems = stage?.items.filter((i) => i.origin === 'suggested' && i.techniqueId) ?? [];
  const pm = new Map(progress.map((p) => [p.techniqueId, p]));
  const stageDone = stageItems.filter((i) => { const s = pm.get(i.techniqueId!)?.state; return s && s !== 'unseen' && s !== 'introduced'; }).length;
  const last = sessions[0];
  const top = recs.slice(0, 3);

  return (
    <div className="page wide">
      <div className="split">
        <section className="panel cut" style={{ padding: 0, overflow: 'hidden' }} aria-label="Your athlete">
          <div style={{ padding: '14px 16px 12px', borderBottom: '1px solid var(--line)' }}>
            <span className="label">{greeting(now)}</span>
            <h1 className="display d-lg" style={{ marginTop: 2 }}>{profile.name || 'Athlete'}</h1>
          </div>
          <StageView demo={AVATAR_IDLE} solo orbit autoplay lookA={look} environment={profile.environment} quality={profile.quality} labels={false} style={{ height: 'min(40dvh, 380px)' }}>
            <div className="hud" style={{ left: 0, right: 0, bottom: 0, padding: '28px 16px 14px', background: 'linear-gradient(180deg, rgba(7,8,10,0), rgba(7,8,10,.92))' }}>
              <div className="row between" style={{ marginBottom: 8 }}>
                <span className="cond" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>{rankLabel(profile.rank)}</span>
                <a className="linkish" href={href('/settings/athlete')}>Customise</a>
              </div>
              <Belt rank={profile.rank} />
            </div>
          </StageView>
        </section>

        <div className="stack loose">
          <section className="panel tick stack" aria-label="This week">
            <div className="row between">
              <span className="label">This week</span>
              <span className="tiny dim">{st.current > 0 ? `${st.current} week${st.current > 1 ? 's' : ''} on target` : 'Target: ' + st.target + ' a week'}</span>
            </div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 14 }}>
              <div className="num" style={{ fontSize: 56 }}>{st.thisWeek}<span className="dim" style={{ fontSize: 28 }}> / {st.target}</span></div>
              <div className="grow stack tight" style={{ paddingBottom: 6 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }} role="img" aria-label={`${st.thisWeek} sessions logged this week`}>
                  {week.map((d, i) => (
                    <div key={i} style={{ textAlign: 'center' }}>
                      <div style={{ height: 22, background: d.trained ? 'var(--red)' : 'var(--ob-4)', opacity: d.future && !d.trained ? 0.45 : 1, outline: d.today ? '1px solid var(--ti-2)' : 'none', outlineOffset: 2 }} />
                      <span className="label" style={{ fontSize: 11, color: d.today ? 'var(--text)' : undefined }}>{DAYS[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <button className="btn primary block" onClick={() => openLog()}><IPlus size={20} />Log a session</button>
          </section>

          {due.length > 0 && (
            <a className="panel row" href={href('/train/review')} style={{ gap: 14 }}>
              <div className="num" style={{ fontSize: 44, color: 'var(--red)' }}>{due.length}</div>
              <div className="grow"><div className="item-t">Technique{due.length > 1 ? 's' : ''} due for review</div><div className="item-s">{due.slice(0, 2).map((d) => techniqueName(d.techniqueId)).join(' · ')}{due.length > 2 ? ` · +${due.length - 2}` : ''}</div></div>
              <IArrow />
            </a>
          )}
        </div>
      </div>

      <section className="stack">
        <div className="section-h"><h2>Work on next</h2><a href={href('/progress/coach')}>All suggestions</a></div>
        {top.length ? <div className="list">{top.map((r) => <RecItem key={r.id} r={r} />)}</div> : <p className="muted small">Nothing urgent. Keep logging and the suggestions sharpen.</p>}
        <p className="tiny dim">Suggestions come from a transparent rules engine using only what you have logged. It does not replace your instructor.</p>
      </section>

      {stage && (
        <section className="stack">
          <div className="section-h"><h2>Study plan</h2><a href={href('/learn/curriculum')}>Open</a></div>
          <a className="panel stack tight" href={href('/learn/curriculum')}>
            <div className="row between"><span className="item-t">{stage.title}</span><span className="num" style={{ fontSize: 22 }}>{stageDone}<span className="dim"> / {stageItems.length}</span></span></div>
            <p className="small muted">{stage.theme}</p>
            <Meter value={stageItems.length ? stageDone / stageItems.length : 0} />
            <span className="tiny dim">Suggested milestones at drilling level or better. A study guide only — promotions are your instructor’s decision.</span>
          </a>
        </section>
      )}

      <section className="stack">
        <div className="section-h"><h2>Go to</h2></div>
        <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          {[
            { to: '/lab', Icon: ILab, t: '3D Lab', s: 'Rotate, slow down, study' },
            { to: '/learn', Icon: ILearn, t: 'Library', s: 'Every technique' },
            { to: '/game', Icon: ITree, t: 'My game', s: 'Plans and decision trees' },
            { to: '/train/quiz', Icon: IQuiz, t: 'Quiz', s: 'Test your recall' },
            { to: '/compete/timer', Icon: ITimer, t: 'Round timer', s: 'Rounds and rest' },
            { to: '/compete', Icon: IFlag, t: 'Compete', s: 'Rules, scoring, record' },
          ].map(({ to, Icon, t, s }) => (
            <a key={to} className="panel stack tight" href={href(to)} style={{ minHeight: 104 }}>
              <Icon size={26} style={{ color: 'var(--ti-2)' }} />
              <div><div className="cond" style={{ fontSize: 18, textTransform: 'uppercase', letterSpacing: '.06em' }}>{t}</div><div className="item-s">{s}</div></div>
            </a>
          ))}
        </div>
      </section>

      <section className="stack">
        <div className="section-h"><h2>Last session</h2><a href={href('/train')}>Journal</a></div>
        {last ? (
          <a className="panel stack tight" href={href('/train/s/' + last.id)}>
            <div className="row between"><span className="item-t">{SESSION_LABEL[last.type]} · {last.attire === 'gi' ? 'Gi' : 'No-gi'}</span><span className="tiny dim">{relDay(last.date)} · {fmtDate(last.date)}</span></div>
            <div className="small muted">{last.durationMin} min · {last.rounds} round{last.rounds === 1 ? '' : 's'}{last.techniques.length ? ' · ' + last.techniques.slice(0, 3).map((t) => techniqueName(t.techniqueId)).join(', ') : ''}</div>
            {last.notes && <p className="small clamp-2">{last.notes}</p>}
          </a>
        ) : (
          <div className="empty"><h3>No sessions yet</h3><p className="muted small">Log your first class. It takes two taps, and everything else in ROLLFORGE gets smarter from it.</p><button className="btn" onClick={() => openLog()}><IPlus size={18} />Log a session</button></div>
        )}
      </section>
    </div>
  );
}
