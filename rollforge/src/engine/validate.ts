// Demo validation: plans a demo's whole movement and reports where the authored keyframes ask for something
// bodies cannot do. Used by the pose editor (checks panel), by `npm run check:demos` and by the unit tests.
// It checks mechanics on simplified bodies, NOT technical BJJ accuracy.
import { DEFAULT_BODY, type BodyParams } from './skeleton';
import { demoDuration, type TechniqueDemo } from './demo';
import { bakeDemo, type MotionClip } from './motion';
import { rangeOf } from './anatomy';
import { checkMotion, clipSampler, type HoldSpec, type MotionIssueKind } from './motionCheck';

export interface DemoWarning {
  severity: 'error' | 'warn' | 'info';
  kind: 'reach' | 'timing' | 'structure' | Exclude<MotionIssueKind, keyof typeof SHOWN_AS>;
  t?: number;
  who?: 'A' | 'B';
  part?: string;
  amount?: number;
  message: string;
}

/** the editor's panel groups warnings by kind: a broken joint, twist or attachment is shown as a joint fault, a skating grip as sliding */
const SHOWN_AS = { anatomy: 'joint', wring: 'joint', detach: 'joint', skate: 'slide' } as const;
const shownAs = (k: MotionIssueKind): Exclude<MotionIssueKind, keyof typeof SHOWN_AS> => (SHOWN_AS as Partial<Record<MotionIssueKind, 'joint' | 'slide'>>)[k] ?? (k as Exclude<MotionIssueKind, keyof typeof SHOWN_AS>);

export interface ValidateOptions {
  bodyA?: BodyParams;
  bodyB?: BodyParams;
  /** contacts the movement depends on */
  holds?: HoldSpec[];
}

/**
 * [warn, error] per check, measured on the planned movement (what is played), 30 times a second.
 * Overlap: metres one body is inside the other; tissue and cloth give about 4 cm in a tight pin, a limb is 8 to 15 cm thick.
 * Ground: metres below the mat. Snap: m/s2 of a joint (a fast but human limb stays under about 90). Spin: degrees a second a hand, foot, head or trunk turns. Joint: degrees past which
 * a knee, elbow or hip is not healthy. Slide: m/s of a foot that should be planted. Grip: metres a holding hand is off its grip.
 * Through: a limb came out on the other side of a limb. Self: metres an athlete is inside their own body. Poke: metres fingers are inside a head. Hold: metres off a contact the move needs. Order: above a limb it has to go under.
 * Sink: metres a hand or finger is inside a body or its clothes as drawn. Empty: metres between a closed hand and whatever it should hold. Back: degrees the palm looks away from what it holds. Hover: metres a foot that should stand is off the mat.
 * Pierce: metres the middle of an arm or leg is inside the partner as drawn.
 * Anatomy: degrees a joint is past its comfortable range (anatomy.ts; past that range's hard margin it is an error).
 * Wring: degrees the forearm skin is twisted against the hand. Detach: metres a part has come off. Skate: m/s a closed hand travels over what it holds.
 */
export const MOTION_LIMITS: Record<MotionIssueKind, [number, number]> = {
  overlap: [0.05, 0.085], ground: [0.015, 0.035], snap: [70, 120], spin: [900, 1500], joint: [0, 1e9], slide: [0.35, 0.6], grip: [0.07, 0.13],
  through: [0.5, 0.5], self: [0.05, 0.085], poke: [0.035, 0.055], hold: [0.02, 0.045], order: [0, 0],
  sink: [0.028, 0.04], empty: [0.015, 0.03], back: [80, 110], hover: [0.035, 0.07], pierce: [0.01, 0.025],
  anatomy: [1, 1e9], wring: [25, 45], detach: [0.008, 0.015], skate: [0.25, 0.5],
};
/** joints report only past their comfortable limit; these are the hard stops, degrees */
const JOINT_STOP: [RegExp, number][] = [[/^knee/, 165], [/^elbow/, 165], [/^hipOut/, 100], [/^hipIn/, 65], [/^hipBack/, 55]];
const REACH: [number, number] = [0.06, 0.15];
const PART_LABEL: Record<string, string> = {
  hips: 'hips', waist: 'waist', ribs: 'ribs', chest: 'chest', shoulders: 'shoulders', neck: 'neck', head: 'head',
  upperArmL: 'left upper arm', upperArmR: 'right upper arm', forearmL: 'left forearm', forearmR: 'right forearm', handL: 'left hand', handR: 'right hand',
  pelvis: 'hips', spine1: 'belly', spine2: 'chest', clavL: 'left shoulder', clavR: 'right shoulder', fingerAL: 'left fingers', fingerAR: 'right fingers', fingerBL: 'left fingers', fingerBR: 'right fingers', fingerCL: 'left fingers', fingerCR: 'right fingers', thumbAL: 'left thumb', thumbAR: 'right thumb', thumbBL: 'left thumb', thumbBR: 'right thumb',
  toeL: 'left toes', toeR: 'right toes', thighL: 'left thigh', thighR: 'right thigh', shinL: 'left shin', shinR: 'right shin', footL: 'left foot', footR: 'right foot',
};

