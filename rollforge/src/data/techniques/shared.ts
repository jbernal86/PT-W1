// Safety and legality text shared by several technique records, so the same advice always reads the same way.
import type { LegalityNote } from '../types';

export const IBJJF_V7 = 'IBJJF Rules Book v7.0 (November 2026, in force from 1 January 2027)';
export const ADCC_EDITION = 'ADCC Rules and Regulations (edition dated 19 October 2026)';

/** A legality note read from the IBJJF rule book recorded in docs/research. */
export const ibjjf = (text: string): LegalityNote => ({ ruleset: 'ibjjf', text: `${IBJJF_V7}: ${text}`, verified: true });
/** A legality note read from the ADCC rules recorded in docs/research. */
export const adcc = (text: string): LegalityNote => ({ ruleset: 'adcc', text: `${ADCC_EDITION}: ${text}`, verified: true });

/**
 * For every choke. The breathing check, CPR, side position and no slapping or water follow the first-aid pages listed in
 * CHOKE_SAFETY_SOURCES (research.ts); "get your coach", "see a doctor" and "no more training that day" are our own
 * cautious advice.
 */
export const LIMP_PARTNER =
  'If your partner goes limp: let go at once, lay them on their back and get your coach. Check that they are breathing normally. If they do not respond, have someone call the emergency number straight away. If they are not breathing normally (gasping is not normal) or you are not sure, start CPR and carry on until help arrives. If they are breathing normally and there is no sign of a neck injury, roll them onto their side. Do not slap them or give them water. No more training for them that day, and have them see a doctor.';

/** For every takedown and throw. */
export const HEAD_KNOCK =
  'After any knock to the head, stop for the day even if you feel fine, tell your coach, and see a doctor about headache, confusion, sickness or dizziness. Worsening headache, repeated vomiting, a seizure or passing out is an emergency.';

/** For every technique that grips a sleeve or trouser leg. */
export const CUFF_GRIP_FOUL: LegalityNote = ibjjf(
  'putting your fingers inside the opening of the sleeve or trouser leg is a serious foul (art. 6.2.2 H), even in the middle of a sweep. Hold the cloth from the outside.',
);

export const TAP_JOINT = 'Tap early. Joint damage can happen before it hurts, so tap to the position, not to the pain.';
