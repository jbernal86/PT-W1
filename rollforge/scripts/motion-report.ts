// npx tsx scripts/motion-report.ts [demoIdPart] [--raw] [--v]
// Motion quality of every authored demo. --raw solves each frame on its own (the pre-planner behaviour) for comparison.
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { demoDuration, samplePose } from '../src/engine/demo';
import { DEFAULT_BODY, type BodyParams } from '../src/engine/skeleton';
import { solvePair } from '../src/engine/pose';
import { bakeDemo } from '../src/engine/motion';
import { checkMotion, clipSampler, type MotionIssueKind } from '../src/engine/motionCheck';

const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--')), raw = args.includes('--raw'), v = args.includes('--v');
const body = (process.env.BODY ? JSON.parse(process.env.BODY) : DEFAULT_BODY) as BodyParams;
const KINDS: MotionIssueKind[] = ['overlap', 'ground', 'snap', 'joint', 'slide', 'grip'];
console.log('demo'.padEnd(24) + KINDS.map((k) => k.padStart(9)).join('') + '   bake ms');
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  const t0 = performance.now();
  const clip = raw ? null : bakeDemo(d, { bodyA: body, bodyB: DEFAULT_BODY });
  const ms = performance.now() - t0;
  const iss = checkMotion(d, demoDuration(d), clip ? clipSampler(clip) : (t, A, B) => solvePair(samplePose(d, t), A, B), { bodyA: body });
  const fmt = { overlap: 100, ground: 100, snap: 1, joint: 1, slide: 100, grip: 100 };
  const max = (k: MotionIssueKind) => { const l = iss.filter((i) => i.kind === k); return l.length ? (Math.max(...l.map((i) => i.amount)) * fmt[k]).toFixed(k === 'overlap' || k === 'ground' || k === 'grip' ? 1 : 0) : '-'; };
  console.log(d.id.padEnd(24) + KINDS.map((k) => max(k).padStart(9)).join('') + ms.toFixed(0).padStart(10));
  if (v) for (const i of iss.filter((i) => i.amount > { overlap: 0.04, ground: 0.01, snap: 45, joint: 0, slide: 0.3, grip: 0.06 }[i.kind]).sort((a, b) => a.kind.localeCompare(b.kind) || b.amount - a.amount)) console.log(`    ${i.kind.padEnd(8)} ${i.who} ${i.part.padEnd(20)} ${(i.amount * fmt[i.kind]).toFixed(1).padStart(7)} @${i.t.toFixed(2)}s`);
}
