// SETTINGS: grouped index (You / Training / App / Data) and its sub-pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraftState } from '../app/useDraft';
import { IS_ARTIFACT } from '../app/env';
import { StaleWriteError, db, downloadJson, exportBackup, getProfile, kvGet, kvSet, localDate, restoredFrom, safetyCopy, saveProfile, undoRestore, useLive, useProfile, wipeAll } from '../data/db';
import type { Profile } from '../data/types';
import { TECHNIQUES, isResearchChecked, validateTechniques } from '../data/techniques';
import { dateProblem } from '../logic/dates';
import { DEMO_TECHNIQUE_IDS, POSITION_DEMOS } from '../demos';
import { ENVIRONMENTS } from '../engine/environments';
import { LOOK_B } from '../engine/athlete';
import { VISUAL_HINTS, VISUAL_LABELS, VISUAL_MODES, type VisualMode } from '../engine/looks';
import { loadViewPrefs, saveViewPrefs } from '../app/viewPrefs';
import { detectQuality } from '../engine/stage';
import { back, cameFrom, href, nav } from '../app/router';
import { AthleteCustomizer, rankToLook } from '../ui/AthleteCustomizer';
import { arrowKeys, ActionBar, Belt, Confirm, DraftNote, ErrorNote, Field, Loader, PageHeader, Seg, Sheet, rankLabel, useSave, useToast } from '../ui/kit';
import { DATA_ROWS, RestoreBackup, fmtInstant } from '../ui/RestoreBackup';
import { IChevron, IDownload, IShield, ITrash, IWarn } from '../ui/icons';
import { AthletePreview, Notice } from '../ui/flows/parts';
import { ATTIRE_LABEL, RankPicker, TrainingFields } from './Onboarding';
import { promptInstall, useOnline, usePwa } from '../app/pwa';
import '../styles/flows.css';

const APP_VERSION = '0.1.0';
const toSettings = () => back('/settings');

/** How long a backup can sit before the app says so. Shorter inside the Claude app, where storage can be cleared. */
const STALE_DAYS = IS_ARTIFACT ? 7 : 30;

interface DataStatus { counts: Record<string, number>; last: string | null; restored: boolean; days: number | null; since: number; never: boolean; stale: boolean; label: string }

/** Live backup status: record counts, the last export from this device and what has been logged since. */
function useDataStatus(): DataStatus | undefined {
  return useLive(async () => {
    const counts: Record<string, number> = {};
    for (const [t] of DATA_ROWS) counts[t] = await db.table(t).count();
    const at = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);
    const exported = await kvGet<string | null>('backup.last', null);
    // a device that was filled from a backup file has a backup: that file
    const from = restoredFrom();
    const restored = Number.isFinite(at(from)) && !(at(exported) >= at(from));
    const last = restored ? from : exported;
    const lastT = at(last);
    const never = !Number.isFinite(lastT);
    const days = never ? null : Math.max(0, Math.floor((Date.now() - lastT) / 86400000));
    const since = never ? counts.sessions : (await db.sessions.toArray()).filter((s) => new Date(s.createdAt).getTime() > lastT).length;
    const label = never ? 'Never backed up' : days === 0 ? 'Backed up today' : days === 1 ? 'Backed up yesterday' : `Backed up ${days} days ago`;
    return { counts, last, restored, days, since, never, stale: never ? counts.sessions > 0 : days! >= STALE_DAYS || since >= 5, label };
  }, []);
}

type ProfileFields = Pick<Profile, 'name' | 'rank'> & { beltSince: string; startedTraining: string; academy: string };
const fieldsOf = (p: Profile): ProfileFields => ({ name: p.name, rank: p.rank, beltSince: p.beltSince ?? '', startedTraining: p.startedTraining ?? '', academy: p.academy ?? '' });

/** Why these dates cannot be right, or null. Both are optional. */
export function rankDatesProblem(d: Pick<ProfileFields, 'beltSince' | 'startedTraining'>, today: string): string | null {
  const bad = dateProblem(d.beltSince, 'the belt date', { required: false, max: today }) ?? dateProblem(d.startedTraining, 'the day you started training', { required: false, max: today });
  if (bad) return bad;
  return d.beltSince && d.startedTraining && d.beltSince < d.startedTraining ? 'The belt date is before the day you started training. Check both dates.' : null;
}

