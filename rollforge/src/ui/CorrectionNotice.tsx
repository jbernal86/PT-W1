// What the player says about a movement that is known to be wrong. A withheld one is covered up altogether: showing it
// would teach the fault. The written steps under the player stay usable either way.
import { useState } from 'react';
import type { TechniqueDemo } from '../engine/demo';

/** The tag on the scene. For a movement with a known fault it opens the sentence saying what is wrong, without taking room. */
export function CorrectionTag({ demo }: { demo: TechniqueDemo }) {
  const [open, setOpen] = useState(false);
  if (demo.beingCorrected) {
    return (
      <>
        <button type="button" className="fix-tag" aria-expanded={open} onClick={() => setOpen(!open)}><span className="tag draft">Being corrected</span></button>
        {open && !demo.withheld && <p className="fix-note" role="status">{demo.beingCorrected}</p>}
      </>
    );
  }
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
