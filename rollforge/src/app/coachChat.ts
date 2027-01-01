// The coach conversation, kept while the app is open so that looking up a move does not lose it. Never stored.
import type { Turn } from '../logic/coachBrief';

let kept: Turn[] = [];
export const keptChat = () => kept;
/** A question without its answer is not kept: it would be sent twice with the next one. */
export const keepChat = (turns: Turn[]) => { kept = turns.at(-1)?.role === 'user' ? turns.slice(0, -1) : turns; };
export const forgetChat = () => { kept = []; };
