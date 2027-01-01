// 3D LAB: every authored demonstration, with environment / quality / athlete controls.
// Phone: the list of demos first. A chosen one is immersive: a compact header (Back, the name, which switches demo, and
// the player's options) and the player on the rest of the screen; scene settings are in the options. Desktop: player on
// the left, settings and lists on the right.
import { useEffect, useMemo, useState } from 'react';
import { db, useLive, useProfile } from '../data/db';
import type { CustomDemo } from '../data/types';
import { ALL_DEMOS, POSITION_DEMOS, TECHNIQUE_DEMOS, demoById } from '../demos';
import type { TechniqueDemo } from '../engine/demo';
import { techniqueById } from '../data/techniques';
import { cameFrom, href, nav, useRoute } from '../app/router';
import { useImmersive } from '../app/store';
import { FavoriteButton } from '../ui/FavoriteButton';
import { SceneControls } from '../ui/SceneControls';
import { DemoPlayer, webglAvailable } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { sentenceCase } from '../ui/names';
import { Empty, ErrorNote, PageHeader, PageSkeleton, Section, Sheet, useMedia } from '../ui/kit';
import { IChevron, IDown, ILearn, ISwap } from '../ui/icons';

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
        <Section tight title="My demos" count={customDemos.length}>
          <div className="list">{customDemos.map((d) => <DemoCard key={d.id} d={d} on={d.id === current} custom onPick={onPick} />)}</div>
        </Section>
      )}
    </>
  );
}

