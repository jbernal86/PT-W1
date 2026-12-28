// 3D LAB: every authored demonstration, with environment / quality / athlete controls.
// Phone: a slim title bar (tap the name to switch demo) and a player that fills the rest of the screen; scene settings and
// the full demo list follow below the fold. Desktop: player on the left, settings and lists on the right.
import { useEffect, useMemo, useState } from 'react';
import { db, saveProfile, useLive, useProfile } from '../data/db';
import type { CustomDemo } from '../data/types';
import { ALL_DEMOS, POSITION_DEMOS, TECHNIQUE_DEMOS, demoById } from '../demos';
import type { TechniqueDemo } from '../engine/demo';
import { ENVIRONMENTS } from '../engine/environments';
import { techniqueById } from '../data/techniques';
import { href, nav } from '../app/router';
import { DemoPlayer, webglAvailable } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { sentenceCase } from '../ui/names';
import { Empty, ErrorNote, PageHeader, PageSkeleton, Section, Seg, Sheet, useSave } from '../ui/kit';
import { IChevron, IDown, IEdit, ILearn, ISwap } from '../ui/icons';

function DemoCard({ d, on, custom, onPick }: { d: TechniqueDemo; on: boolean; custom?: boolean; onPick?: () => void }) {
  return (
    <a className="item" href={href('/lab/d/' + d.id)} aria-current={on ? 'true' : undefined} onClick={onPick}>
      <div className="grow">
        <div className="item-t">{custom ? d.name : sentenceCase(d.name)}</div>
        <div className="item-s">{d.kind === 'position' ? 'Position' : `${d.steps.length} steps`} · {(d.keys[d.keys.length - 1]?.t ?? 0).toFixed(1)} s{d.solo ? ' · solo' : ''}{custom ? ' · mine' : ''}{on ? ' · playing' : ''}</div>
      </div>
      <IChevron className="chev" size={18} />
    </a>
  );
}

function DemoLists({ current, customDemos, onPick }: { current: string; customDemos: TechniqueDemo[]; onPick?: () => void }) {
  return (
    <>
      <Section tight title="Techniques" count={TECHNIQUE_DEMOS.length}>
        <div className="list">{TECHNIQUE_DEMOS.map((d) => <DemoCard key={d.id} d={d} on={d.id === current} onPick={onPick} />)}</div>
      </Section>
      <Section tight title="Positions" count={POSITION_DEMOS.length}>
        <div className="list">{POSITION_DEMOS.map((d) => <DemoCard key={d.id} d={d} on={d.id === current} onPick={onPick} />)}</div>
      </Section>
      {customDemos.length > 0 && (
        <Section tight title="My demos" count={customDemos.length} action={<a href={href('/lab/editor')}>Edit</a>}>
          <div className="list">{customDemos.map((d) => <DemoCard key={d.id} d={d} on={d.id === current} custom onPick={onPick} />)}</div>
        </Section>
      )}
    </>
  );
}

