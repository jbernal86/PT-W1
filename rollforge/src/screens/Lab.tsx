// 3D LAB: every authored demonstration, with environment / quality / athlete controls.
import { useMemo, useState } from 'react';
import { db, saveProfile, useLive, useProfile } from '../data/db';
import type { CustomDemo } from '../data/types';
import { ALL_DEMOS, POSITION_DEMOS, TECHNIQUE_DEMOS, demoById } from '../demos';
import type { TechniqueDemo } from '../engine/demo';
import { ENVIRONMENTS } from '../engine/environments';
import { techniqueById } from '../data/techniques';
import { href, nav } from '../app/router';
import { DemoPlayer, webglAvailable } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { ErrorNote, Loader, Seg } from '../ui/kit';
import { IChevron, IEdit, ILearn } from '../ui/icons';

function DemoCard({ d, on, custom }: { d: TechniqueDemo; on: boolean; custom?: boolean }) {
  return (
    <a className="item" href={href('/lab/d/' + d.id)} aria-current={on ? 'true' : undefined} style={on ? { background: 'var(--ob-3)', boxShadow: 'inset 2px 0 0 var(--red)' } : undefined}>
      <div className="grow">
        <div className="item-t">{d.name}</div>
        <div className="item-s">{d.kind === 'position' ? 'Position' : `${d.steps.length} steps`} · {(d.keys[d.keys.length - 1]?.t ?? 0).toFixed(1)} s{d.solo ? ' · solo' : ''}{custom ? ' · mine' : ''}</div>
      </div>
      <IChevron className="chev" size={18} />
    </a>
  );
}

export function Lab({ demoId }: { demoId?: string }) {
  const profile = useProfile();
  const custom = useLive(() => db.customDemos.toArray(), [], [] as CustomDemo[]);
  const [swap, setSwap] = useState(false);
  const customDemos = useMemo(() => custom.map((c) => c.demo as TechniqueDemo).filter((d) => d && Array.isArray(d.keys) && d.keys.length > 0), [custom]);
  const demo = (demoId && (demoById(demoId) ?? customDemos.find((d) => d.id === demoId))) || TECHNIQUE_DEMOS.find((d) => !d.solo) || ALL_DEMOS[0];

  if (profile === undefined) return <Loader />;
  if (!webglAvailable()) return <div className="page"><h1 className="display d-lg">3D Lab</h1><ErrorNote>This device or browser has 3D graphics (WebGL) turned off, so the Lab cannot run here. Written technique records in the Library still work.</ErrorNote></div>;

  const me = profile ? { ...profile.look, ...rankToLook(profile.rank) } : undefined;
  const fits = (l: typeof me) => (l && demo.attire !== 'both' && l.outfit.attire !== demo.attire ? undefined : l);
  const a = fits(swap ? profile?.opponentLook : me);
  const b = fits(swap ? me : profile?.opponentLook);
  const t = demo.techniqueId ? techniqueById(demo.techniqueId) : undefined;
  const attireMismatch = !!me && demo.attire !== 'both' && me.outfit.attire !== demo.attire;

  return (
    <div className="page wide">
      <header className="row between wrap">
        <div><span className="label red">3D Lab</span><h1 className="display d-lg">{demo.name}</h1></div>
        <div className="row">
          {t && <a className="btn sm" href={href('/learn/t/' + t.id)}><ILearn size={16} />Technique notes</a>}
          <a className="btn sm ghost" href={href('/lab/editor')}><IEdit size={16} />Editor</a>
        </div>
      </header>

      <div className="split">
        <div className="stack">
          <DemoPlayer key={demo.id + (swap ? ':s' : '')} demo={demo} lookA={a} lookB={b} environment={profile?.environment} quality={profile?.quality} autoplay={demo.kind !== 'position'} mirror={profile?.dominantSide === 'left'} />
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="tag draft">Draft animation</span>
            <span className="tiny dim">Hand-authored by the development team. Not yet reviewed by a qualified instructor.</span>
          </div>
          {attireMismatch && <p className="tiny dim">This demonstration is authored for {demo.attire === 'gi' ? 'the gi' : 'no-gi'}, so the athletes are shown in the default {demo.attire === 'gi' ? 'gi' : 'no-gi'} kit.</p>}
        </div>

        <aside className="stack">
          <section className="panel stack">
            <span className="label">Scene</span>
            <label className="field"><span>Environment</span>
              <select className="select" value={profile?.environment ?? 'forge'} onChange={(e) => saveProfile({ environment: e.target.value as never })}>
                {ENVIRONMENTS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
            <p className="tiny dim">{ENVIRONMENTS.find((e) => e.id === (profile?.environment ?? 'forge'))?.blurb}</p>
            <div className="field"><span className="field-l">Graphics</span>
              <Seg small label="Graphics quality" value={profile?.quality ?? 'auto'} onChange={(quality) => saveProfile({ quality })} options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Med' }, { value: 'high', label: 'High' }]} />
            </div>
            {!demo.solo && <button className="btn sm" aria-pressed={swap} onClick={() => setSwap(!swap)}>Swap which athlete is me</button>}
            <a className="linkish" href={href('/settings/athlete')}>Customise athletes</a>
          </section>

          <section className="stack tight">
            <div className="section-h"><h2>Techniques</h2><span className="tiny dim">{TECHNIQUE_DEMOS.length}</span></div>
            <div className="list">{TECHNIQUE_DEMOS.map((d) => <DemoCard key={d.id} d={d} on={d.id === demo.id} />)}</div>
          </section>
          <section className="stack tight">
            <div className="section-h"><h2>Positions</h2><span className="tiny dim">{POSITION_DEMOS.length}</span></div>
            <div className="list">{POSITION_DEMOS.map((d) => <DemoCard key={d.id} d={d} on={d.id === demo.id} />)}</div>
          </section>
          {customDemos.length > 0 && (
            <section className="stack tight">
              <div className="section-h"><h2>My demos</h2><a href={href('/lab/editor')}>Edit</a></div>
              <div className="list">{customDemos.map((d) => <DemoCard key={d.id} d={d} on={d.id === demo.id} custom />)}</div>
            </section>
          )}
          <button className="btn sm ghost" onClick={() => nav('/learn?quick=3d')}>Find these in the library</button>
        </aside>
      </div>
    </div>
  );
}
