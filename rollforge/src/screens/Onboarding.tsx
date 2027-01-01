// First-run setup: welcome, rank, how you train, athlete look, then a short "you're set" screen.
// Every step fits a phone screen: the content scrolls, the Back / Continue bar never leaves the bottom edge.
import { useMemo, useState, useEffect, useRef } from 'react';
import { useDraftState } from '../app/useDraft';
import { defaultProfile, saveProfile } from '../data/db';
import { upgradeProfileLooks } from '../engine/looks';
import { GOALS, goalLabel } from '../logic/coach';
import { LIBRARY_COUNTS, libraryLine } from '../logic/home';
import { ADULT_BELTS, type Attire, type Profile, type Rank, type YouthBelt } from '../data/types';
import { nav } from '../app/router';
import { useUI } from '../app/store';
import { AthleteCustomizer, rankToLook } from '../ui/AthleteCustomizer';
import { Belt, Chip, DraftNote, Field, MAX_DEGREE, Seg, Stepper, arrowKeys, beltName, rankLabel, useMedia, useSave } from '../ui/kit';
import { IArrow, IBack, IChevron, IShield, Mark } from '../ui/icons';
import { AthletePreview, StepDots } from '../ui/flows/parts';
import { RestoreBackup } from '../ui/RestoreBackup';
import { openSheetEntry } from '../app/router';
import '../styles/flows.css';

const YOUTH_GROUPS: YouthBelt[] = ['white', 'grey-white', 'grey', 'grey-black', 'yellow-white', 'yellow', 'yellow-black', 'orange-white', 'orange', 'orange-black', 'green-white', 'green', 'green-black'];
const STEPS = ['Rank', 'Training', 'Athlete'];
export const ATTIRE_LABEL: Record<Attire, string> = { gi: 'Gi', nogi: 'No-gi', both: 'Gi and no-gi' };

export function RankPicker({ rank, onChange }: { rank: Rank; onChange: (r: Rank) => void }) {
  const youth = rank.system === 'youth';
  return (
    <div className="stack">
      <Seg label="Belt system" value={rank.system} onChange={(system) => onChange({ system, belt: 'white', stripes: 0 })} options={[{ value: 'adult', label: 'Adult' }, { value: 'youth', label: 'Youth (under 16)' }]} />
      <div className={`fl-belts${youth ? ' youth' : ''}`} role="radiogroup" aria-label="Belt" onKeyDown={(e) => arrowKeys(e, 'radio')}>
        {(youth ? YOUTH_GROUPS : ADULT_BELTS).map((b) => {
          const on = rank.belt === b;
          const r: Rank = { system: rank.system, belt: b, stripes: on ? rank.stripes : 0, degree: on ? rank.degree : 0 };
          return (
            <button key={b} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={`fl-belt${youth && b === 'white' ? ' wide' : ''}`} onClick={() => onChange({ ...r, stripes: on ? rank.stripes : 0 })}>
              <b>{b.replace('-', ' / ')}</b>
              <Belt rank={r} small={youth} />
            </button>
          );
        })}
      </div>
      {rank.belt === 'black' ? (
        <div className="field"><span className="field-l">Degree</span><Stepper label="Black belt degree" value={rank.degree ?? 0} onChange={(degree) => onChange({ ...rank, degree })} min={0} max={MAX_DEGREE} />
          {(rank.degree ?? 0) >= 7 && <small className="fl-hint">In the IBJJF system this degree is worn as the {beltName(rank)} belt.</small>}</div>
      ) : (
        <div className="field"><span className="field-l">Stripes</span>
          <Seg label="Stripes" value={String(rank.stripes)} onChange={(v) => onChange({ ...rank, stripes: Number(v) })} options={[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))} />
        </div>
      )}
      <p className="fl-hint">Enter the rank your instructor has awarded. ROLLFORGE tracks your study and training; it never awards or predicts a belt or stripe.</p>
    </div>
  );
}

type TrainingPrefs = Pick<Profile, 'weeklyTarget' | 'attire' | 'dominantSide' | 'competes' | 'goals'>;
/** How you train: shared by setup and Settings. */
export function TrainingFields({ p, set }: { p: TrainingPrefs; set: (patch: Partial<TrainingPrefs>) => void }) {
  return (
    <>
      <div className="fl-pair">
        <div className="field"><span className="field-l">Sessions a week</span><Stepper label="Weekly session target" value={p.weeklyTarget} onChange={(weeklyTarget) => set({ weeklyTarget })} min={1} max={14} /></div>
        <div className="field"><span className="field-l">Dominant side</span><Seg label="Dominant side" value={p.dominantSide} onChange={(dominantSide) => set({ dominantSide })} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} /></div>
      </div>
      <div className="field"><span className="field-l">I train</span><Seg<Attire> label="Attire preference" value={p.attire} onChange={(attire) => set({ attire })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }, { value: 'both', label: 'Both' }]} /></div>
      <div className="field"><span className="field-l">Do you compete</span><Seg label="Competes" value={p.competes ? 'y' : 'n'} onChange={(v) => set({ competes: v === 'y' })} options={[{ value: 'n', label: 'Not now' }, { value: 'y', label: 'Yes, or planning to' }]} /></div>
      <div className="stack tight">
        <div className="fl-sec"><span className="field-l">What matters most right now</span><span className="fl-hint">Pick any</span></div>
        <div className="chips">{GOALS.map((g) => <Chip key={g} on={p.goals.includes(g)} onClick={() => set({ goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g] })}>{goalLabel(g)}</Chip>)}</div>
      </div>
    </>
  );
}

