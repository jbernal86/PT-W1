// What the position explorer needs beyond the technique records: which positions it offers, what each side works
// on first, and the few facts the records do not hold (which side a neutral technique belongs to, and which side
// a change of position leaves you on).
//
// The priorities are draft study text in ROLLFORGE's own words. No instructor has reviewed them.
import type { PositionId } from './types';

export type Side = 'top' | 'bottom';

export interface ExplorerPosition {
  id: PositionId;
  /** the record positions gathered under this one */
  includes: PositionId[];
  sides: Record<Side, { label: string; priorities: string[]; /** records listed here whatever their own position says */ also?: string[] }>;
}

export const EXPLORER_POSITIONS: ExplorerPosition[] = [
  {
    id: 'standing', includes: ['standing'],
    sides: {
      top: {
        label: 'You attack',
        priorities: ['Bend your knees and keep your head up.', 'Take a grip you can use and clear theirs.', 'Attack when they step or lean, not when they are set.'],
      },
      bottom: {
        label: 'You defend',
        priorities: ['Hips back and weight low when they shoot.', 'Stop their grips early.', 'If you fall, protect your head and get a leg between you.'],
        also: ['standing-base-and-grips', 'sprawl', 'technical-stand-up', 'back-breakfall', 'side-breakfall'],
      },
    },
  },
  {
    id: 'closed-guard', includes: ['closed-guard'],
    sides: {
      top: {
        label: 'Inside their guard',
        priorities: ['Keep your back straight and both elbows in.', 'Stop them pulling your head down or isolating one arm.', 'Open the guard and pass instead of waiting in it.'],
      },
      bottom: {
        label: 'You have guard',
        priorities: ['Break their posture.', 'Control at least one arm.', 'Make an angle, then attack or sweep.'],
      },
    },
  },
  {
    id: 'half-guard', includes: ['half-guard'],
    sides: {
      top: {
        label: 'On top',
        priorities: ['Win the cross-face and the underhook.', 'Flatten them before you free your leg.', 'Keep your weight where their frame is not.'],
      },
      bottom: {
        label: 'On bottom',
        priorities: ['Stay on your side.', 'Deny the cross-face.', 'Win the underhook, then sweep, take the back or recover guard.'],
        also: ['hip-escape'],
      },
    },
  },
  {
    id: 'open-guard', includes: ['open-guard', 'de-la-riva', 'spider-lasso', 'x-guard-slx', 'seated-guard'],
    sides: {
      top: {
        label: 'Passing',
        priorities: ['Control their legs or pants before you move past them.', 'Keep your base so a hook cannot tip you.', 'Get your chest to their chest and settle before you look for more.'],
      },
      bottom: {
        label: 'You have guard',
        priorities: ['Keep a foot or knee and a grip between you.', 'Face them as they move.', 'Take their balance before you sweep.'],
        also: ['hip-escape', 'technical-stand-up'],
      },
    },
  },
  {
    id: 'butterfly-guard', includes: ['butterfly-guard', 'seated-guard'],
    sides: {
      top: {
        label: 'Passing',
        priorities: ['Keep your hips back and your base wide.', 'Do not let them get under you with both hooks.', 'Flatten them to one side, then pass that side.'],
      },
      bottom: {
        label: 'You have the hooks',
        priorities: ['Sit up. Flat on your back the hooks do little.', 'Keep your head close to their chest and get an underhook.', 'Fall to the side as you lift.'],
      },
    },
  },
  {
    id: 'side-control', includes: ['side-control'],
    sides: {
      top: {
        label: 'On top',
        priorities: ['Control the head and the far arm.', 'Leave no space at their near hip.', 'Stay heavy and move with them.'],
      },
      bottom: {
        label: 'On bottom',
        priorities: ['Frame at the neck and hip, elbows tight.', 'Get onto your side.', 'Recover guard or come up on an underhook.'],
        also: ['hip-escape', 'bridge-upa-movement'],
      },
    },
  },
  {
    id: 'north-south', includes: ['north-south'],
    sides: {
      top: {
        label: 'On top',
        priorities: ['Keep your hips low and your chest on theirs.', 'Control their arms as they try to frame.', 'Switch sides or move on when they turn.'],
      },
      bottom: {
        label: 'On bottom',
        priorities: ['Keep your elbows in and frame at their hips.', 'Turn toward your knees rather than lying flat.', 'Move your own body out from under their chest.'],
        also: ['hip-escape'],
      },
    },
  },
  {
    id: 'knee-on-belly', includes: ['knee-on-belly'],
    sides: {
      top: {
        label: 'Your knee is on them',
        priorities: ['Stay tall with your weight on the knee.', 'Keep your far leg out for base.', 'Move to mount or back to side control when they turn.'],
      },
      bottom: {
        label: 'Their knee is on you',
        priorities: ['Keep your elbows close, do not push the knee with a straight arm.', 'Frame on the knee and hip and move your hips away.', 'Turn toward them as you get a leg back.'],
        also: ['hip-escape'],
      },
    },
  },
  {
    id: 'mount', includes: ['mount'],
    sides: {
      top: {
        label: 'On top',
        priorities: ['Keep your base and ride their bridges.', 'Climb higher only when they give you room.', 'Isolate an arm or their posture before you attack.'],
      },
      bottom: {
        label: 'On bottom',
        priorities: ['Elbows close to your ribs.', 'Never press straight up.', 'Combine the bridge with the elbow-knee escape.'],
        also: ['hip-escape', 'bridge-upa-movement'],
      },
    },
  },
  {
    id: 'back-control', includes: ['back-control'],
    sides: {
      top: {
        label: 'You have their back',
        priorities: ['Keep your chest on their back.', 'Hold the seatbelt before you worry about hooks.', 'Follow them as they slide or turn.'],
      },
      bottom: {
        label: 'They have your back',
        priorities: ['Protect your neck with your hands first.', 'Get your shoulders to the mat.', 'Clear a hook and turn to face them.'],
      },
    },
  },
  {
    id: 'turtle', includes: ['turtle', 'front-headlock'],
    sides: {
      top: {
        label: 'Attacking the turtle',
        priorities: ['Stay tight to their hips or head so they cannot turn in.', 'Break one point of their base.', 'Get your hooks only once your upper body is in control.'],
      },
      bottom: {
        label: 'You are in turtle',
        priorities: ['Elbows close to your knees.', 'Protect your neck.', 'Do not stay still: recover guard or stand up.'],
        also: ['turtle-position', 'technical-stand-up', 'forward-roll'],
      },
    },
  },
  {
    id: 'leg-entanglement', includes: ['leg-entanglement'],
    sides: {
      top: {
        label: 'You have their leg',
        priorities: ['Control their knee line before anything else.', 'Apply pressure slowly and release at the tap.', 'Know which leg locks your rules allow before you try one.'],
      },
      bottom: {
        label: 'Your leg is caught',
        priorities: ['Tap early. Knees and ankles give little warning.', 'Get your knee back past their legs.', 'Do not spin without knowing which way is safe.'],
      },
    },
  },
];