export function Lab({ demoId }: { demoId?: string }) {
  const profile = useProfile();
  const save = useSave();
  const stored = useLive(() => db.customDemos.toArray(), []);
  const custom = useMemo<CustomDemo[]>(() => stored ?? [], [stored]);
  const [swap, setSwap] = useState(false);
  const [picking, setPicking] = useState(false);
  const customDemos = useMemo(() => custom.map((c) => c.demo as TechniqueDemo).filter((d) => d && Array.isArray(d.keys) && d.keys.length > 0), [custom]);
  const asked = demoId ? demoById(demoId) ?? customDemos.find((d) => d.id === demoId) : undefined;
  const demo = asked || TECHNIQUE_DEMOS.find((d) => !d.solo) || ALL_DEMOS[0];
  useEffect(() => { setPicking(false); }, [demo.id]);

  if (profile === undefined || (demoId && !asked && stored === undefined)) return <PageSkeleton rows={3} label="Opening the lab" />;
  if (!webglAvailable()) {
    return (
      <div className="page">
        <PageHeader title="3D Lab" />
        <ErrorNote>This device or browser has 3D graphics (WebGL) turned off, so the Lab cannot run here. Written technique records in the Library still work.</ErrorNote>
        <a className="btn" href={href('/learn')}>Open the library</a>
      </div>
    );
  }

  // never play something else under a link that asked for this one
  if (demoId && !asked) {
    return (
      <div className="page">
        <PageHeader title="3D Lab" />
        <Empty title="No such 3D demo" action={<a className="btn" href={href('/lab')} data-back>See every 3D demo</a>}>
          Nothing in the Lab matches this link. It may be a demo of your own that was deleted, or one made on another device.
        </Empty>
      </div>
    );
  }

  const me = profile ? { ...profile.look, ...rankToLook(profile.rank) } : undefined;
  const fits = (l: typeof me) => (l && demo.attire !== 'both' && l.outfit.attire !== demo.attire ? undefined : l);
  const a = fits(swap ? profile?.opponentLook : me);
  const b = fits(swap ? me : profile?.opponentLook);
  const t = demo.techniqueId ? techniqueById(demo.techniqueId) : undefined;
  const attireMismatch = !!me && demo.attire !== 'both' && me.outfit.attire !== demo.attire;
  const name = demoById(demo.id) ? sentenceCase(demo.name) : demo.name; // your own demos keep the name you gave them
  const env = ENVIRONMENTS.find((e) => e.id === (profile?.environment ?? 'forge'));

  return (
    <div className="lab">
      <div className="lab-fold">
        <header className="lab-h">
          <h1 className="sr-only">{name}</h1>
          <button className="lab-pick" aria-haspopup="dialog" aria-label={`3D Lab: ${name}. Choose another demonstration`} onClick={() => setPicking(true)}>
            <span className="label">3D Lab</span>
            <span className="lab-name">{name}</span>
            <IDown size={18} />
          </button>
          {t && <a className="lab-act" href={href('/learn/t/' + t.id)} aria-label="Technique notes"><ILearn size={20} /><span>Technique notes</span></a>}
          <a className="lab-act" href={href('/lab/editor')} aria-label="Editor: change poses and steps"><IEdit size={20} /><span>Editor</span></a>
        </header>
        <DemoPlayer key={demo.id + (swap ? ':s' : '')} fit demo={demo} lookA={a} lookB={b} environment={profile?.environment} quality={profile?.quality} autoplay={demo.kind !== 'position' && !profile?.reduceMotion} mirror={profile?.dominantSide === 'left'} />
      </div>

      <aside className="lab-side">
        <p className="tiny dim" style={{ marginTop: -4 }}>
          <span className="tag draft" style={{ marginRight: 8 }}>Draft animation</span>
          Hand-authored by the development team. Not yet reviewed by a qualified instructor.
          {attireMismatch && ` Authored for ${demo.attire === 'gi' ? 'the gi' : 'no-gi'}, so the athletes wear the default ${demo.attire === 'gi' ? 'gi' : 'no-gi'} kit.`}
        </p>

        <section className="panel stack" aria-label="Scene">
          <span className="label">Scene</span>
          <label className="field"><span>Environment</span>
            <select className="select" value={profile?.environment ?? 'forge'} onChange={(e) => { const environment = e.target.value as never; void save(() => saveProfile({ environment })); }}>
              {ENVIRONMENTS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            {env?.blurb && <small className="tiny dim">{env.blurb}</small>}
          </label>
          <div className="field"><span className="field-l">Graphics</span>
            <Seg small label="Graphics quality" value={profile?.quality ?? 'auto'} onChange={(quality) => save(() => saveProfile({ quality }))} options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Med' }, { value: 'high', label: 'High' }]} />
          </div>
          <div className="row wrap">
            {!demo.solo && <button className="btn sm" aria-pressed={swap} onClick={() => setSwap(!swap)}><ISwap size={16} />{swap ? 'I am athlete two' : 'Swap which athlete is me'}</button>}
            <a className="btn sm ghost" href={href('/settings/athlete')}>Customize athletes</a>
          </div>
        </section>

        <DemoLists current={demo.id} customDemos={customDemos} />
        <button className="btn ghost" onClick={() => nav('/learn?quick=3d')}>Find these in the library</button>
      </aside>

      {picking && (
        <Sheet title="3D demonstrations" onClose={() => setPicking(false)}>
          <DemoLists current={demo.id} customDemos={customDemos} onPick={() => setPicking(false)} />
          <p className="tiny dim">Every animation here was authored by hand. Techniques without one say so on their page.</p>
        </Sheet>
      )}
    </div>
  );
}