function ProfilePage({ p }: { p: Profile }) {
  const save = useSave();
  const form = useDraftState('profile', fieldsOf(p));
  const { value: d, dirty } = form;
  // what was stored when this form was opened: only fields that differ from it are written
  const opened = useRef(fieldsOf(p));
  if (!dirty) opened.current = fieldsOf(p);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<ProfileFields>) => { setError(null); form.setValue((cur) => ({ ...cur, ...patch })); };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const submit = async () => {
    const next = { ...d, name: d.name.trim(), academy: d.academy.trim() };
    const problem = rankDatesProblem(next, localDate());
    if (problem) { setError(problem); return; }
    const ok = await save(() => db.transaction('rw', db.profile, async () => {
      const cur = await getProfile();
      const now = fieldsOf(cur);
      const mine = (Object.keys(next) as (keyof ProfileFields)[]).filter((k) => !same(next[k], opened.current[k]));
      const clash = mine.some((k) => !same(now[k], opened.current[k]) && !same(now[k], next[k]));
      opened.current = now;
      if (clash) throw new StaleWriteError('changed');
      const patch: Partial<Profile> = {};
      for (const k of mine) Object.assign(patch, { [k]: next[k] === '' && k !== 'name' ? undefined : next[k] });
      if (patch.rank) patch.look = { ...cur.look, ...rankToLook(patch.rank) };
      await saveProfile(patch);
    }), 'Profile saved');
    if (ok) { form.setValue(next); form.done(); } else setError('Your changes are still here. If the profile was changed in another tab, saving again replaces that change.');
  };
  return (
    <div className="page has-actionbar fl-fill">
      <PageHeader title="Profile and rank" back={{ label: 'Settings', onClick: toSettings }} sub="Your rank is whatever your instructor has awarded." />
      <DraftNote note={form.note} onDiscard={form.discard} />
      <Field label="Name"><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></Field>
      <RankPicker rank={d.rank} onChange={(rank) => set({ rank })} />
      <div className="fl-pair">
        <Field label="At this belt since"><input className="input" type="date" value={d.beltSince} max={localDate()} onChange={(e) => set({ beltSince: e.target.value })} style={{ colorScheme: 'dark' }} /></Field>
        <Field label="Started training"><input className="input" type="date" value={d.startedTraining} max={localDate()} onChange={(e) => set({ startedTraining: e.target.value })} style={{ colorScheme: 'dark' }} /></Field>
      </div>
      <Field label="Academy (optional)"><input className="input" value={d.academy} onChange={(e) => set({ academy: e.target.value })} autoComplete="off" /></Field>
      {error && <ErrorNote>{error}</ErrorNote>}
      <ActionBar label="Save profile">
        {dirty ? <button className="btn ghost" onClick={() => { setError(null); form.discard(); }}>Discard</button> : <span className="fl-bar-note">No unsaved changes</span>}
        <button className="btn primary grow" disabled={!dirty} onClick={submit}>Save changes</button>
      </ActionBar>
    </div>
  );
}

function TrainingPage({ p }: { p: Profile }) {
  const save = useSave();
  return (
    <div className="page">
      <PageHeader title="Training" back={{ label: 'Settings', onClick: toSettings }} sub="Paces your week. Saves as you go." />
      <TrainingFields p={p} set={(patch) => { void save(() => saveProfile(patch)); }} />
      <p className="fl-hint">3D demonstrations are made right-sided. Choosing Left starts them mirrored; “Mirror” in the player’s options switches at any time.</p>
    </div>
  );
}

