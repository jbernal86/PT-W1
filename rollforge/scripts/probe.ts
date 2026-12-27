// npx tsx scripts/probe.ts <demoIdPart> <t>[,t...] — joint positions and overlaps of the planned clip (authoring aid).
import { ALL_DEMOS } from '../src/demos';
import { BONE_INDEX, DEFAULT_BODY, buildRig } from '../src/engine/skeleton';
import { newSolved } from '../src/engine/pose';
import { bakeDemo, sampleClip } from '../src/engine/motion';
import { newCapsules, updateCapsules, pairOverlaps } from '../src/engine/collide';
const [idPart, times0 = 'keys'] = process.argv.slice(2);
const d = ALL_DEMOS.find((x) => x.id.includes(idPart))!;
const times = times0 === 'keys' ? d.keys.map((k) => k.t).join(',') : times0;
const N: Record<string, string> = { pelvis: 'pelvis', spine2: 'chest', head: 'head', upperArmL: 'shL', forearmL: 'elL', handL: 'wrL', upperArmR: 'shR', forearmR: 'elR', handR: 'wrR', thighL: 'hipL', shinL: 'knL', footL: 'anL', thighR: 'hipR', shinR: 'knR', footR: 'anR' };
const clip = bakeDemo(d, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY });
const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY)), ca = newCapsules(), cb = newCapsules();
for (const t of times.split(',').map(Number)) {
  sampleClip(clip, t, A, B);
  console.log(`== ${d.id} @${t}`);
  for (const [who, s] of [['A', A], ['B', B]] as const) console.log(` ${who}: ` + Object.keys(N).map((j) => `${N[j]}(${s.pos[BONE_INDEX[j]].toArray().map((v) => v.toFixed(2)).join(',')})`).join(' '));
  updateCapsules(A, ca); updateCapsules(B, cb);
  console.log(' ' + (pairOverlaps(ca, cb, 0.03).sort((a, b) => b.depth - a.depth).map((o) => `${o.a}/${o.b} ${(o.depth * 100).toFixed(0)}`).join('; ') || 'no overlap > 3 cm'));
}
for (const x of clip.issues.filter((x, i, l) => !i || l[i - 1].issue.part !== x.issue.part).slice(0, 8)) console.log(' reach', x.t.toFixed(2), x.issue.athlete, x.issue.message);
