// The coach conversation, kept while the app is open so that looking up a move does not lose it. Never stored.
import type { Turn } from '../logic/coachBrief';

let kept: Turn[] = [];
let asking = '';
export const keptChat = () => kept;
/** A question without its answer is not kept as a turn: it would be sent twice with the next one. */
export const keepChat = (turns: Turn[]) => { kept = turns.at(-1)?.role === 'user' ? turns.slice(0, -1) : turns; };
/** What is in the question box, or on its way, so leaving the screen does not lose it. */
export const keptAsk = () => asking;
export const keepAsk = (q: string) => { asking = q; };
export const forgetChat = () => { kept = []; asking = ''; };