function AthletePage({ p }: { p: Profile }) {
  const save = useSave();
  const [who, setWho] = useState<'me' | 'partner'>('me');
  const me = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);
  const partner = p.opponentLook ?? LOOK_B;
  const pair = POSITION_DEMOS.find((d) => d.id === 'pos-stance') ?? POSITION_DEMOS[0];
  return (
    <div className="fl-studio">
      <div className="fl-studio-head">
        <PageHeader title="Athletes" back={{ label: 'Settings', onClick: toSettings }} />
        <span className="tiny dim">Saves as you go</span>
      </div>
      <div className="fl-studio-main">
        <div className="fl-studio-preview">
          <AthletePreview look={me} lookB={partner} pair={who === 'partner' ? pair : null} environment={p.environment} quality={p.quality}>
            <span className="hud fl-hud-hint">Drag to rotate</span>
          </AthletePreview>
        </div>
        <div className="fl-studio-side">
          <div className="fl-studio-switch">
            <Seg label="Athlete" value={who} onChange={setWho} options={[{ value: 'me', label: 'Me' }, { value: 'partner', label: 'Training partner' }]} />
          </div>
          <div className="fl-studio-opts" key={who}>
            {who === 'me' ? (
              <>
                <AthleteCustomizer look={me} onChange={(look) => save(() => saveProfile({ look }))} />
                <p className="fl-hint">Your belt and stripes follow your rank. Change them under Profile and rank.</p>
              </>
            ) : (
              <>
                <AthleteCustomizer look={partner} onChange={(opponentLook) => save(() => saveProfile({ opponentLook }))} editBelt />
                <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => save(() => saveProfile({ opponentLook: LOOK_B }))}>Reset partner to default</button>
              </>
            )}
            <p className="fl-hint">A demonstration made for the gi, or for no-gi, shows both athletes in a default kit when your choice does not match it.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const QUALITY_COPY: { value: Profile['quality']; label: string; text: string }[] = [
  { value: 'auto', label: 'Auto', text: 'Chooses a level for this device.' },
  { value: 'low', label: 'Low', text: 'Lightest. Coarser athletes, lower resolution and softer shadows. For older phones and for saving battery.' },
  { value: 'medium', label: 'Medium', text: 'Balanced. Finer athletes and sharper shadows. Smooth on most phones.' },
  { value: 'high', label: 'High', text: 'Sharpest. The finest athletes at full screen resolution. For recent phones and laptops.' },
];