function Brand({ className }: { className: string }) {
  return <div className={className}><Mark size={30} /><span className="brand-word" style={{ fontSize: '1.5rem' }}>ROLL<b>FORGE</b></span></div>;
}

/** One history entry for each setup step taken, so Android's Back goes back a step and does not leave the app. */
function StepEntry({ onBack }: { onBack: () => void }) {
  const leave = useRef(onBack);
  leave.current = onBack;
  useEffect(() => { const entry = openSheetEntry(() => leave.current()); return () => entry.release(); }, []);
  return null;
}

export function Onboarding() {
  // 0 welcome, 1 rank, 2 training, 3 athlete, 4 done
  // Kept on this device while it is being filled in, so a refresh or a closed app picks up at the same step.
  const [blank] = useState(() => ({ step: 0, p: defaultProfile(), lookTouched: false }));
  const d = useDraftState<{ step: number; p: Profile; lookTouched: boolean }>('onboarding', blank);
  const { step, lookTouched } = d.value;
  const p = useMemo(() => upgradeProfileLooks(d.value.p), [d.value.p]);
  const wide = useMedia('(min-width: 960px)');
  const [saving, setSaving] = useState(false);
  const write = useSave();
  const openLog = useUI((s) => s.openLog);
  const setStep = (to: number) => d.setValue((cur) => ({ ...cur, step: to }));
  const set = (patch: Partial<Profile>) => d.setValue((cur) => ({ ...cur, p: { ...cur.p, ...patch } }));
  const look = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);

  // a second tap that lands on the next step must not choose something there
  const moved = useRef(0);
  const go = (to: number) => {
    if (performance.now() - moved.current < 300) return;
    moved.current = performance.now();
    // someone who trains only no-gi should not have to say so twice: dress the athlete to match unless they already changed it
    if (step === 2 && to === 3 && !lookTouched) {
      const want = p.attire === 'nogi' ? 'nogi' : 'gi';
      if (p.look.outfit.attire !== want) {
        const base = defaultProfile().look;
        set({ look: want === 'gi' ? { ...p.look, outfit: { ...p.look.outfit, attire: 'gi' }, top: base.top, bottom: base.bottom, trim: base.trim } : { ...p.look, outfit: { ...p.look.outfit, attire: 'nogi' }, top: '#1d1f24', bottom: '#1d1f24', trim: '#e11d2e' } });
      }
    }
    setStep(to);
  };

  const finish = async (then: 'home' | 'log' | 'plan') => {
    if (saving) return;
    setSaving(true);
    if (!(await write(() => saveProfile({ ...p, name: p.name.trim(), look, onboarded: true })))) { setSaving(false); return; }
    d.done();
    if (then === 'log') openLog();
    nav(then === 'plan' ? '/learn/curriculum' : '/home', true);
  };

  if (step === 0) {
    return (
      <div className="fl-welcome">
        <div className="fl-welcome-stage">
          <AthletePreview look={look} environment="forge" interactive={false} orbit={!window.matchMedia('(prefers-reduced-motion: reduce)').matches} aside={wide ? 0 : 0.2}>
            <Brand className="hud fl-welcome-brand" />
          </AthletePreview>
        </div>
        <div className="fl-welcome-copy">
          <Brand className="fl-welcome-brand inline" />
          <div className="stack tight">
            <span className="label">Brazilian Jiu-Jitsu, in three dimensions</span>
            <h1 className="display"><span>Study it. </span><span>Drill it. </span><span>Own it.</span></h1>
          </div>
          <p className="muted">{libraryLine(LIBRARY_COUNTS.techniques, LIBRARY_COUNTS.in3D)}. Follow a belt-by-belt study plan, log training in seconds and see what to work on next.</p>
          <div className="note"><IShield size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>Private by design.</b> No account. What you enter stays on this device unless you export a backup yourself.</div></div>
          <button className="btn primary block" onClick={() => go(1)}>Set up my profile<IArrow size={20} /></button>
          <RestoreBackup firstRun />
        </div>
      </div>
    );
  }

  const done = step === 4;
  // on a laptop it stands where the other steps have their title; on a phone it heads the options under the preview
  const athleteTitle = (
    <header className="stack tight">
      <h1 className={`display ${wide ? 'd-lg' : 'd-md'}`}>Build your athlete</h1>
      <p className={wide ? 'muted' : 'muted small'}>This is you in every 3D demonstration. Your belt follows your rank.</p>
    </header>
  );
  const first = p.name.trim().split(/\s+/)[0];
  return (
    <div className="fl-flow">
      {!done && Array.from({ length: step }, (_, i) => <StepEntry key={i} onBack={() => setStep(i)} />)}
      <div className="fl-flow-top">
        <div className="fl-flow-top-in">
          <div className="row between">
            <span className="label">{done ? 'Setup complete' : `Step ${step} of ${STEPS.length} · ${STEPS[step - 1]}`}</span>
            {(step === 2 || step === 3) && <button type="button" className="fl-skip" onClick={() => go(step + 1)}>Skip for now</button>}
          </div>
          <StepDots step={Math.min(step, STEPS.length)} total={STEPS.length} label={done ? 'All steps complete' : `Step ${step} of ${STEPS.length}`} />
        </div>
      </div>

      {step === 1 && (
        <div className="fl-scroll fl-onb-scroll" key="rank">
          <div className="fl-col">
            <DraftNote note={d.note ? 'restored' : null} onDiscard={d.discard} />
            <header className="stack tight"><h1 className="display d-lg">Where are you now</h1><p className="muted">Your belt sets where your study plan starts.</p></header>
            <RankPicker rank={p.rank} onChange={(rank) => set({ rank })} />
            <Field label="Name (optional)"><input className="input" value={p.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="What should we call you" autoComplete="off" enterKeyHint="done" /></Field>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="fl-scroll fl-onb-scroll" key="training">
          <div className="fl-col">
            <header className="stack tight"><h1 className="display d-lg">How you train</h1><p className="muted">Your week and your goals. A goal moves matching suggestions up, and each one says so. Change any of it later.</p></header>
            <TrainingFields p={p} set={set} />
          </div>
        </div>
      )}

      {step === 3 && wide && <div className="fl-col">{athleteTitle}</div>}
      {step === 3 && (
        <div className="fl-studio-main" key="athlete">
          <div className="fl-studio-preview">
            <AthletePreview look={look} environment="forge">
              <span className="hud fl-hud-hint">Drag to rotate</span>
            </AthletePreview>
          </div>
          <div className="fl-studio-side">
            <div className="fl-studio-opts fl-onb-scroll">
              {!wide && athleteTitle}
              <AthleteCustomizer look={look} onChange={(l) => d.setValue((cur) => ({ ...cur, lookTouched: true, p: { ...cur.p, look: l } }))} essentials />
              <p className="fl-hint">Your training partner’s look and the training environment are in Settings.</p>
            </div>
          </div>
        </div>
      )}

      {done && (
        <div className="fl-scroll fl-onb-scroll" key="done">
          <div className="fl-col">
            <header className="stack tight">
              <h1 className="display d-lg">You’re set{first ? `, ${first}` : ''}</h1>
              <p className="muted">It stays on this device. Change any of it later in Settings.</p>
            </header>
            <div className="fl-sum">
              <div><span className="k">Rank</span><span className="v stack tight" style={{ alignItems: 'flex-end' }}><span style={{ textTransform: 'capitalize' }}>{rankLabel(p.rank)}</span><Belt rank={p.rank} small style={{ width: 132 }} /></span></div>
              <div><span className="k">Training</span><span className="v">{p.weeklyTarget} session{p.weeklyTarget === 1 ? '' : 's'} a week · {ATTIRE_LABEL[p.attire]}</span></div>
              <div><span className="k">Side</span><span className="v">{p.dominantSide === 'left' ? 'Left, demos start mirrored' : 'Right'}</span></div>
              {p.goals.length > 0 && <div><span className="k">Focus</span><span className="v">{p.goals.map(goalLabel).join(', ')}</span></div>}
            </div>
            <div className="panel tick stack tight">
              <span className="label">A good first move</span>
              <div className="item-t">Put today’s training in your journal</div>
              <p className="small muted">About twenty seconds. Your review queue, progress and suggestions all build from what you log.</p>
            </div>
            <button type="button" className="linkish row" style={{ minHeight: 44, alignSelf: 'flex-start' }} onClick={() => finish('plan')}>Or open your study plan<IChevron size={16} /></button>
          </div>
        </div>
      )}

      {done ? (
        <div className="fl-bar">
          <div className="fl-bar-in" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <button className="btn primary block" disabled={saving} onClick={() => finish('log')}>Log your first session<IArrow size={20} /></button>
            <div className="row">
              <button className="btn ghost" disabled={saving} onClick={() => go(3)} aria-label="Back to the athlete step"><IBack size={18} />Back</button>
              <button className="btn ghost grow" disabled={saving} onClick={() => finish('home')}>Enter ROLLFORGE</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="fl-bar">
          <div className="fl-bar-in">
            <button className="btn ghost" onClick={() => go(step - 1)}><IBack size={18} />Back</button>
            <button className="btn primary grow" onClick={() => go(step + 1)}>Continue<IArrow size={20} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
