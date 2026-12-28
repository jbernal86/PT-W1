// "What went wrong": the problems a practitioner can pick after rolling, each tied to concepts, encyclopedia records,
// a drill to agree with a partner, questions for the instructor and demos that exist.
//
// The text here is draft study text in ROLLFORGE's own words. No instructor has reviewed it. Common mistakes and
// further drills are not repeated here: the logic reads them from the technique records named below.
// Problem ids are stored in journal entries: never rename or reuse one.
import type { PositionId } from './types';

export type ProblemId =
  | 'getting-mounted' | 'stuck-side-control' | 'guard-passed' | 'losing-back-control'
  | 'unfinished-sweeps' | 'under-heavier' | 'no-grips' | 'lost-position-attacking';

export interface Problem {
  id: ProblemId;
  title: string;
  /** a few words for chips and lists */
  short: string;
  /** where to open the position explorer */
  explore: { position: PositionId; side: 'top' | 'bottom' };
  concepts: string[];
  understanding: string;
  /** in the order to study them */
  techniques: { id: string; why: string }[];
  mistakes: string[];
  /** a round to agree with a partner or coach */
  drill: string;
  questions: string[];
  /** demos that exist and show part of this; the screen says what each one shows from its own title */
  demoIds: string[];
}

export const PROBLEM_NOTICE = 'Draft study text, not reviewed by an instructor. Agree drills with your instructor or partner, and listen to your instructor where they differ.';

