// SETTINGS: grouped index (You / Training / App / Data) and its sub-pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_ARTIFACT } from '../app/env';
import { db, downloadJson, exportBackup, importBackup, kvGet, kvSet, localDate, saveProfile, useLive, useProfile, validateBackup, wipeAll } from '../data/db';
import type { BackupFile, Profile } from '../data/types';
import { TECHNIQUES, validateTechniques } from '../data/techniques';
import { ALL_DEMOS, POSITION_DEMOS } from '../demos';
import { ENVIRONMENTS } from '../engine/environments';
import { LOOK_B } from '../engine/athlete';
import { detectQuality } from '../engine/stage';
import { back, href, nav } from '../app/router';
import { AthleteCustomizer, rankToLook } from '../ui/AthleteCustomizer';
import { ActionBar, Belt, ErrorNote, Field, Loader, PageHeader, Seg, Sheet, rankLabel, useToast } from '../ui/kit';
import { IBack, IChevron, IDownload, IShield, ITrash, IUpload, IWarn } from '../ui/icons';
import { AthletePreview, Notice } from '../ui/flows/parts';
import { ATTIRE_LABEL, RankPicker, TrainingFields } from './Onboarding';
import { promptInstall, useOnline, usePwa } from '../app/pwa';
import '../styles/flows.css';

const APP_VERSION = '0.1.0';
const toSettings = () => back('/settings');

/** What a backup holds, in the order people care about. Keys are Dexie table names. */
const DATA_ROWS: [string, string][] = [
  ['sessions', 'Sessions'], ['progress', 'Technique states'], ['reviews', 'Reviews'], ['curriculumMarks', 'Study plan marks'],
  ['gamePlans', 'Game plans'], ['tournaments', 'Tournaments'], ['matches', 'Matches'], ['customDemos', 'Custom demos'],
];
/** How long a backup can sit before the app says so. Shorter inside the Claude app, where storage can be cleared. */
const STALE_DAYS = IS_ARTIFACT ? 7 : 30;

interface DataStatus { counts: Record<string, number>; last: string | null; days: number | null; since: number; never: boolean; stale: boolean; label: string }

/** Live backup status: record counts, the last export from this device and what has been logged since. */
function useDataStatus(): DataStatus | undefined {
  return useLive(async () => {
    const counts: Record<string, number> = {};
    for (const [t] of DATA_ROWS) counts[t] = await db.table(t).count();
    const last = await kvGet<string | null>('backup.last', null);
    const lastT = last ? new Date(last).getTime() : NaN;
    const never = !Number.isFinite(lastT);
    const days = never ? null : Math.max(0, Math.floor((Date.now() - lastT) / 86400000));
    const since = never ? counts.sessions : (await db.sessions.toArray()).filter((s) => new Date(s.createdAt).getTime() > lastT).length;
    const label = never ? 'Never backed up' : days === 0 ? 'Backed up today' : days === 1 ? 'Backed up yesterday' : `Backed up ${days} days ago`;
    return { counts, last, days, since, never, stale: never ? counts.sessions > 0 : days! >= STALE_DAYS || since >= 5, label };
  }, []);
}

