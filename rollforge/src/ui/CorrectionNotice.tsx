// What the player says about a movement that is known to be wrong. A withheld one is covered up altogether: showing it
// would teach the fault. The written steps under the player stay usable either way.
import type { TechniqueDemo } from '../engine/demo';

export function Withheld({ demo }: { demo: TechniqueDemo }) {
  if (!demo.withheld || !demo.beingCorrected) return null;
  return (
    <div className="player-withheld" role="note">
      <b className="label">Animation withheld</b>
      <p>{demo.beingCorrected}</p>
    </div>
  );
}
