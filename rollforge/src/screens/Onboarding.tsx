import { useMemo, useState } from 'react';
import { defaultProfile, saveProfile } from '../data/db';
import { ADULT_BELTS, type AdultBelt, type Attire, type Profile, type Rank, type YouthBelt } from '../data/types';
import { AVATAR_IDLE } from '../demos';
import { nav } from '../app/router';
import { StageView } from '../ui/StageView';
import { AthleteCustomizer, rankToLook } from '../ui/AthleteCustomizer';
import { Belt, Chip, Field, Seg, Stepper, rankLabel } from '../ui/kit';
import { IArrow, IBack, IShield, Mark } from '../ui/icons';

const YOUTH_GROUPS: YouthBelt[] = ['white', 'grey-white', 'grey', 'grey-black', 'yellow-white', 'yellow', 'yellow-black', 'orange-white', 'orange', 'orange-black', 'green-white', 'green', 'green-black'];
export const GOALS = ['Solid fundamentals', 'Escapes and defence', 'Build a guard game', 'Guard passing', 'Submissions', 'Takedowns', 'Competition', 'Fitness', 'Self-defence'];
const STEPS = ['Welcome', 'Rank', 'Training', 'Athlete'];

export function RankPicker({ rank, onChange }: { rank: Rank; onChange: (r: Rank) => void }) {
  const youth = rank.system === 'youth';
  return (
    <div className="stack">
      <Seg label="Belt system" value={rank.system} onChange={(system) => onChange({ system, belt: 'white', stripes: 0 })} options={[{ value: 'adult', label: 'Adult' }, { value: 'youth', label: 'Youth (under 16)' }]} />
      <div className="stack tight" role="radiogroup" aria-label="Belt">
        {(youth ? YOUTH_GROUPS : ADULT_BELTS).map((b) => {
          const on = rank.belt === b;
          const r: Rank = { system: rank.system, belt: b, stripes: on ? rank.stripes : 0, degree: on ? rank.degree : 0 };
          return (
            <button key={b} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...r, stripes: on ? rank.stripes : 0 })}
              style={{ display: 'grid', gridTemplateColumns: '96px 1fr', gap: 12, alignItems: 'center', padding: '8px 10px', border: `1px solid ${on ? 'var(--text)' : 'var(--line)'}`, background: on ? 'var(--ob-3)' : 'transparent', borderRadius: 2 }}>
              <span className="cond" style={{ textAlign: 'left', textTransform: 'uppercase', letterSpacing: '.1em', fontSize: 14, color: on ? 'var(--text)' : 'var(--text-2)' }}>{b.replace('-', ' / ')}</span>
              <Belt rank={r} small={youth} />
            </button>
          );
        })}
      </div>
      {rank.belt === 'black' ? (
        <div className="field"><span className="field-l">Degree</span><Stepper label="Black belt degree" value={rank.degree ?? 0} onChange={(degree) => onChange({ ...rank, degree })} min={0} max={6} /></div>
      ) : (
        <div className="field"><span className="field-l">Stripes</span>
          <Seg label="Stripes" value={String(rank.stripes)} onChange={(v) => onChange({ ...rank, stripes: Number(v) })} options={[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))} />
        </div>
      )}
      <p className="tiny dim">Enter the rank your instructor has awarded. ROLLFORGE tracks your study and training; it never awards or predicts a belt or stripe.</p>
    </div>
  );
}

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(() => defaultProfile());
  const set = (patch: Partial<Profile>) => setP((cur) => ({ ...cur, ...patch }));
  const look = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);

  const finish = async () => {
    await saveProfile({ ...p, look, onboarded: true });
    nav('/home', true);
  };
  const next = () => (step === STEPS.length - 1 ? finish() : setStep(step + 1));

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {step === 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', minHeight: '100dvh' }}>
          <StageView demo={AVATAR_IDLE} solo orbit lookA={look} environment="forge" interactive={false} labels={false} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '58%' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '58%', background: 'linear-gradient(180deg, rgba(7,8,10,.7) 0%, rgba(7,8,10,0) 22%, rgba(7,8,10,0) 78%, #07080a 100%)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', padding: 'calc(20px + env(safe-area-inset-top)) 20px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mark size={30} /><span className="brand-word" style={{ fontSize: 24 }}>ROLL<b>FORGE</b></span>
          </div>
          <div style={{ position: 'relative', marginTop: 'auto', padding: '0 20px calc(28px + env(safe-area-inset-bottom))', maxWidth: 560 }} className="stack loose">
            <div className="stack tight">
              <span className="label red">Brazilian Jiu-Jitsu, in three dimensions</span>
              <h1 className="display d-xl">Study it.<br />Drill it.<br />Own it.</h1>
            </div>
            <p className="muted">Rotate every technique in 3D, follow a belt-by-belt study plan, log training in seconds and see what to work on next.</p>
            <div className="note"><IShield size={18} /><div><b>Private by design.</b> No account. Everything you enter stays on this device unless you export a backup yourself.</div></div>
            <button className="btn primary block" onClick={next}>Set up my profile<IArrow size={20} /></button>
          </div>
        </div>
      ) : (
        <div className="page" style={{ paddingTop: 'calc(16px + env(safe-area-inset-top))', flex: 1 }}>
          <div className="row between">
            <button className="linkish row" onClick={() => setStep(step - 1)}><IBack size={16} />Back</button>
            <span className="label">Step {step} of {STEPS.length - 1}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${STEPS.length - 1}, 1fr)`, gap: 4 }} aria-hidden="true">
            {STEPS.slice(1).map((_, i) => <i key={i} style={{ height: 3, background: i < step ? 'var(--red)' : 'var(--line-2)' }} />)}
          </div>

          {step === 1 && (
            <>
              <header className="stack tight"><h1 className="display d-lg">Where are you now</h1><p className="muted">Your belt sets the starting point of your study plan.</p></header>
              <Field label="Name (optional)"><input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="What should we call you" autoComplete="off" /></Field>
              <RankPicker rank={p.rank} onChange={(rank) => set({ rank })} />
              <div className="panel"><div className="row between"><span className="cond" style={{ textTransform: 'uppercase' }}>{rankLabel(p.rank)}</span></div><Belt rank={p.rank} style={{ marginTop: 8 }} /></div>
            </>
          )}

          {step === 2 && (
            <>
              <header className="stack tight"><h1 className="display d-lg">How you train</h1><p className="muted">Used to pace your week and tune suggestions. Change any of it later.</p></header>
              <div className="field"><span className="field-l">Sessions per week I am aiming for</span><Stepper label="Weekly session target" value={p.weeklyTarget} onChange={(weeklyTarget) => set({ weeklyTarget })} min={1} max={14} /></div>
              <div className="field"><span className="field-l">I train</span><Seg<Attire> label="Attire preference" value={p.attire} onChange={(attire) => set({ attire })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }, { value: 'both', label: 'Both' }]} /></div>
              <div className="field"><span className="field-l">Dominant side</span><Seg label="Dominant side" value={p.dominantSide} onChange={(dominantSide) => set({ dominantSide })} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} /></div>
              <div className="field"><span className="field-l">Do you compete</span><Seg label="Competes" value={p.competes ? 'y' : 'n'} onChange={(v) => set({ competes: v === 'y' })} options={[{ value: 'n', label: 'Not now' }, { value: 'y', label: 'Yes, or planning to' }]} /></div>
              <div className="stack tight">
                <span className="field-l">What matters most right now</span>
                <div className="chips">{GOALS.map((g) => <Chip key={g} on={p.goals.includes(g)} onClick={() => set({ goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g] })}>{g}</Chip>)}</div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <header className="stack tight"><h1 className="display d-lg">Build your athlete</h1><p className="muted">This is you in every 3D demonstration. Your belt follows your rank.</p></header>
              <StageView demo={AVATAR_IDLE} solo orbit lookA={look} environment="forge" labels={false} style={{ height: 'min(46dvh, 420px)', border: '1px solid var(--line)' }} />
              <AthleteCustomizer look={look} onChange={(l) => set({ look: l })} essentials />
              <p className="tiny dim">More options (hair, sleeves, detail colours, your training partner’s look, environments) are in Settings.</p>
            </>
          )}

          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <button className="btn primary block" onClick={next}>{step === STEPS.length - 1 ? 'Enter ROLLFORGE' : 'Continue'}<IArrow size={20} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
