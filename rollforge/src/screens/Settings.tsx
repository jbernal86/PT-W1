import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_ARTIFACT } from '../app/env';
import { db, downloadJson, exportBackup, importBackup, kvGet, kvSet, localDate, saveProfile, useProfile, validateBackup, wipeAll, TABLES } from '../data/db';
import type { Attire, BackupFile, Profile } from '../data/types';
import { TECHNIQUES, validateTechniques } from '../data/techniques';
import { ALL_DEMOS, AVATAR_IDLE, POSITION_DEMOS } from '../demos';
import { ENVIRONMENTS } from '../engine/environments';
import { LOOK_B } from '../engine/athlete';
import { back, href, nav } from '../app/router';
import { StageView } from '../ui/StageView';
import { AthleteCustomizer, rankToLook } from '../ui/AthleteCustomizer';
import { Belt, Chip, Confirm, ErrorNote, Field, Loader, Seg, Stepper, rankLabel, useToast } from '../ui/kit';
import { IBack, IChevron, IDownload, IShield, ITrash, IUpload } from '../ui/icons';
import { GOALS, RankPicker } from './Onboarding';
import { promptInstall, useOnline, usePwa } from '../app/pwa';

const APP_VERSION = '0.1.0';

function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <button className="linkish row" onClick={() => back('/settings')}><IBack size={16} />Settings</button>
      <header className="stack tight"><h1 className="display d-lg">{title}</h1>{sub && <p className="muted">{sub}</p>}</header>
    </>
  );
}

function ProfilePage({ p }: { p: Profile }) {
  const toast = useToast();
  const [d, setD] = useState(p);
  const set = (patch: Partial<Profile>) => setD({ ...d, ...patch });
  const dirty = JSON.stringify(d) !== JSON.stringify(p);
  return (
    <div className="page">
      <Head title="Profile and rank" sub="Your rank is whatever your instructor has awarded. Change it here when that changes." />
      <Field label="Name"><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></Field>
      <div className="panel stack tight"><span className="cond" style={{ textTransform: 'uppercase' }}>{rankLabel(d.rank)}</span><Belt rank={d.rank} /></div>
      <RankPicker rank={d.rank} onChange={(rank) => set({ rank })} />
      <div className="grid-2">
        <Field label="At this belt since"><input className="input" type="date" value={d.beltSince ?? ''} max={localDate()} onChange={(e) => set({ beltSince: e.target.value || undefined })} style={{ colorScheme: 'dark' }} /></Field>
        <Field label="Started training"><input className="input" type="date" value={d.startedTraining ?? ''} max={localDate()} onChange={(e) => set({ startedTraining: e.target.value || undefined })} style={{ colorScheme: 'dark' }} /></Field>
      </div>
      <Field label="Academy (optional)"><input className="input" value={d.academy ?? ''} onChange={(e) => set({ academy: e.target.value })} autoComplete="off" /></Field>
      <div className="hr-label label">Training</div>
      <div className="field"><span className="field-l">Weekly session target</span><Stepper label="Weekly session target" value={d.weeklyTarget} onChange={(weeklyTarget) => set({ weeklyTarget })} min={1} max={14} /></div>
      <div className="field"><span className="field-l">I train</span><Seg<Attire> label="Attire preference" value={d.attire} onChange={(attire) => set({ attire })} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }, { value: 'both', label: 'Both' }]} /></div>
      <div className="field"><span className="field-l">Dominant side</span><Seg label="Dominant side" value={d.dominantSide} onChange={(dominantSide) => set({ dominantSide })} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} /></div>
      <p className="tiny dim">3D demonstrations are authored right-sided. Choosing Left starts them mirrored; the mirror button in the player switches at any time.</p>
      <div className="field"><span className="field-l">Competing</span><Seg label="Competes" value={d.competes ? 'y' : 'n'} onChange={(v) => set({ competes: v === 'y' })} options={[{ value: 'n', label: 'Not now' }, { value: 'y', label: 'Yes, or planning to' }]} /></div>
      <div className="stack tight"><span className="field-l">Goals</span><div className="chips">{GOALS.map((g) => <Chip key={g} on={d.goals.includes(g)} onClick={() => set({ goals: d.goals.includes(g) ? d.goals.filter((x) => x !== g) : [...d.goals, g] })}>{g}</Chip>)}</div></div>
      <button className="btn primary block" disabled={!dirty} onClick={async () => { await saveProfile({ ...d, look: { ...d.look, ...rankToLook(d.rank) } }); toast('Profile saved'); }}>Save changes</button>
    </div>
  );
}