function GraphicsPage({ p }: { p: Profile }) {
  const save = useSave();
  const auto = useMemo(() => detectQuality(), []);
  const look = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);
  // a choice about viewing on this device, kept with the player's other view preferences
  const [visual, setVisual] = useState<VisualMode>(() => loadViewPrefs().visual);
  const pickVisual = (v: VisualMode) => { setVisual(v); saveViewPrefs({ ...loadViewPrefs(), visual: v }); };
  return (
    <div className="fl-studio">
      <div className="fl-studio-head">
        <PageHeader title="Scene and graphics" back={{ label: 'Settings', onClick: toSettings }} />
      </div>
      <div className="fl-studio-main">
        <div className="fl-studio-preview"><AthletePreview look={look} environment={p.environment} quality={p.quality} visual={visual} /></div>
        <div className="fl-studio-side">
          <div className="fl-studio-opts">
            <div className="field"><span className="field-l">Athletes drawn as</span>
              <Seg label="Athletes drawn as" value={visual} onChange={pickVisual} options={VISUAL_MODES.map((m) => ({ value: m, label: VISUAL_LABELS[m] }))} />
              <p className="fl-hint">{VISUAL_HINTS[visual]} Used by every 3D demonstration; also in the player’s options.</p>
            </div>
            <div className="stack tight">
              <span className="field-l">Environment</span>
              <div className="fl-envs" role="radiogroup" aria-label="Environment" onKeyDown={(e) => arrowKeys(e, 'radio')}>
                {ENVIRONMENTS.map((e) => (
                  <button key={e.id} type="button" className="fl-env" role="radio" aria-checked={p.environment === e.id} tabIndex={p.environment === e.id ? 0 : -1} onClick={() => save(() => saveProfile({ environment: e.id }))}>
                    <span className="fl-env-sw" style={{ background: e.background }} aria-hidden="true"><b style={e.mark ? { background: e.mark } : { background: e.rim[0], opacity: 0.55 }} /><i style={{ background: e.floor }} /></span>
                    <span className="fl-env-t"><span className="item-t" style={{ display: 'block', fontSize: '0.9375rem' }}>{e.name}</span><span className="item-s" style={{ display: 'block' }}>{e.blurb}</span></span>
                  </button>
                ))}
              </div>
              <span className="fl-hint">The swatch shows each scene’s tone. The preview above shows the real thing.</span>
            </div>
            <div className="stack tight">
              <span className="field-l">Graphics quality</span>
              <div className="fl-radios" role="radiogroup" aria-label="Graphics quality" onKeyDown={(e) => arrowKeys(e, 'radio')}>
                {QUALITY_COPY.map((q) => (
                  <button key={q.value} type="button" className="fl-radio" role="radio" aria-checked={p.quality === q.value} tabIndex={p.quality === q.value ? 0 : -1} onClick={() => save(() => saveProfile({ quality: q.value }))}>
                    <i className="fl-mark" aria-hidden="true" />
                    <span className="grow"><span className="item-t" style={{ display: 'block', fontSize: '0.9375rem' }}>{q.label}{q.value === 'auto' ? ` · ${auto} on this device` : ''}</span><span className="item-s" style={{ display: 'block' }}>{q.text}</span></span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field"><span className="field-l">Motion</span>
              <Seg label="Reduce motion" value={p.reduceMotion ? 'y' : 'n'} onChange={(v) => save(() => saveProfile({ reduceMotion: v === 'y' }))} options={[{ value: 'n', label: 'Standard' }, { value: 'y', label: 'Reduced' }]} />
              <p className="fl-hint">Reduced turns off interface transitions and idle camera movement. Technique playback still runs when you press play.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DataPage() {
  const toast = useToast();
  const save = useSave();
  const st = useDataStatus();
  const [err, setErr] = useState<string | null>(null);
  const [wipe, setWipe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copy, setCopy] = useState<Awaited<ReturnType<typeof safetyCopy>>>(null);
  const [undo, setUndo] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const readCopy = () => { safetyCopy().then(setCopy, () => setCopy(null)); };
  useEffect(readCopy, []);
  useEffect(() => { (async () => setPersisted(navigator.storage?.persisted ? await navigator.storage.persisted() : null))().catch(() => setPersisted(null)); }, []);

  const doExport = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const file = await exportBackup();
      if (!(await downloadJson(`rollforge-backup-${localDate()}.json`, file))) { toast('Backup was not saved', { error: true }); return; }
      await save(() => kvSet('backup.last', new Date().toISOString()), IS_ARTIFACT ? 'Backup file saved' : 'Backup file saved to your downloads');
    } catch (e) {
      console.error('[backup]', e);
      setErr('The backup could not be made, so no file was saved. Your data was not changed. Try again, or reload the app first.');
    } finally { setBusy(false); }
  };

  if (!st) return <Loader />;
  const c = st.counts;
  const total = DATA_ROWS.reduce((n, [k]) => n + (c[k] ?? 0), 0);

  return (
    <div className="page">
      <PageHeader title="Your data" back={{ label: 'Settings', onClick: toSettings }} />
      <p className="small muted" style={{ marginTop: -8 }}>Everything lives in this {IS_ARTIFACT ? 'app’s' : 'browser’s'} storage on this device. A backup file is the only copy that exists anywhere else, and only if you make one.</p>

      {IS_ARTIFACT && (
        <div className="note warn" role="note"><IWarn size={18} style={{ flex: 'none', color: 'var(--warn)', marginTop: 1 }} /><div><b>Back up regularly.</b> This copy runs inside the Claude app, which can clear its storage. Export a backup file after every few sessions and keep it somewhere you control.</div></div>
      )}

      <section className="panel tick stack" aria-label="Backup">
        <div className="row between">
          <span className="label">Backup</span>
          {!st.never && <span className={`tag ${st.stale ? 'draft' : 'ok'}`}>{st.stale ? 'Due' : 'Up to date'}</span>}
        </div>
        <div>
          <div className="display d-md">{st.label}</div>
          <p className="small muted" style={{ marginTop: 6 }}>
            {st.never
              ? (total > 0 ? `${c.sessions} session${c.sessions === 1 ? '' : 's'} and ${c.progress} technique state${c.progress === 1 ? '' : 's'} exist only on this device.` : 'Nothing has been logged yet, so there is nothing to lose. Come back after your first sessions.')
              : `${st.restored ? 'Restored on this device from a backup made' : 'Last export from this device:'} ${fmtInstant(st.last!)}. ${st.since === 0 ? 'No sessions logged since.' : `${st.since} session${st.since === 1 ? '' : 's'} logged since.`}`}
          </p>
        </div>
        <button className="btn primary block" onClick={doExport} disabled={busy}><IDownload size={20} />Export a backup file</button>
        {err && <ErrorNote>{err}</ErrorNote>}
        <p className="fl-hint">The backup is a plain JSON file you can read. Store it wherever you like; ROLLFORGE never uploads it.</p>
      </section>

      <section className="stack tight" aria-label="On this device">
        <span className="label">On this device</span>
        <div className="fl-count">
          {DATA_ROWS.map(([k, l]) => <div key={k}><span>{l}</span><b className="num">{c[k] ?? 0}</b></div>)}
        </div>
        <div className="note"><IShield size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>No account, no server, no analytics.</b> ROLLFORGE makes no network requests with your training data. {persisted === true ? 'This browser has granted persistent storage, so it will not clear the data to free space.' : persisted === false ? (IS_ARTIFACT ? 'Storage here is not guaranteed to persist; keep a backup.' : 'This browser has not granted persistent storage. Installing the app to your home screen usually grants it; keep a backup either way.') : ''}</div></div>
      </section>

      <section className="stack tight" aria-label="Restore">
        <span className="label">Restore</span>
        <p className="small muted">Load a backup file made on this or another device. You see what the file holds next to what is here now, before anything changes.</p>
        <RestoreBackup onRestored={readCopy} />
        {copy && (
          <div className="note" data-testid="safety-copy" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="grow" style={{ minWidth: 200 }}><b>Safety copy from {fmtInstant(copy.at)}.</b> Your data as it was before the last {copy.reason === 'undo' ? 'undo' : 'restore'}: {copy.sessions} session{copy.sessions === 1 ? '' : 's'}.</div>
            <button className="btn sm" onClick={() => setUndo(true)}>{copy.reason === 'undo' ? 'Go back to it' : 'Undo the restore'}</button>
          </div>
        )}
      </section>

      <section className="stack tight" aria-label="Erase">
        <div className="hr-label label">Danger zone</div>
        <p className="small muted">Removes your profile and every record from this device. You confirm on the next screen.</p>
        <button className="btn danger block" onClick={() => setWipe(true)}><ITrash size={18} />Erase everything on this device</button>
      </section>

      {undo && copy && (
        <Confirm title="Go back to the safety copy?" confirm="Go back" onClose={() => setUndo(false)}
          body={`Everything here is replaced with your data as it was at ${fmtInstant(copy.at)}. What is here now becomes the new safety copy, so you can switch back.`}
          onConfirm={() => { void save(undoRestore, 'Your earlier data is back').then(readCopy); }} />
      )}

      {wipe && (
        <Sheet title="Erase everything?" onClose={() => setWipe(false)}
          footer={<><button className="btn ghost grow" onClick={() => setWipe(false)}>Cancel</button><button className="btn danger grow" onClick={async () => { if (await save(wipeAll)) { setWipe(false); nav('/home', true); } }}>Erase everything</button></>}>
          <p className="muted">Your profile, {c.sessions} session{c.sessions === 1 ? '' : 's'}, {c.progress} technique state{c.progress === 1 ? '' : 's'}, game plans, competition records and custom demos are deleted from this device. This cannot be undone.</p>
          <div className={`note ${st.never || st.since > 0 ? 'warn' : ''}`}><div>{st.never ? <><b>You have never exported a backup.</b> After erasing there is no copy anywhere.</> : st.since > 0 ? <><b>{st.since} session{st.since === 1 ? '' : 's'} logged since your last backup</b> would be lost for good.</> : <><b>{st.label}.</b> Nothing has been logged since, so that file holds everything.</>}</div></div>
          {total > 0 && <button className="btn block" onClick={doExport} disabled={busy}><IDownload size={18} />Export a backup first</button>}
        </Sheet>
      )}
    </div>
  );
}

function CoachSettings() {
  const save = useSave();
  const [voice, setVoice] = useState(false);
  useEffect(() => { kvGet('voice.enabled', false).then(setVoice, () => { /* shown as off */ }); }, []);
  const hasSpeech = !IS_ARTIFACT && typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  return (
    <div className="page">
      <PageHeader title="Coach and voice" back={{ label: 'Settings', onClick: toSettings }} sub="What runs on this device, and what does not." />
      <section className="panel stack tight">
        <div className="row between"><span className="label">Built-in coach</span><span className="tag ok">On</span></div>
        <p className="small">Suggestions made on this device from what you have logged. It follows fixed rules you can read, and it is not an AI.</p>
        <a className="linkish row" href={href('/progress/coach')} style={{ minHeight: 44 }}>See every rule it uses<IChevron size={16} /></a>
      </section>
      <section className="panel stack tight">
        <div className="row between"><span className="label">External AI coach</span><span className="tag">Not connected</span></div>
        <p className="small muted">This version has none. Nothing is sent anywhere, and there is no switch that could turn one on by accident.</p>
        <Notice summary={<b>What it would involve</b>}>A coach you could talk to would have to send a summary of your training to an AI company. ROLLFORGE leaves that out on purpose. If it is ever offered, it will be off until you turn it on, and you will see what it would send first.</Notice>
      </section>
      <section className="panel stack">
        <div className="row between"><span className="label">Voice dictation in the log</span><span className={`tag ${voice ? 'draft' : ''}`}>{voice ? 'On' : 'Off'}</span></div>
        <p className="small muted"><b style={{ color: 'var(--text)' }}>Recommended: use your keyboard’s microphone key</b> in the notes field, then press “Fill from notes”. That needs no setting here and the text parsing happens on this device.</p>
        {IS_ARTIFACT ? (
          <p className="fl-hint">The in-app Dictate button is not available inside the Claude app, so it is hidden in the log.</p>
        ) : hasSpeech ? (
          <>
            <p className="small muted">The in-app Dictate button uses your browser’s speech recognition. In Chrome and most Android browsers that sends the audio to the browser vendor’s speech service to transcribe it, which is outside this app’s control. It is off unless you turn it on.</p>
            <Seg label="In-app dictation" value={voice ? 'y' : 'n'} onChange={async (v) => { if (await save(() => kvSet('voice.enabled', v === 'y'))) setVoice(v === 'y'); }} options={[{ value: 'n', label: 'Off' }, { value: 'y', label: 'On, I understand' }]} />
          </>
        ) : <p className="fl-hint">This browser does not offer speech recognition, so the Dictate button is unavailable here.</p>}
      </section>
    </div>
  );
}

function InstallPanel() {
  const pwa = usePwa();
  const online = useOnline();
  const toast = useToast();
  if (IS_ARTIFACT) return (
    <section className="panel stack tight">
      <span className="label">Where this is running</span>
      <p className="small muted">You are using ROLLFORGE inside the Claude app, as a page only you can open. It needs a connection to load, and there is no home-screen install from here.</p>
      <p className="small muted">Your training data is kept in this app’s storage on this device. It is not sent anywhere and it does not follow you to another device. The app can clear that storage, so export a backup file from Your data now and then.</p>
      <a className="btn" href={href('/settings/data')}><IDownload size={18} />Go to Your data</a>
    </section>
  );
  return (
    <section className="panel stack tight">
      <div className="row between"><span className="label">Install and offline</span><span className={`tag ${online ? '' : 'draft'}`}>{online ? 'Online' : 'Offline'}</span></div>
      {pwa.standalone ? <p className="small">Installed. ROLLFORGE opens from your home screen and works without a connection.</p>
        : pwa.canInstall ? <><p className="small muted">Install ROLLFORGE to your home screen or desktop. It opens full screen and works with no connection.</p><button className="btn" onClick={async () => { if (await promptInstall()) toast('Installed'); }}>Install ROLLFORGE</button></>
        : <p className="small muted">To install: on Android Chrome open the browser menu and choose “Install app” or “Add to Home screen”. On Windows use the install icon in the address bar of Chrome or Edge.</p>}
      <p className="fl-hint">{import.meta.env.PROD ? (pwa.offlineReady ? 'Offline copy is ready on this device.' : 'After the first full load the app is stored for offline use.') : 'This is a test copy, so it is not stored for offline use.'}</p>
    </section>
  );
}

const IN_3D = TECHNIQUES.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id)).length;

