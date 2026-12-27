// Standalone harness for the game plan screens (http://localhost:5173/dev/gameplan.html#/game). Not part of the app.
//   ?seed=120        create a generated 120-node plan (id "seed-120") and open it
//   ?seed=120&lr=1   same, laid out left to right
//   ?reset=1         delete every game plan and view setting first
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/fonts';
import '../styles/app.css';
import { nav, useRoute } from '../app/router';
import { db, localIso } from '../data/db';
import type { GamePlan } from '../data/types';
import { TECHNIQUES } from '../data/techniques';
import { generatePlan } from '../logic/gametree';
import { GamePlansScreen } from '../screens/gameplan/GamePlans';
import { ToastHost } from '../ui/kit';

const FREE_TEXT = {
  position: ['Collar and sleeve guard', 'Headquarters', 'Front headlock', 'Seated guard', 'Top half guard'],
  reaction: ['They posture up', 'They post a hand', 'They stand up', 'They hide the elbow', 'They turn away', 'They frame on the hips', 'They stack you'],
  goal: ['Submission', 'Back control with hooks', 'Mount and settle', 'Pass to side control'],
  note: ['Win the grip fight first', 'Breathe and stay heavy', 'Elbows tight'],
} as const;

async function seed(n: number, lr: boolean): Promise<string> {
  const techniques = TECHNIQUES.filter((t) => t.category !== 'position' && t.category !== 'movement');
  const positions = TECHNIQUES.filter((t) => t.category === 'position');
  const { nodes, edges } = generatePlan(n, {
    seed: 12, crossEdges: 0.05, direction: lr ? 'LR' : 'TB',
    describe: (i, kind) => {
      if (kind === 'technique') { const t = techniques[(i * 7) % techniques.length]; return { label: t.name, techniqueId: t.id }; }
      if (kind === 'position' && i % 2 === 0) { const t = positions[(i / 2) % positions.length]; return { label: t.name, techniqueId: t.id }; }
      const list = FREE_TEXT[kind as keyof typeof FREE_TEXT];
      return { label: list[i % list.length] };
    },
  });
  const id = `seed-${n}${lr ? '-lr' : ''}`;
  const now = localIso();
  const plan: GamePlan = { id, name: `Generated ${n}-node plan`, description: 'Built by the dev harness to test readability at scale.', attire: 'both', nodes, edges, createdAt: now, updatedAt: now };
  await db.gamePlans.put(plan);
  await db.kv.put({ key: `gameplan-view:${id}`, value: { collapsed: [], direction: lr ? 'LR' : 'TB', minimap: true, auto: true } });
  return id;
}

function Harness() {
  const { parts, query } = useRoute();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    (async () => {
      if (q.get('reset')) {
        await db.gamePlans.clear();
        await db.kv.where('key').startsWith('gameplan-view:').delete();
      }
      const n = Number(q.get('seed'));
      if (n > 0) nav(`/game/${await seed(Math.min(n, 2000), !!q.get('lr'))}`, true);
      else if (parts[0] !== 'game') nav('/game', true);
      setReady(true);
    })().catch((e) => { console.error(e); setReady(true); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!ready || parts[0] !== 'game') return null;
  return <GamePlansScreen parts={parts} query={query} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastHost>
      <div className="app"><main className="app-main"><Harness /></main></div>
    </ToastHost>
  </StrictMode>,
);