/** Keyframes, steps and timing only: instant. */
export function validateStructure(d: TechniqueDemo): DemoWarning[] {
  const out: DemoWarning[] = [];

  // ---- structure / timing
  if (d.keys.length < 2) out.push({ severity: 'error', kind: 'structure', message: 'A demo needs at least two keyframes.' });
  for (let i = 1; i < d.keys.length; i++) {
    if (d.keys[i].t <= d.keys[i - 1].t) out.push({ severity: 'error', kind: 'timing', t: d.keys[i].t, message: `Keyframe ${i + 1} is not later than keyframe ${i}.` });
  }
  const dur = demoDuration(d);
  if (!d.steps.length) out.push({ severity: 'warn', kind: 'structure', message: 'No instructional steps.' });
  d.steps.forEach((s, i) => {
    if (s.to <= s.from) out.push({ severity: 'error', kind: 'timing', t: s.from, message: `Step ${i + 1} (“${s.title}”) has no duration.` });
    if (s.to > dur + 1e-6) out.push({ severity: 'warn', kind: 'timing', t: s.to, message: `Step ${i + 1} ends after the last keyframe.` });
    if (i > 0 && Math.abs(s.from - d.steps[i - 1].to) > 1e-6) out.push({ severity: 'warn', kind: 'timing', t: s.from, message: `Gap or overlap between steps ${i} and ${i + 1}.` });
    if (!s.cue.trim()) out.push({ severity: 'warn', kind: 'structure', t: s.from, message: `Step ${i + 1} has no coaching cue.` });
  });
  return out;
}

const JOINT_NAMES: Record<string, string> = {
  elbow: 'elbow (bent the wrong way or too far)', elbowSide: 'elbow (bent sideways)', knee: 'knee (bent the wrong way or too far)', kneeSide: 'knee (bent sideways)',
  shoulderRot: 'upper arm (rolled in the shoulder)', shoulderExt: 'shoulder (arm too far behind)', pronation: 'forearm (turned)', wristFlex: 'wrist (bent)', wristDev: 'wrist (bent sideways)',
  hipExt: 'hip (leg too far back)', hipFlex: 'hip (folded)', hipAbd: 'hip (spread)', ankle: 'ankle', spineFlex: 'back (bent)', spineSide: 'back (side bent)', spineTwist: 'back (twisted)',
  neckFlex: 'neck (bent)', neckSide: 'neck (side bent)', neckTwist: 'neck (turned)',
};
const jointName = (p: string) => `${/L$/.test(p) ? 'left ' : /R$/.test(p) ? 'right ' : ''}${JOINT_NAMES[p.replace(/[LR]$/, '')] ?? p}`;
const cm = (m: number) => (m * 100).toFixed(0);
const name = (p: string) => PART_LABEL[p] ?? p.replace(/([LR])$/, (x) => (x === 'L' ? ' (left)' : ' (right)'));

