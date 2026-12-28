// Saving the user's own choices about their game. Kept apart from actions.ts so that the screens that only log or
// review do not load what My Game needs.
import { kvGet, kvSet, localIso } from './db';
import type { Technique } from './types';
import { MY_GAME_KEY, normalizeMyGame, type MyGame } from '../logic/myGame';

/** Kept as one setting, so it travels with backups. */
export async function loadMyGame(techniques: Technique[]): Promise<MyGame> {
  return normalizeMyGame(await kvGet<unknown>(MY_GAME_KEY, null), techniques);
}
export async function saveMyGame(game: MyGame): Promise<void> {
  await kvSet(MY_GAME_KEY, { ...game, updatedAt: localIso() });
}