function AthletePage({ p }: { p: Profile }) {
  const [who, setWho] = useState<'me' | 'partner'>('me');
  const me = useMemo(() => ({ ...p.look, ...rankToLook(p.rank) }), [p.look, p.rank]);
  const partner = p.opponentLook ?? LOOK_B;
  const pair = POSITION_DEMOS.find((d) => d.id === 'pos-stance') ?? POSITION_DEMOS[0];
  const stageWrap = useRef<HTMLDivElement>(null);
  return (
    <div className="page wide">
      <Head title="Athletes" sub="How you and your training partner look in every 3D demonstration." />
      <div className="split">
        <div ref={stageWrap} style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--ob-0)' }}>
          {who === 'me'
            ? <StageView key="me" demo={AVATAR_IDLE} solo orbit lookA={me} environment={p.environment} quality={p.quality} labels={false} style={{ height: 'min(40dvh, 420px)', border: '1px solid var(--line)' }} />
            : <StageView key="pair" demo={pair} lookA={me} lookB={partner} environment={p.environment} quality={p.quality} labels={false} orbit style={{ height: 'min(40dvh, 420px)', border: '1px solid var(--line)' }} />}
        </div>
        <div className="stack">
          <Seg label="Athlete" value={who} onChange={setWho} options={[{ value: 'me', label: 'Me' }, { value: 'partner', label: 'Training partner' }]} />
          {who === 'me' ? (
            <>
              <AthleteCustomizer look={me} onChange={(look) => saveProfile({ look })} />
              <p className="tiny dim">Your belt and stripes follow your rank. Change them under Profile and rank.</p>
            </>
          ) : (
            <>
              <AthleteCustomizer look={partner} onChange={(opponentLook) => saveProfile({ opponentLook })} editBelt />
              <button className="btn sm ghost" onClick={() => saveProfile({ opponentLook: LOOK_B })}>Reset partner to default</button>
            </>
          )}
          <p className="tiny dim">Demonstrations authored for one attire show both athletes in that attire’s default kit when your choice does not match.</p>
        </div>
      </div>
    </div>
  );
}

function GraphicsPage({ p }: { p: Profile }) {
  return (
    <div className="page">
      <Head title="Scene and graphics" />
      <StageView demo={AVATAR_IDLE} solo orbit lookA={{ ...p.look, ...rankToLook(p.rank) }} environment={p.environment} quality={p.quality} labels={false} style={{ height: 'min(36dvh, 340px)', border: '1px solid var(--line)' }} />
      <div className="stack tight" role="radiogroup" aria-label="Environment">
        <span className="field-l">Environment</span>
        {ENVIRONMENTS.map((e) => (
          <button key={e.id} role="radio" aria-checked={p.environment === e.id} onClick={() => saveProfile({ environment: e.id })}
            style={{ textAlign: 'left', padding: '10px 12px', minHeight: 52, border: `1px solid ${p.environment === e.id ? 'var(--text)' : 'var(--line)'}`, background: p.environment === e.id ? 'var(--ob-3)' : 'transparent', borderRadius: 2 }}>
            <div className="item-t">{e.name}</div><div className="item-s">{e.blurb}</div>
          </button>
        ))}
      </div>
      <div className="field"><span className="field-l">Graphics quality</span>
        <Seg label="Graphics quality" value={p.quality} onChange={(quality) => saveProfile({ quality })} options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
        <span className="tiny dim">Auto picks a level from your device. Low is the choice for older phones and for saving battery.</span>
      </div>
      <div className="field"><span className="field-l">Motion</span>
        <Seg label="Reduce motion" value={p.reduceMotion ? 'y' : 'n'} onChange={(v) => saveProfile({ reduceMotion: v === 'y' })} options={[{ value: 'n', label: 'Standard' }, { value: 'y', label: 'Reduced' }]} />
        <span className="tiny dim">Reduced turns off interface transitions and idle camera movement. Technique playback still runs when you press play.</span>
      </div>
    </div>
  );
}

