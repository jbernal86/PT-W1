// Joint angles of the planned movement of every demo: the worst value of each joint outside its comfortable range.
//   npx tsx scripts/anatomy-report.ts [demo id part]
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { bakeDemo, sampleClip } from '../src/engine/motion';
import { newSolved } from '../src/engine/pose';
import { DEFAULT_BODY, buildRig } from '../src/engine/skeleton';
import { RANGES, attachment, excess, jointAngles } from '../src/engine/anatomy';

const only = process.argv[2];
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  const clip = bakeDemo(d, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY });
  const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY));
  const worst = new Map<string, { over: number; angle: number; t: number; hard: boolean; n: number }>();
  for (let f = 0; f < clip.frames; f++) {
    const t = f / clip.fps;
    sampleClip(clip, t, A, B);
    for (const [who, s] of d.solo ? [['A', A] as const] : [['A', A] as const, ['B', B] as const]) {
      for (const j of jointAngles(s)) {
        const r = RANGES[j.name], over = excess(r, j.angle), k = `${who} ${j.joint}`;
        if (!over) continue;
        const p = worst.get(k);
        if (!p || over > p.over) worst.set(k, { over, angle: j.angle, t, hard: over > r.hard, n: (p?.n ?? 0) + 1 });
        else p.n++;
      }
      for (const a of attachment(s)) if (a.gap > 0.008 || a.stretch > 0.004) {
        const k = `${who} ${a.bone} attach`, over = a.gap * 1000, p = worst.get(k);
        if (!p || over > p.over) worst.set(k, { over, angle: a.stretch * 1000, t, hard: a.gap > 0.015, n: (p?.n ?? 0) + 1 });
        else p.n++;
      }
    }
  }
  console.log(`\n${d.id}: ${worst.size} joints outside range, ${[...worst.values()].filter((w) => w.hard).length} impossible`);
  for (const [k, w] of [...worst].sort((a, b) => b[1].over - a[1].over)) console.log(`  ${w.hard ? '✗' : '!'} ${k.padEnd(22)} ${w.angle.toFixed(0).padStart(5)}  (${w.over.toFixed(0)} past) at ${w.t.toFixed(2)} s, ${w.n} frames`);
}