function AboutPage() {
  const errs = useMemo(() => validateTechniques(), []);
  const compared = TECHNIQUES.filter(isResearchChecked).length;
  const reviewed = TECHNIQUES.filter((t) => t.reviewStatus === 'instructor-reviewed').length;
  return (
    <div className="page">
      <PageHeader title="About" back={{ label: 'Settings', onClick: toSettings }} />
      <p className="small muted" style={{ marginTop: -8 }}>{`ROLLFORGE ${APP_VERSION} · ${TECHNIQUES.length} technique records · ${IN_3D} of them in 3D`}</p>
      <InstallPanel />
      <section className="note warn"><div className="stack tight">
        <b>Technical accuracy has not been professionally validated.</b>
        <span>{`Every technique record and 3D animation was made by the development team. ${compared} of ${TECHNIQUES.length} written records have been compared with public sources, which are listed on each page. ${reviewed ? `${reviewed} have been reviewed by a qualified instructor.` : 'None has been reviewed by a qualified instructor yet.'} Treat it as study support; your coach’s instruction comes first.`}</span>
      </div></section>
      <section className="panel stack tight">
        <span className="label">Train safely</span>
        <p className="small muted">Jiu-jitsu is a contact sport with real injury risk. Learn techniques under qualified supervision, tap early, and release submissions the moment your partner taps. Nothing in this app is medical advice.</p>
      </section>
      <section className="panel stack tight">
        <span className="label">Rules and rank</span>
        <p className="small muted">Competition rules are quoted from the rule books cited on each ruleset page and marked verified or unverified. Federation graduation facts cite their source. ROLLFORGE never awards, predicts or implies eligibility for a belt or stripe.</p>
        <a className="linkish row" href={href('/compete/rules')} style={{ minHeight: 44 }}>Rulesets and sources<IChevron size={16} /></a>
      </section>
      <section className="panel stack tight">
        <span className="label">Open source used</span>
        <p className="small muted">React, three.js, Dexie, Zustand, Vite and the Big Shoulders Display, Barlow and Barlow Condensed typefaces (SIL Open Font License). All are free and open source.</p>
        <p className="small">Font licenses: {[['Big Shoulders Display', 'big-shoulders-display'], ['Barlow', 'barlow'], ['Barlow Condensed', 'barlow-condensed']].map(([n, f], i) => <span key={f}>{i ? ' · ' : ''}<a className="linkish" href={`${import.meta.env.BASE_URL}licenses/OFL-${f}.txt`} target="_blank" rel="noreferrer">{n}</a></span>)}</p>
      </section>
      {errs.length > 0 && <ErrorNote>Some technique records did not pass the app’s own checks: {errs.slice(0, 6).join(' · ')}</ErrorNote>}
    </div>
  );
}