/** Mechanical checks on a planned clip of this demo. */
export function validateMotion(d: TechniqueDemo, clip: MotionClip, o: ValidateOptions = {}): DemoWarning[] {
  const worst = new Map<string, DemoWarning>();
  const note = (w: DemoWarning, of: string = w.kind) => {
    const k = `${of}:${w.who}:${w.part}`, prev = worst.get(k);
    if (!prev || (w.amount ?? 0) > (prev.amount ?? 0)) worst.set(k, w);
  };
  for (const { t, issue } of clip.issues) {
    if (issue.kind !== 'reach' || issue.amount < REACH[0] || (d.solo && issue.athlete === 'B')) continue;
    note({ severity: issue.amount >= REACH[1] ? 'error' : 'warn', kind: 'reach', t, who: issue.athlete, part: issue.part, amount: issue.amount,
      message: `${issue.athlete} ${issue.part} cannot reach its target (${cm(issue.amount)} cm short) at ${t.toFixed(1)} s.` });
  }
  for (const i of checkMotion(d, clip.duration, clipSampler(clip), o)) {
    const [warn, error] = MOTION_LIMITS[i.kind];
    if (i.amount < warn) continue;
    const stop = i.kind === 'joint' ? JOINT_STOP.find(([r]) => r.test(i.part))?.[1] ?? 180 : i.kind === 'anatomy' ? rangeOf(i.part).hard : error;
    const at = `at ${i.t.toFixed(1)} s`;
    const [a, b] = i.part.split('/');
    note({
      severity: i.amount >= stop ? 'error' : 'warn', kind: shownAs(i.kind), t: i.t, who: i.who, part: i.part, amount: i.amount,
      message: {
        overlap: `A ${name(a)} is ${cm(i.amount)} cm inside B ${name(b ?? '')} ${at}.`,
        ground: `${i.who} ${name(i.part)} is ${cm(i.amount)} cm below the mat ${at}.`,
        anatomy: `${i.who} ${jointName(i.part)} is ${i.amount.toFixed(0)}° past what the joint can do ${at}.`,
        wring: `${i.who} ${name(i.part)} is wrung ${i.amount.toFixed(0)}° against the hand ${at}.`,
        detach: `${i.who} ${name(i.part)} has come ${cm(i.amount)} cm off the body ${at}.`,
        skate: `${i.who} ${name(i.part)} slides over what it holds at ${i.amount.toFixed(1)} m/s ${at}.`,
        back: `${i.who} ${name(i.part)} holds on with its back: the palm looks ${Math.round(i.amount)}° away from what it holds ${at}.`,
        spin: `${i.who} ${name(i.part)} spins round at ${Math.round(i.amount)}° a second ${at}.`,
        snap: `${i.who} ${name(i.part)} jerks ${at}. Give it more time or a key in between.`,
        joint: `${i.who} ${JOINT_TEXT.find(([r]) => r.test(i.part))?.[1] ?? i.part} is at ${i.amount.toFixed(0)}° ${at}.`,
        slide: `${i.who} ${name(i.part)} slides on the mat ${at}.`,
        through: `${i.who} ${name(a)} passes through ${i.ratio ? 'B' : 'their own'} ${name(b ?? '')} ${at}.`,
        self: `${i.who} ${name(a)} is ${cm(i.amount)} cm inside their own ${name(b ?? '')} ${at}.`,
        poke: `${i.who} ${name(a)}: fingers are ${cm(i.amount)} cm inside ${b === 'ownHead' ? 'their own' : 'the other'} head ${at}.`,
        pierce: `${i.who} ${name(a)} goes into ${i.who === 'A' ? 'B' : 'A'} ${name(b ?? '')} and out the other side (its middle is ${(i.amount * 100).toFixed(1)} cm inside) ${at}.`,
        hold: b?.includes(':') ? `${i.who} ${name(a)} is ${cm(i.amount)} cm further than allowed from ${b.startsWith('self') ? 'their own' : i.who === 'A' ? 'B’s' : 'A’s'} ${b.split(':')[1].replace(/([LR])$/, (x) => (x === 'L' ? ' (left)' : ' (right)'))} ${at}.` : `${i.who} ${name(a)} has lost contact with ${b === 'mat' ? 'the' : i.who === 'A' ? 'B' : 'A'} ${name(b ?? '')} (${cm(i.amount)} cm) ${at}.`,
        order: `${i.who} ${name(a)} is over ${i.who === 'A' ? 'B' : 'A'} ${name(b ?? '')} but has to go under it ${at}.`,
        sink: `${i.who} ${name(a)} sinks ${cm(i.amount)} cm into ${i.ratio ? (i.who === 'A' ? 'B' : 'A') : 'their own'} ${name(b ?? '')} ${at}.`,
        empty: `${i.who} ${name(i.part)} is closed on nothing ${at} (${cm(i.amount)} cm from the nearest surface).`,
        hover: `${i.who} ${name(i.part)} should be on the mat but is ${cm(i.amount)} cm above it ${at}.`,
        grip: `${i.who} ${name(i.part)} is ${cm(i.amount)} cm off its grip ${at}.`,
      }[i.kind],
    }, i.kind);
  }
  return [...worst.values()].sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
}
const JOINT_TEXT: [RegExp, string][] = [[/^knee/, 'knee bend'], [/^elbow/, 'elbow bend'], [/^hipOut/, 'hip turned out'], [/^hipIn/, 'hip turned in'], [/^hipBack/, 'hip extension']];

/** Everything, including planning the movement: takes seconds, so interactive code uses the two parts on their own. */
export function validateDemo(d: TechniqueDemo, o: ValidateOptions = {}): DemoWarning[] {
  const s = validateStructure(d);
  // a broken timeline cannot be planned
  if (s.some((w) => w.severity === 'error')) return s;
  const clip = bakeDemo(d, { bodyA: o.bodyA ?? DEFAULT_BODY, bodyB: o.bodyB ?? DEFAULT_BODY });
  return [...s, ...validateMotion(d, clip, o)].sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
}

export const hasErrors = (w: DemoWarning[]) => w.some((x) => x.severity === 'error');
