// Safety and legality text shared by several technique records, so the same advice always reads the same way.
import type { LegalityNote } from '../types';

export const IBJJF_V7 = 'IBJJF Rules Book v7.0 (November 2026, in force from 1 January 2027)';
export const ADCC_EDITION = 'ADCC Rules and Regulations (edition dated 19 October 2026)';

/** A legality note read from the IBJJF rule book recorded in docs/research. */
export const ibjjf = (text: string): LegalityNote => ({ ruleset: 'ibjjf', text: `${IBJJF_V7}: ${text}`, verified: true });
/** A legality note read from the ADCC rules recorded in docs/research. */
export const adcc = (text: string): LegalityNote => ({ ruleset: 'adcc', text: `${ADCC_EDITION}: ${text}`, verified: true });

/**
 * For every choke. Breathing check, side position, no slapping or water and the one-minute rule follow the MedlinePlus
 * first-aid page listed in CHOKE_SAFETY_SOURCE; "no more training that day" is our own cautious advice.
 */
export const LIMP_PARTNER =
  'If your partner goes limp: let go at once, lay them down and check that they are breathing. If they are breathing and there is no sign of a neck injury, roll them onto their side. Do not slap them or give them water. Get your coach straight away, and call the emergency number if they are not breathing or not awake within a minute. No more training for them that day.';

/** For every takedown and throw. */
export const HEAD_KNOCK =
  'After any knock to the head, stop for the day even if you feel fine, tell your coach, and see a doctor about headache, confusion, sickness or dizziness. Worsening headache, repeated vomiting, a seizure or passing out is an emergency.';

/** For every technique that grips a sleeve or trouser leg. */
export const CUFF_GRIP_FOUL: LegalityNote = ibjjf(
  'putting your fingers inside the opening of the sleeve or trouser leg is a serious foul (art. 6.2.2 H), even in the middle of a sweep. Hold the cloth from the outside.',
);

export const TAP_JOINT = 'Tap early. Joint damage can happen before it hurts, so tap to the position, not to the pain.';
