// What the player says about a movement that is known to be wrong. A withheld one is covered up altogether: showing it
// would teach the fault. The written steps under the player stay usable either way.
import type { TechniqueDemo } from '../engine/demo';

export function CorrectionTag({ demo }: { demo: TechniqueDemo }) {
  if (demo.beingCorrected) return <span className="tag draft" title={demo.beingCorrected}>Being corrected</span>;
  if (demo.review !== 'draft') return null;
  return <span className="tag draft" title="Animation made by the ROLLFORGE team. Not yet checked by a qualified instructor.">Draft animation</span>;
}

export function Withheld({ demo }: { demo: TechniqueDemo }) {
  if (!demo.withheld || !demo.beingCorrected) return null;
  return (
    <div className="player-withheld" role="note">
      <b className="label">Animation withheld</b>
      <p>{demo.beingCorrected}</p>
    </div>
  );
}

export function CorrectionLine({ demo }: { demo: TechniqueDemo }) {
  if (!demo.beingCorrected || demo.withheld) return null;
  return <p className="small muted">Known fault: {demo.beingCorrected}</p>;
}