function DataPage() {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: BackupFile; counts: Record<string, number> } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [wipe, setWipe] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  const refresh = async () => {
    const c: Record<string, number> = {};
    for (const t of TABLES) c[t] = await db.table(t).count();
    setCounts(c);
    setPersisted(navigator.storage?.persisted ? await navigator.storage.persisted() : null);
    setLastBackup(await kvGet<string | null>('backup.last', null));
  };
  useEffect(() => { refresh(); }, []);

  const doExport = async () => {
    const file = await exportBackup();
    if (!(await downloadJson(`rollforge-backup-${localDate()}.json`, file))) { toast('Backup was not saved'); return; }
    await kvSet('backup.last', new Date().toISOString());
    toast(IS_ARTIFACT ? 'Backup file saved' : 'Backup file saved to your downloads'); refresh();
  };
  const onFile = async (f: File | undefined) => {
    setErr(null);
    if (!f) return;
    try {
      const v = validateBackup(JSON.parse(await f.text()));
      if (!v.ok) setErr(v.error); else setPending({ file: v.file, counts: v.counts });
    } catch { setErr('That file is not valid JSON, so it cannot be a ROLLFORGE backup.'); }
    if (fileRef.current) fileRef.current.value = '';
  };
  const restore = async (mode: 'replace' | 'merge') => {
    if (!pending) return;
    await importBackup(pending.file, mode);
    setPending(null); toast(mode === 'replace' ? 'Backup restored' : 'Backup merged'); refresh();
  };

  return (
    <div className="page">
      <Head title="Your data" sub="Everything lives in this browser’s storage on this device. A backup file is the only copy that exists anywhere else, and only if you make one." />
      <div className="note"><IShield size={18} /><div><b>No account, no server, no analytics.</b> ROLLFORGE makes no network requests with your training data. {persisted === true ? 'This browser has granted persistent storage, so it will not clear the data to free space.' : persisted === false ? 'This browser has not granted persistent storage. Installing the app to your home screen usually grants it; keep a backup either way.' : ''}</div></div>

      <section className="panel stack">
        <span className="label">On this device</span>
        <div className="row wrap" style={{ gap: '6px 14px' }}>
          {[['sessions', 'Sessions'], ['progress', 'Technique states'], ['reviews', 'Reviews'], ['gamePlans', 'Game plans'], ['tournaments', 'Tournaments'], ['matches', 'Matches'], ['customDemos', 'Custom demos']].map(([k, l]) => <span key={k} className="small">{l} <b>{counts[k] ?? 0}</b></span>)}
        </div>
        <p className="tiny dim">{lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString()}` : 'No backup made yet from this device.'}</p>
      </section>

      <button className="btn primary block" onClick={doExport}><IDownload size={20} />Export a backup file</button>
      <button className="btn block" onClick={() => fileRef.current?.click()}><IUpload size={20} />Restore from a backup file</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose a backup file" />
      {err && <ErrorNote>{err}</ErrorNote>}
      <p className="tiny dim">The backup is a plain JSON file you can read. Store it wherever you like; ROLLFORGE never uploads it.</p>

      <div className="hr-label label">Danger zone</div>
      <button className="btn danger block" onClick={() => setWipe(true)}><ITrash size={18} />Erase everything on this device</button>

      {pending && (
        <Confirm title="Restore this backup?" confirm="Replace my data" danger onClose={() => setPending(null)} onConfirm={() => restore('replace')}
          body={<div className="stack tight">
            <p>Exported {new Date(pending.file.exportedAt).toLocaleString()}. It contains {Object.entries(pending.counts).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(', ') || 'no records'}.</p>
            <p className="small muted">Replace swaps everything on this device for the backup. Merge keeps what is here and adds or updates records from the file.</p>
            <button className="btn block" onClick={() => restore('merge')}>Merge instead</button>
          </div>} />
      )}
      {wipe && <Confirm title="Erase everything?" body="Your profile, journal, technique progress, game plans, competition records and custom demos are deleted from this device. This cannot be undone. Export a backup first if you might want them back." confirm="Erase everything" danger onClose={() => setWipe(false)} onConfirm={async () => { await wipeAll(); setWipe(false); nav('/home', true); }} />}
    </div>
  );
}

function CoachSettings() {
  const [voice, setVoice] = useState(false);
  useEffect(() => { kvGet('voice.enabled', false).then(setVoice); }, []);
  const hasSpeech = !IS_ARTIFACT && typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  return (
    <div className="page">
      <Head title="Coach and voice" />
      <section className="panel stack tight">
        <span className="label">Built-in coach</span>
        <p className="small">On. A transparent rules engine that runs on this device and reads only what you have logged.</p>
        <a className="linkish" href={href('/progress/coach')}>See every rule it uses</a>
      </section>
      <section className="panel stack tight">
        <div className="row between"><span className="label">External AI coach</span><span className="tag">Not connected</span></div>
        <p className="small muted">An optional conversational coach would need to send a summary of your training to an AI provider using your own API key. That is deliberately not wired up in this build: nothing is sent anywhere, and there is no switch that could turn it on by accident. The summary it would send is already defined in code so you can review it before the feature is ever enabled.</p>
      </section>
      <section className="panel stack">
        <div className="row between"><span className="label">Voice dictation in the log</span><span className={`tag ${voice ? 'draft' : ''}`}>{voice ? 'On' : 'Off'}</span></div>
        <p className="small muted"><b style={{ color: 'var(--text)' }}>Recommended: use your keyboard’s microphone key</b> in the notes field, then press “Fill from notes”. That needs no setting here and the text parsing happens on this device.</p>
        <p className="small muted">The in-app Dictate button uses your browser’s speech recognition. In Chrome and most Android browsers that sends the audio to the browser vendor’s speech service to transcribe it, which is outside this app’s control. It is off unless you turn it on.</p>
        {hasSpeech ? (
          <Seg label="In-app dictation" value={voice ? 'y' : 'n'} onChange={async (v) => { await kvSet('voice.enabled', v === 'y'); setVoice(v === 'y'); }} options={[{ value: 'n', label: 'Off' }, { value: 'y', label: 'On, I understand' }]} />
        ) : <p className="tiny dim">This browser does not offer speech recognition, so the Dictate button is unavailable here.</p>}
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
    </section>
  );
  return (
    <section className="panel stack tight">
      <div className="row between"><span className="label">Install and offline</span><span className={`tag ${online ? '' : 'draft'}`}>{online ? 'Online' : 'Offline'}</span></div>
      {pwa.standalone ? <p className="small">Installed. ROLLFORGE opens from your home screen and works without a connection.</p>
        : pwa.canInstall ? <><p className="small muted">Install ROLLFORGE to your home screen or desktop. It opens full screen and works with no connection.</p><button className="btn" onClick={async () => { if (await promptInstall()) toast('Installed'); }}>Install ROLLFORGE</button></>
        : <p className="small muted">To install: on Android Chrome open the browser menu and choose “Install app” or “Add to Home screen”. On Windows use the install icon in the address bar of Chrome or Edge. Installing needs the app to be served over HTTPS or from localhost.</p>}
      <p className="tiny dim">{import.meta.env.PROD ? (pwa.offlineReady ? 'Offline copy is ready on this device.' : 'After the first full load the app is stored for offline use.') : 'Development server: offline storage is only active in a production build.'}</p>
    </section>
  );
}

function AboutPage() {
  const errs = useMemo(() => validateTechniques(), []);
  return (
    <div className="page">
      <Head title="About and content status" />
      <section className="panel stack tight">
        <span className="label">ROLLFORGE {APP_VERSION}</span>
        <p className="small">{TECHNIQUES.length} technique records · {ALL_DEMOS.length} 3D demonstrations · {errs.length === 0 ? 'data checks pass' : `${errs.length} data check problem${errs.length === 1 ? '' : 's'}`}</p>
      </section>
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
        <a className="linkish" href={href('/compete/rules')}>Rulesets and sources</a>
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

export function Settings({ parts }: { parts: string[] }) {
  const p = useProfile();
  if (!p) return <Loader />;
  switch (parts[1]) {
    case 'profile': return <ProfilePage p={p} />;
    case 'athlete': return <AthletePage p={p} />;
    case 'graphics': return <GraphicsPage p={p} />;
    case 'data': return <DataPage />;
    case 'coach': return <CoachSettings />;
    case 'about': return <AboutPage />;
  }
  const rows = [
    { to: 'profile', t: 'Profile and rank', s: `${p.name || 'Athlete'} · ${rankLabel(p.rank)}` },
    { to: 'athlete', t: 'Athletes', s: 'Your look and your training partner’s' },
    { to: 'graphics', t: 'Scene and graphics', s: `${ENVIRONMENTS.find((e) => e.id === p.environment)?.name ?? ''} · ${p.quality} quality` },
    { to: 'data', t: 'Your data', s: 'Backup, restore, erase' },
    { to: 'coach', t: 'Coach and voice', s: 'What runs on this device, and what does not' },
    { to: 'about', t: 'About and content status', s: 'Draft content, safety, sources' },
  ];
  return (
    <div className="page">
      <button className="linkish row" onClick={() => back('/home')}><IBack size={16} />Home</button>
      <h1 className="display d-lg">Settings</h1>
      <div className="list">
        {rows.map((r) => <a key={r.to} className="item" href={href('/settings/' + r.to)}><div className="grow"><div className="item-t">{r.t}</div><div className="item-s">{r.s}</div></div><IChevron className="chev" size={18} /></a>)}
      </div>
      <div className="list">
        <a className="item" href={href('/lab/editor')}><div className="grow"><div className="item-t">Pose and technique editor</div><div className="item-s">Author or adjust 3D demonstrations</div></div><IChevron className="chev" size={18} /></a>
      </div>
      <p className="tiny dim">ROLLFORGE {APP_VERSION} · everything stays on this device</p>
    </div>
  );
}