export const PROBLEMS: Problem[] = [
  {
    id: 'getting-mounted', title: 'I keep getting mounted', short: 'Getting mounted', explore: { position: 'mount', side: 'bottom' },
    concepts: [
      'Stop it before it lands: from side control, keep your near knee and elbow connected so their knee cannot cross your belly.',
      'Under mount, keep your elbows close to your ribs and do not push straight up with your arms.',
      'Turn onto a side. Flat on your back is where the mount is strongest.',
      'Protect your neck and arms first, then work to put a knee back between you.',
    ],
    understanding: 'The mount usually arrives from side control or knee on belly when a gap opens at your hip. On top, they want your shoulders flat and your elbows away from your body. You either take their base away (trap and roll) or take the space back (elbow-knee), and each attempt sets up the other.',
    techniques: [
      { id: 'elbow-knee-mount-escape', why: 'Puts your knee back between you.' },
      { id: 'trap-and-roll-mount-escape', why: 'Uses a trapped arm and foot to reverse them.' },
      { id: 'side-control-guard-recovery', why: 'Gets your legs back before they can step over.' },
      { id: 'hip-escape', why: 'The movement the escape is built on.' },
      { id: 'bridge-upa-movement', why: 'Lightens their weight so your hips can move.' },
    ],
    mistakes: ['Waiting flat until the mount is settled before you move.', 'Reaching out to push them off, which offers an arm.'],
    drill: 'Positional round from under mount with a partner at half effort. You win by recovering half guard or reversing them. Reset after a submission or one minute.',
    questions: [
      'At what moment should I react when they start to step into mount?',
      'From side control, what should my near knee be doing?',
      'Which mount escape suits my build, and why?',
    ],
    demoIds: ['pos-mount', 'tech-side-to-mount', 'tech-hip-escape'],
  },
  {
    id: 'stuck-side-control', title: 'I cannot escape side control', short: 'Stuck in side control', explore: { position: 'side-control', side: 'bottom' },
    concepts: [
      'Frames before movement: forearm at the neck or hip, elbows bent, bone rather than muscle.',
      'Move your own hips away from them instead of trying to lift them.',
      'Get onto your side, facing them.',
      'Act early. A frame is much easier to place before their weight settles.',
    ],
    understanding: 'The top player pins you by turning your head away and blocking your near hip. An escape makes a little space, fills it with a knee or an underhook, then does it again. Expect to need several tries.',
    techniques: [
      { id: 'side-control-guard-recovery', why: 'Gets a knee and then both legs back between you.' },
      { id: 'side-control-underhook-escape', why: 'Comes to your knees when they give up the underhook.' },
      { id: 'hip-escape', why: 'Makes the space for your knee.' },
      { id: 'bridge-upa-movement', why: 'Moves their weight so you can act.' },
      { id: 'guard-recovery-frames', why: 'Keeps them out once you have some space.' },
    ],
    mistakes: ['Turning away from them and giving up your back.', 'Working with your arms while your hips stay still.'],
    drill: 'Positional round with no submissions. Bottom wins by getting a knee back or coming to the knees; top wins by holding side control for thirty seconds.',
    questions: [
      'Which frame do you want me to make first?',
      'When should I go for the underhook instead of recovering guard?',
      'What am I giving you that lets you keep me flat?',
    ],
    demoIds: ['pos-side-control', 'tech-hip-escape'],
  },
  {
    id: 'guard-passed', title: 'My guard keeps getting passed', short: 'Guard passed', explore: { position: 'open-guard', side: 'bottom' },
    concepts: [
      'Defend in layers: feet first, then knees, then forearms.',
      'React to the first step of the pass, not the finished pass.',
      'Keep your hips and knees pointing at the passer.',
      'Hold at least one grip. A guard with no grips is only a pair of legs.',
    ],
    understanding: 'A pass works when the passer gets past your knees and reaches your upper body. You keep your guard by staying in front of them with something between you, and by turning to face them as they circle.',
    techniques: [
      { id: 'guard-recovery-frames', why: 'Gets a knee and then both feet back in front.' },
      { id: 'open-guard-basics', why: 'The layers that stop a pass early.' },
      { id: 'knee-shield-half-guard', why: 'Stops the pass halfway and keeps distance.' },
      { id: 'collar-sleeve-grips', why: 'Slows the passer and takes their grips.' },
      { id: 'half-guard-position', why: 'Holding one leg beats being flattened.' },
      { id: 'technical-stand-up', why: 'Gets you back to your feet when the guard is going.' },
    ],
    mistakes: ['Waiting until you are chest to chest before you start to frame.', 'Holding with your arms while your legs stop moving.'],
    drill: 'Positional round: the passer starts standing in front of your open guard. They win by holding past your knees for three seconds; you win by facing them again with your legs or by standing up.',
    questions: [
      'Which pass am I giving you most?',
      'Which grips should I take first from here?',
      'Should I play a different guard against this kind of passer?',
    ],
    demoIds: ['tech-hip-escape'],
  },
  {
    id: 'losing-back-control', title: 'I keep losing back control', short: 'Losing the back', explore: { position: 'back-control', side: 'top' },
    concepts: [
      'Your chest on their back comes before the hooks, and the hooks come before any attack.',
      'When they slide toward the mat, go with their shoulders instead of staying where you were.',
      'Sit level with them. If you ride too high they can slide down and out.',
      'Do not let go of the seatbelt to chase a finish.',
    ],
    understanding: 'The person you are holding is trying to get their shoulders to the mat on the side of your lower arm and slide out past your hook. If your chest stays on their back and you move when their shoulders move, they have to start again.',
    techniques: [
      { id: 'seatbelt-control', why: 'The upper-body hold that keeps you on.' },
      { id: 'back-control-position', why: 'What each side is trying to do.' },
      { id: 'mount-to-back-take', why: 'Arriving with the seatbelt already in place.' },
      { id: 'back-take-from-turtle', why: 'Getting back on when they turn to their knees.' },
    ],
    mistakes: ['Crossing your feet in front of their hips.', 'Letting your chest drift off their back while you hunt for a grip.'],
    drill: 'Positional round starting with seatbelt and hooks, attacks switched off. You win by staying on for one minute; they win by getting their shoulders to the mat and turning to face you.',
    questions: [
      'Which side do you want me to fall to?',
      'When my hook gets stripped, what should I do first?',
      'What am I doing with my hips when you get out?',
    ],
    demoIds: ['pos-back-control'],
  },
  {
    id: 'unfinished-sweeps', title: 'I cannot finish my sweeps', short: 'Sweeps stall', explore: { position: 'closed-guard', side: 'bottom' },
    concepts: [
      'Off-balance first. If their weight is not over the direction of the sweep, it will not go.',
      'Take away the post: hold the arm or leg they would catch themselves with.',
      'Use the reaction. Each way they defend opens another sweep or attack.',
      'Follow through and come up. A sweep ends when you are on top.',
    ],
    understanding: 'A sweep needs their weight moving, no post on that side and your hips in the right place. When one of the three is missing the sweep stalls, and you are often left flat.',
    techniques: [
      { id: 'scissor-sweep', why: 'Practices loading their weight before the legs move.' },
      { id: 'hip-bump-sweep', why: 'The answer when their weight goes back.' },
      { id: 'flower-sweep', why: 'Another direction when they defend the first two.' },
      { id: 'collar-sleeve-grips', why: 'The grips that take their post away.' },
      { id: 'half-guard-underhook-sweep', why: 'The same ideas from half guard.' },
      { id: 'butterfly-sweep', why: 'The same ideas with a hook.' },
    ],
    mistakes: ['Trying to muscle them over while their weight is not moving.', 'Stopping when they land and staying on your back.'],
    drill: 'Drill the off-balance on its own first, then add the sweep. Then a positional round where the top player only posts and keeps their base.',
    questions: [
      'Which am I missing: the off-balance, the post or my hips?',
      'What should I switch to when you post?',
      'Which sweep should I build around first?',
    ],
    demoIds: ['tech-scissor-sweep', 'pos-closed-guard'],
  },
  {
    id: 'under-heavier', title: 'I get stuck underneath heavier opponents', short: 'Heavier partners', explore: { position: 'side-control', side: 'bottom' },
    concepts: [
      'Do not press their weight straight up. Move yourself out from under it.',
      'Frame on bone with your elbows close, so the weight rests on your skeleton.',
      'Stay on your side. Flat on your back is where weight counts most.',
      'Keep your legs between you for as long as you can, and frame before you are chest to chest.',
      'Tap or speak up early if you cannot breathe.',
    ],
    understanding: 'A size difference changes which options are easy, not the principles. The less of their weight that reaches your chest the less it matters, so the work starts earlier: keep a knee or shin in the way, and get up or out before the pin is set.',
    techniques: [
      { id: 'guard-recovery-frames', why: 'Keeps their weight off your chest.' },
      { id: 'knee-shield-half-guard', why: 'Your shin carries the weight instead of your arms.' },
      { id: 'side-control-guard-recovery', why: 'Gets your legs back once pinned.' },
      { id: 'elbow-knee-mount-escape', why: 'Escapes without lifting them.' },
      { id: 'technical-stand-up', why: 'Stands up before the pin happens.' },
      { id: 'hip-escape', why: 'Moves you rather than them.' },
    ],
    mistakes: ['Pushing up with straight arms.', 'Holding your breath and waiting for them to move.'],
    drill: 'Positional round with a larger partner who agrees to control their weight. Start with your frames already in place and reset when the pin settles. Stop if you cannot breathe.',
    questions: [
      'Which guard should I play against much heavier people?',
      'Are my frames in the right places?',
      'Is there anything you want me to stop doing for safety?',
    ],
    demoIds: ['tech-hip-escape', 'pos-side-control'],
  },
  {
    id: 'no-grips', title: 'I cannot establish grips', short: 'Losing the grip fight', explore: { position: 'standing', side: 'top' },
    concepts: [
      'Their grips and yours are one fight. Remove theirs before you add more of your own.',
      'Move first, grip second: step to where the grip is easy.',
      'Two grips against one is a good trade.',
      'If you cannot win it, step back and start again.',
    ],
    understanding: 'A grip matters for what it lets you do next. Choose the one or two that your next move needs, take them with your feet under you, and let go of a grip that is doing nothing.',
    techniques: [
      { id: 'standing-base-and-grips', why: 'Stance and grip fighting on the feet.' },
      { id: 'collar-sleeve-grips', why: 'The same fight from your guard.' },
      { id: 'posture-in-closed-guard', why: 'Breaking grips from inside their guard.' },
      { id: 'snap-down', why: 'What a good head grip can do.' },
    ],
    mistakes: ['Reaching for a grip with a straight arm.', 'Keeping hold of a grip that does nothing.'],
    drill: 'Grip-fighting rounds of thirty seconds: the first to hold two useful grips for three seconds scores.',
    questions: [
      'Which two grips should I always be looking for?',
      'How do I break the grip you use on me most?',
      'How does your answer change without the gi?',
    ],
    demoIds: ['pos-stance'],
  },
  {
    id: 'lost-position-attacking', title: 'I lose position when attempting submissions', short: 'Losing position', explore: { position: 'mount', side: 'top' },
    concepts: [
      'Position first. Settle before you attack.',
      'Keep a hand or leg able to post or follow while you commit.',
      'Prefer the attack that leaves you somewhere good if it fails.',
      'Let it go while you can still keep the position.',
    ],
    understanding: 'Every attack asks you to give up some control. If you give it up before their hips and posts are dealt with, they leave through the gap. A failed attempt that keeps you on top costs very little.',
    techniques: [
      { id: 'mount-position', why: 'What settled looks like on top.' },
      { id: 'side-control-position', why: 'What settled looks like from the side.' },
      { id: 'cross-face-and-underhook', why: 'Control to have in place first.' },
      { id: 'armbar-from-mount', why: 'Shows where weight stays during an attack.' },
      { id: 'americana-from-mount', why: 'An attack that can keep you in mount.' },
      { id: 'kimura-from-side-control', why: 'An attack that can keep you chest down.' },
    ],
    mistakes: ['Committing both arms and legs to an attack before the position is settled.', 'Chasing the finish while your base disappears.'],
    drill: 'Positional round from mount: settle for five seconds before any attack. Losing the position ends the round.',
    questions: [
      'Which of my attacks gives up the most position?',
      'What should still be holding you when I go for the finish?',
      'At what point should I give up the attempt?',
    ],
    demoIds: ['pos-mount', 'tech-americana-mount'],
  },
];

export const PROBLEM_IDS: ProblemId[] = PROBLEMS.map((p) => p.id);
export const problemById = (id: string): Problem | undefined => PROBLEMS.find((p) => p.id === id);