function ProfilePage({ p }: { p: Profile }) {
  const toast = useToast();
  const [d, setD] = useState(p);
  const set = (patch: Partial<Profile>) => setD((cur) => ({ ...cur, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(p);
  return (
    <div className="page has-actionbar fl-fill">
      <PageHeader title="Profile and rank" back={{ label: 'Settings', onClick: toSettings }} sub="Your rank is whatever your instructor has awarded." />
      <Field label="Name"><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></Field>
      <RankPicker rank={d.rank} onChange={(rank) => set({ rank })} />
      <div className="fl-pair">
        <Field label="At this belt since"><input className="input" type="date" value={d.beltSince ?? ''} max={localDate()} onChange={(e) => set({ beltSince: e.target.value || undefined })} style={{ colorScheme: 'dark' }} /></Field>
        <Field label="Started training"><input className="input" type="date" value={d.startedTraining ?? ''} max={localDate()} onChange={(e) => set({ startedTraining: e.target.value || undefined })} style={{ colorScheme: 'dark' }} /></Field>
      </div>
      <Field label="Academy (optional)"><input className="input" value={d.academy ?? ''} onChange={(e) => set({ academy: e.target.value })} autoComplete="off" /></Field>
      <ActionBar label="Save profile">
        {dirty ? <button className="btn ghost" onClick={() => setD(p)}>Discard</button> : <span className="fl-bar-note">No unsaved changes</span>}
        <button className="btn primary grow" disabled={!dirty} onClick={async () => { const next = await saveProfile({ ...d, name: d.name.trim(), look: { ...d.look, ...rankToLook(d.rank) } }); setD(next); toast('Profile saved'); }}>Save changes</button>
      </ActionBar>
    </div>
  );
}

function TrainingPage({ p }: { p: Profile }) {
  return (
    <div className="page">
      <PageHeader title="Training" back={{ label: 'Settings', onClick: toSettings }} sub="Paces your week. Saves as you go." />
      <TrainingFields p={p} set={(patch) => { saveProfile(patch); }} />
      <p className="fl-hint">3D demonstrations are authored right-sided. Choosing Left starts them mirrored; the mirror button in the player switches at any time.</p>
    </div>
  );
}

function AthletePage({ p }: { p: Profile }) {
  const [who, setWho] = useState<'me' | 'partner'>('me');
  const me = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);
  const partner = p.opponentLook ?? LOOK_B;
  const pair = POSITION_DEMOS.find((d) => d.id === 'pos-stance') ?? POSITION_DEMOS[0];
  return (
    <div className="fl-studio">
      <div className="fl-studio-head">
        <button type="button" className="fl-back" onClick={toSettings} aria-label="Back to Settings"><IBack size={20} /></button>
        <h1>Athletes</h1>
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
                <AthleteCustomizer look={me} onChange={(look) => saveProfile({ look })} />
                <p className="fl-hint">Your belt and stripes follow your rank. Change them under Profile and rank.</p>
              </>
            ) : (
              <>
                <AthleteCustomizer look={partner} onChange={(opponentLook) => saveProfile({ opponentLook })} editBelt />
                <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => saveProfile({ opponentLook: LOOK_B })}>Reset partner to default</button>
              </>
            )}
            <p className="fl-hint">Demonstrations authored for one attire show both athletes in that attire’s default kit when your choice does not match.</p>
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
  const auto = useMemo(() => detectQuality(), []);
  const look = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);
  return (
    <div className="fl-studio">
      <div className="fl-studio-head">
        <button type="button" className="fl-back" onClick={toSettings} aria-label="Back to Settings"><IBack size={20} /></button>
        <h1>Scene and graphics</h1>
      </div>
      <div className="fl-studio-main">
        <div className="fl-studio-preview"><AthletePreview look={look} environment={p.environment} quality={p.quality} /></div>
        <div className="fl-studio-side">
          <div className="fl-studio-opts">
            <div className="stack tight">
              <span className="field-l">Environment</span>
              <div className="fl-envs" role="radiogroup" aria-label="Environment">
                {ENVIRONMENTS.map((e) => (
                  <button key={e.id} type="button" className="fl-env" role="radio" aria-checked={p.environment === e.id} onClick={() => saveProfile({ environment: e.id })}>
                    <span className="fl-env-sw" style={{ background: e.background }} aria-hidden="true"><b style={{ background: e.rim[0], opacity: 0.55 }} /><i style={{ background: e.hemi[1] }} /></span>
                    <span className="fl-env-t"><span className="item-t" style={{ display: 'block', fontSize: 15 }}>{e.name}</span><span className="item-s" style={{ display: 'block' }}>{e.blurb}</span></span>
                  </button>
                ))}
              </div>
              <span className="fl-hint">The swatch shows each scene’s tone. The preview above shows the real thing.</span>
            </div>
            <div className="stack tight">
              <span className="field-l">Graphics quality</span>
              <div className="fl-radios" role="radiogroup" aria-label="Graphics quality">
                {QUALITY_COPY.map((q) => (
                  <button key={q.value} type="button" className="fl-radio" role="radio" aria-checked={p.quality === q.value} onClick={() => saveProfile({ quality: q.value })}>
                    <i className="fl-mark" aria-hidden="true" />
                    <span className="grow"><span className="item-t" style={{ display: 'block', fontSize: 15 }}>{q.label}{q.value === 'auto' ? ` · ${auto} on this device` : ''}</span><span className="item-s" style={{ display: 'block' }}>{q.text}</span></span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field"><span className="field-l">Motion</span>
              <Seg label="Reduce motion" value={p.reduceMotion ? 'y' : 'n'} onChange={(v) => saveProfile({ reduceMotion: v === 'y' })} options={[{ value: 'n', label: 'Standard' }, { value: 'y', label: 'Reduced' }]} />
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
  const fileRef = useRef<HTMLInputElement>(null);
  const st = useDataStatus();
  const [pending, setPending] = useState<{ file: BackupFile; counts: Record<string, number>; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [wipe, setWipe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { (async () => setPersisted(navigator.storage?.persisted ? await navigator.storage.persisted() : null))(); }, []);

  const doExport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await exportBackup();
      if (!(await downloadJson(`rollforge-backup-${localDate()}.json`, file))) { toast('Backup was not saved'); return; }
      await kvSet('backup.last', new Date().toISOString());
      toast(IS_ARTIFACT ? 'Backup file saved' : 'Backup file saved to your downloads');
    } finally { setBusy(false); }
  };
  const onFile = async (f: File | undefined) => {
    setErr(null);
    if (!f) return;
    try {
      const v = validateBackup(JSON.parse(await f.text()));
      if (!v.ok) setErr(v.error); else setPending({ file: v.file, counts: v.counts, name: f.name });
    } catch { setErr('That file is not valid JSON, so it cannot be a ROLLFORGE backup.'); }
    if (fileRef.current) fileRef.current.value = '';
  };
  const restore = async (mode: 'replace' | 'merge') => {
    if (!pending) return;
    await importBackup(pending.file, mode);
    setPending(null); toast(mode === 'replace' ? 'Backup restored' : 'Backup merged');
  };

  if (!st) return <Loader />;
  const c = st.counts;
  const total = DATA_ROWS.reduce((n, [k]) => n + (c[k] ?? 0), 0);
  const fileProfile = pending ? (pending.file.data as unknown as { profile?: Profile[] }).profile?.[0] : undefined;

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
              : `Last export from this device: ${new Date(st.last!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. ${st.since === 0 ? 'No sessions logged since.' : `${st.since} session${st.since === 1 ? '' : 's'} logged since.`}`}
          </p>
        </div>
        <button className="btn primary block" onClick={doExport} disabled={busy}><IDownload size={20} />Export a backup file</button>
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
        <button className="btn block" onClick={() => fileRef.current?.click()}><IUpload size={20} />Restore from a backup file</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose a backup file" />
        {err && <ErrorNote>{err} Nothing on this device was changed.</ErrorNote>}
      </section>

      <section className="stack tight" aria-label="Erase">
        <div className="hr-label label">Danger zone</div>
        <p className="small muted">Removes your profile and every record from this device. You confirm on the next screen.</p>
        <button className="btn danger block" onClick={() => setWipe(true)}><ITrash size={18} />Erase everything on this device</button>
      </section>

      {pending && (
        <Sheet title="Restore this backup?" onClose={() => setPending(null)}
          footer={<><button className="btn ghost" onClick={() => setPending(null)}>Cancel</button><button className="btn danger grow" onClick={() => restore('replace')}>Replace my data</button></>}>
          <p className="small muted">
            <b style={{ color: 'var(--text)' }}>{pending.name}</b><br />
            Exported {new Date(pending.file.exportedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            {fileProfile ? <> · {fileProfile.name || 'No name'}, {rankLabel(fileProfile.rank)}</> : ' · no profile in the file'}
          </p>
          <table className="fl-table">
            <thead><tr><th>Records</th><th>In the file</th><th>Here now</th></tr></thead>
            <tbody>
              {DATA_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td className="hot">{pending.counts[k] ?? 0}</td><td>{c[k] ?? 0}</td></tr>)}
            </tbody>
          </table>
          <div className="note red"><IWarn size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>Replace</b> removes everything in the “Here now” column, including your profile and rank, and loads the file in its place. It cannot be undone.</div></div>
          <div className="stack tight">
            <button className="btn block" onClick={() => restore('merge')}>Merge instead</button>
            <span className="fl-hint">Merge keeps what is here and adds or updates records from the file.</span>
          </div>
        </Sheet>
      )}

      {wipe && (
        <Sheet title="Erase everything?" onClose={() => setWipe(false)}
          footer={<><button className="btn ghost grow" onClick={() => setWipe(false)}>Cancel</button><button className="btn danger grow" onClick={async () => { await wipeAll(); setWipe(false); nav('/home', true); }}>Erase everything</button></>}>
          <p className="muted">Your profile, {c.sessions} session{c.sessions === 1 ? '' : 's'}, {c.progress} technique state{c.progress === 1 ? '' : 's'}, game plans, competition records and custom demos are deleted from this device. This cannot be undone.</p>
          <div className={`note ${st.never || st.since > 0 ? 'warn' : ''}`}><div>{st.never ? <><b>You have never exported a backup.</b> After erasing there is no copy anywhere.</> : st.since > 0 ? <><b>{st.since} session{st.since === 1 ? '' : 's'} logged since your last backup</b> would be lost for good.</> : <><b>{st.label}.</b> Nothing has been logged since, so that file holds everything.</>}</div></div>
          {total > 0 && <button className="btn block" onClick={doExport} disabled={busy}><IDownload size={18} />Export a backup first</button>}
        </Sheet>
      )}
    </div>
  );
}

function CoachSettings() {
  const [voice, setVoice] = useState(false);
  useEffect(() => { kvGet('voice.enabled', false).then(setVoice); }, []);
  const hasSpeech = !IS_ARTIFACT && typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  return (
    <div className="page">
      <PageHeader title="Coach and voice" back={{ label: 'Settings', onClick: toSettings }} sub="What runs on this device, and what does not." />
      <section className="panel stack tight">
        <div className="row between"><span className="label">Built-in coach</span><span className="tag ok">On</span></div>
        <p className="small">A transparent rules engine that runs on this device and reads only what you have logged.</p>
        <a className="linkish row" href={href('/progress/coach')} style={{ minHeight: 44 }}>See every rule it uses<IChevron size={16} /></a>
      </section>
      <section className="panel stack tight">
        <div className="row between"><span className="label">External AI coach</span><span className="tag">Not connected</span></div>
        <p className="small muted">Not wired up in this build. Nothing is sent anywhere, and there is no switch that could turn it on by accident.</p>
        <Notice summary={<b>What it would involve</b>}>An optional conversational coach would need to send a summary of your training to an AI provider using your own API key. That is deliberately left out of this build. The summary it would send is already defined in code so you can review it before the feature is ever enabled.</Notice>
      </section>
      <section className="panel stack">
        <div className="row between"><span className="label">Voice dictation in the log</span><span className={`tag ${voice ? 'draft' : ''}`}>{voice ? 'On' : 'Off'}</span></div>
        <p className="small muted"><b style={{ color: 'var(--text)' }}>Recommended: use your keyboard’s microphone key</b> in the notes field, then press “Fill from notes”. That needs no setting here and the text parsing happens on this device.</p>
        {IS_ARTIFACT ? (
          <p className="fl-hint">The in-app Dictate button is not available inside the Claude app, so it is hidden in the log.</p>
        ) : hasSpeech ? (
          <>
            <p className="small muted">The in-app Dictate button uses your browser’s speech recognition. In Chrome and most Android browsers that sends the audio to the browser vendor’s speech service to transcribe it, which is outside this app’s control. It is off unless you turn it on.</p>
            <Seg label="In-app dictation" value={voice ? 'y' : 'n'} onChange={async (v) => { await kvSet('voice.enabled', v === 'y'); setVoice(v === 'y'); }} options={[{ value: 'n', label: 'Off' }, { value: 'y', label: 'On, I understand' }]} />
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
        : <p className="small muted">To install: on Android Chrome open the browser menu and choose “Install app” or “Add to Home screen”. On Windows use the install icon in the address bar of Chrome or Edge. Installing needs the app to be served over HTTPS or from localhost.</p>}
      <p className="fl-hint">{import.meta.env.PROD ? (pwa.offlineReady ? 'Offline copy is ready on this device.' : 'After the first full load the app is stored for offline use.') : 'Development server: offline storage is only active in a production build.'}</p>
    </section>
  );
}

function AboutPage() {
  const errs = useMemo(() => validateTechniques(), []);
  return (
    <div className="page">
      <PageHeader title="About" back={{ label: 'Settings', onClick: toSettings }} />
      <p className="small muted" style={{ marginTop: -8 }}>{`ROLLFORGE ${APP_VERSION} · ${TECHNIQUES.length} technique records · ${ALL_DEMOS.length} 3D demonstrations · ${errs.length === 0 ? 'data checks pass' : `${errs.length} data check problem${errs.length === 1 ? '' : 's'}`}`}</p>
      <InstallPanel />
      <section className="note warn"><div className="stack tight">
        <b>Technical accuracy has not been professionally validated.</b>
        <span>Every technique record and every 3D animation in this build is a draft written by the development team from widely taught fundamentals. None has been reviewed by a qualified instructor yet, and each one is labelled Draft until that happens. Treat it as study support; your coach’s instruction comes first.</span>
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
        <p className="small muted">React, three.js, Dexie, Zustand, Vite and the Big Shoulders Display, Barlow and Barlow Condensed typefaces (SIL Open Font License). All are permissively licensed; details are in docs/licenses.md.</p>
        <p className="small">Font licences: {[['Big Shoulders Display', 'big-shoulders-display'], ['Barlow', 'barlow'], ['Barlow Condensed', 'barlow-condensed']].map(([n, f], i) => <span key={f}>{i ? ' · ' : ''}<a className="linkish" href={`${import.meta.env.BASE_URL}licenses/OFL-${f}.txt`} target="_blank" rel="noreferrer">{n}</a></span>)}</p>
      </section>
      {errs.length > 0 && <ErrorNote>{errs.slice(0, 6).join(' · ')}</ErrorNote>}
    </div>
  );
}

interface Row { to: string; t: string; s: string; tag?: { text: string; tone: string }; extra?: React.ReactNode }

function Index({ p }: { p: Profile }) {
  const st = useDataStatus();
  const [voice, setVoice] = useState(false);
  useEffect(() => { kvGet('voice.enabled', false).then(setVoice); }, []);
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
      { to: '/lab/editor', t: 'Pose and technique editor', s: 'Author or adjust 3D demonstrations' },
      { to: '/settings/about', t: 'About', s: `Version ${APP_VERSION} · ${IS_ARTIFACT ? 'running in the Claude app' : 'install and offline'} · all content is draft` },
    ] },
    { label: 'Data', rows: [
      { to: '/settings/data', t: 'Your data', s: dataLine, tag: st ? { text: st.label, tone: st.stale ? 'draft' : st.never ? '' : 'ok' } : undefined },
    ] },
  ];
  return (
    <div className="page">
      <PageHeader title="Settings" />
      {st?.stale && (
        <a className="note warn" href={href('/settings/data')} style={{ alignItems: 'center' }}>
          <IWarn size={18} style={{ flex: 'none', color: 'var(--warn)' }} />
          <div className="grow"><b>{st.never ? 'No backup yet.' : `${st.label}.`}</b> {st.never ? `${st.counts.sessions} session${st.counts.sessions === 1 ? ' exists' : 's exist'} only on this device${IS_ARTIFACT ? ', and the Claude app can clear its storage' : ''}.` : `${st.since} session${st.since === 1 ? '' : 's'} logged since.`}</div>
          <span className="linkish" style={{ flex: 'none', color: 'var(--text)' }}>Back up</span>
        </a>
      )}
      {groups.map((g) => (
        <section key={g.label} className="fl-group">
          <span className="label">{g.label}</span>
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