interface Row { to: string; t: string; s: string; tag?: { text: string; tone: string }; extra?: React.ReactNode }

function Index({ p }: { p: Profile }) {
  const [from] = useState(() => cameFrom('/settings', '/home'));
  const st = useDataStatus();
  const [voice, setVoice] = useState(false);
  useEffect(() => { kvGet('voice.enabled', false).then(setVoice, () => { /* shown as off */ }); }, []);
  const env = ENVIRONMENTS.find((e) => e.id === p.environment)?.name ?? '';
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const dataLine = st ? `${st.counts.sessions} session${st.counts.sessions === 1 ? '' : 's'} on this device` : 'Back up, restore, erase';
  const groups: { label: string; rows: Row[] }[] = [
    { label: 'You', rows: [
      { to: '/settings/profile', t: 'Profile and rank', s: `${p.name || 'No name set'} · ${rankLabel(p.rank)}`, extra: <Belt rank={p.rank} small style={{ width: 56, flex: 'none' }} /> },
      { to: '/settings/athlete', t: 'Athletes', s: `You in ${p.look.outfit.attire === 'gi' ? 'a gi' : 'no-gi'}, ${Math.round(p.look.body.height * 100)} cm · your training partner` },
    ] },
    { label: 'Training', rows: [
      { to: '/settings/training', t: 'Training', s: `${p.weeklyTarget} a week · ${ATTIRE_LABEL[p.attire]} · ${p.dominantSide}-sided${p.competes ? ' · competing' : ''}` },
      { to: '/settings/coach', t: 'Coach and voice', s: `Rules coach on · in-app dictation ${voice && !IS_ARTIFACT ? 'on' : 'off'}` },
    ] },
    { label: 'App', rows: [
      { to: '/settings/graphics', t: 'Scene and graphics', s: `${env} · ${cap(p.quality)} quality${p.reduceMotion ? ' · reduced motion' : ''}` },
      { to: '/lab/editor', t: 'Pose and technique editor', s: 'Make or change 3D demonstrations' },
      { to: '/settings/about', t: 'About', s: `Version ${APP_VERSION} · ${IS_ARTIFACT ? 'running in the Claude app' : 'install and offline'} · where the content comes from` },
    ] },
    { label: 'Data', rows: [
      { to: '/settings/data', t: 'Your data', s: dataLine, tag: st ? { text: st.label, tone: st.stale ? 'draft' : st.never ? '' : 'ok' } : undefined },
    ] },
  ];
  return (
    <div className="page wide">
      <PageHeader title="Settings" back={from} />
      {st?.stale && (
        <a className="note warn" href={href('/settings/data')} style={{ alignItems: 'center' }}>
          <IWarn size={18} style={{ flex: 'none', color: 'var(--warn)' }} />
          <div className="grow"><b>{st.never ? 'No backup yet.' : `${st.label}.`}</b> {st.never ? `${st.counts.sessions} session${st.counts.sessions === 1 ? ' exists' : 's exist'} only on this device${IS_ARTIFACT ? ', and the Claude app can clear its storage' : ''}.` : `${st.since} session${st.since === 1 ? '' : 's'} logged since.`}</div>
          <span className="linkish" style={{ flex: 'none', color: 'var(--text)' }}>Back up</span>
        </a>
      )}
      <div className="cols-2">
      {groups.map((g) => (
        <section key={g.label} className="fl-group">
          <h2 className="label">{g.label}</h2>
          <div className="list">
            {g.rows.map((r) => (
              <a key={r.to} className="item" href={href(r.to)}>
                <div className="grow"><div className="item-t">{r.t}</div><div className="item-s">{r.s}</div></div>
                {r.extra}
                {r.tag && <span className={`tag ${r.tag.tone}`}>{r.tag.text}</span>}
                <IChevron className="chev" size={18} />
              </a>
            ))}
          </div>
        </section>
      ))}
      </div>
      <p className="fl-hint">ROLLFORGE {APP_VERSION} · no account, no server · everything you enter stays on this device.</p>
    </div>
  );
}

export function Settings({ parts }: { parts: string[] }) {
  const p = useProfile();
  if (!p) return <Loader />;
  switch (parts[1]) {
    case 'profile': return <ProfilePage p={p} />;
    case 'training': return <TrainingPage p={p} />;
    case 'athlete': return <AthletePage p={p} />;
    case 'graphics': return <GraphicsPage p={p} />;
    case 'data': return <DataPage />;
    case 'coach': return <CoachSettings />;
    case 'about': return <AboutPage />;
    default: return <Index p={p} />;
  }
}