/**
 * Whom the words on a position's own 3D hold coach. The hold shows both people, but its cue is often written for one:
 * the explorer must not hand it to the other as their answer. Read the cue in demos/positions.ts before changing this.
 */
export const HOLD_COACHES: Record<string, Side[]> = {
  'pos-stance': ['top', 'bottom'],
  'pos-closed-guard': ['top', 'bottom'], // the cue speaks to both; the record it belongs to is the guard player's
  'pos-side-control': ['top'],
  'pos-mount': ['top'],
  'pos-back-control': ['top'],
};

/** Which side a record is listed on when its own `role` does not say, or says something else. */
export const LISTED_SIDE: Record<string, Side[]> = {
  'standing-base-and-grips': ['top'],
  'straight-ankle-lock': ['top'],
  'toe-hold': ['top'],
  'heel-hook-awareness': ['top', 'bottom'],
  'leg-entanglement-escape': ['bottom'],
  'straight-ankle-lock-escape': ['bottom'],
};

/**
 * Which side you are on after a change of position, where the category does not tell: sweeps, passes, takedowns,
 * transitions and defences that change position leave you on top; escapes leave you on the bottom.
 */
export const END_SIDE: Record<string, Side | 'either'> = {
  'trap-and-roll-mount-escape': 'top',
  'armbar-escape-bottom': 'top',
  'back-escape': 'either', // "turn toward them to come on top or to put your legs back in front"
  'guard-pull': 'bottom',
  'front-headlock-escape': 'top',
  'hitchhiker-escape': 'top',
  'crucifix-escape': 'top',
  'bow-and-arrow-escape': 'top',
};