export function Lab({ demoId }: { demoId?: string }) {
  const profile = useProfile();
  const stored = useLive(() => db.customDemos.toArray(), []);
  const custom = useMemo<CustomDemo[]>(() => stored ?? [], [stored]);
  const [swap, setSwap] = useState(false);
  const [picking, setPicking] = useState(false);
  const customDemos = useMemo(() => custom.map((c) => c.demo as TechniqueDemo).filter((d) => d && Array.isArray(d.keys) && d.keys.length > 0), [custom]);
  const asked = demoId ? demoById(demoId) ?? customDemos.find((d) => d.id === demoId) : undefined;
  // `?demo=` names one as well, by its id or its technique's
  const wanted = useRoute().query.get('demo');
  const named = wanted ? demoById(wanted) ?? TECHNIQUE_DEMOS.find((d) => d.techniqueId === wanted) : undefined;
  const demo = asked || named || TECHNIQUE_DEMOS.find((d) => !d.solo) || ALL_DEMOS[0];
  useEffect(() => { setPicking(false); }, [demo.id]);
  // a phone, either way up, studies with the whole screen; a laptop keeps the lists beside the player
  const phone = !useMedia('(min-width: 960px) and (min-height: 521px)');
  const ready = !(profile === undefined || (demoId && !asked && stored === undefined));
  // on a phone the Lab opens on its list: nothing plays until a demonstration is chosen
  const list = phone && !demoId && !wanted;
  const study = phone && !list && ready && webglAvailable() && !(demoId && !asked);
  useImmersive(study);
  // back from a demonstration: to the screen that asked for it, else to the list (never to another demonstration)
  const from = useMemo(() => cameFrom('/lab/d', '/lab'), [demoId]);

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
    // a link kept from before a move's demonstration was taken out still leads to the move
    const move = demoId.startsWith('tech-') ? techniqueById(demoId.slice(5)) : undefined;
    if (move) {
      return (
        <div className="page">
          <PageHeader title="3D Lab" />
          <Empty title="No 3D demo for this move" action={<a className="btn" href={href(`/learn/t/${move.id}`)}>Read the steps</a>}>
            {sentenceCase(move.name)} has written steps.
          </Empty>
        </div>
      );
    }
    return (
      <div className="page">
        <PageHeader title="3D Lab" />
        <Empty title="No such 3D demo" action={<a className="btn" href={href('/lab')} data-back>See every 3D demo</a>}>
          Nothing in the Lab matches this link. It may be a demo of your own that was deleted, or one made on another device.
        </Empty>
      </div>
    );
  }

  if (list) {
    return (
      <div className="page">
        <PageHeader title="3D Lab" sub="Choose a demonstration" />
        <DemoLists current="" customDemos={customDemos} />
        <button type="button" className="btn ghost" onClick={() => nav('/learn?quick=3d')}>Find these in the library</button>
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

  const links = (close?: () => void) => (
    <div className="row wrap">
      {!demo.solo && <button type="button" className="btn sm" aria-pressed={swap} onClick={() => { setSwap(!swap); close?.(); }}><ISwap size={16} />{swap ? 'I am athlete two' : 'Swap which athlete is me'}</button>}
      <a className="btn sm ghost" href={href('/settings/athlete')} onClick={close}>Customize athletes</a>
    </div>
  );
  const kitNote = attireMismatch ? <p className="tiny dim">Made for {demo.attire === 'gi' ? 'the gi' : 'no-gi'}, so the athletes wear the default {demo.attire === 'gi' ? 'gi' : 'no-gi'} kit.</p> : null;
  const labHeader = (
    <header className="lab-h">
      <h1 className="sr-only">{name}</h1>
      <button className="lab-pick" aria-haspopup="dialog" aria-label={`3D Lab: ${name}. Choose another demonstration`} onClick={() => setPicking(true)}>
        <span className="label">3D Lab</span>
        <span className="lab-name">{name}</span>
        <IDown size={18} />
      </button>
      {t && <a className="lab-act" href={href('/learn/t/' + t.id)} aria-label="Technique notes"><ILearn size={20} /><span>Technique notes</span></a>}
    </header>
  );
  const player = (
    <DemoPlayer key={demo.id + (swap ? ':s' : '')} fit demo={demo} lookA={a} lookB={b} environment={profile?.environment} quality={profile?.quality} autoplay={demo.kind !== 'position' && !profile?.reduceMotion} mirror={profile?.dominantSide === 'left'}
      mistakes={t?.commonMistakes}
      above={phone ? undefined : labHeader}
      header={study ? (options) => (
        <PageHeader compact title={name} back={{ label: from.label, to: from.to }} actions={<>{t && <FavoriteButton id={t.id} />}{options}</>}
          pick={{ label: `3D Lab: ${name}. Choose another demonstration`, onClick: () => setPicking(true) }} />
      ) : undefined}
      scene={study ? (close) => (
        <div className="stack">
          <span className="label">Scene</span>
          <SceneControls>{links(close)}</SceneControls>
          {t && <div className="row wrap"><a className="btn sm ghost" href={href('/learn/t/' + t.id)} onClick={close}><ILearn size={16} />Technique notes</a></div>}
          {kitNote}
        </div>
      ) : undefined} />
  );
  const picker = picking && (
    <Sheet title="3D demonstrations" onClose={() => setPicking(false)}>
      <DemoLists current={demo.id} customDemos={customDemos} onPick={() => setPicking(false)} />
      <button type="button" className="btn ghost" onClick={() => { setPicking(false); nav('/learn?quick=3d'); }}>Find these in the library</button>
      <p className="tiny dim">Every animation here was made by hand. Techniques without one say so on their page.</p>
    </Sheet>
  );

  if (study) return <div className="lab study">{player}{picker}</div>;

  return (
    <div className="lab">
      <div className="lab-fold">
        {player}
      </div>

      <aside className="lab-side">
        {kitNote}

        <section className="panel stack" aria-label="Scene">
          <span className="label">Scene</span>
          <SceneControls>{links()}</SceneControls>
        </section>

        <DemoLists current={demo.id} customDemos={customDemos} />
        <button className="btn ghost" onClick={() => nav('/learn?quick=3d')}>Find these in the library</button>
      </aside>

      {picker}
    </div>
  );
}
