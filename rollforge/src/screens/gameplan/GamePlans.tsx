// "My Game" — route entry for everything under /game.
//   /game            saved plans
//   /game/<id>       editor
//   /game/<id>/play  "What happens next?" walkthrough (optional ?from=<nodeId>&mode=study|recall)
import type { JSX } from 'react';
import './gameplan.css';
import { Editor } from './Editor';
import { PlanList } from './PlanList';
import { PlayScreen } from './Play';

export function GamePlansScreen({ parts, query }: { parts: string[]; query: URLSearchParams }): JSX.Element {
  const id = parts[1];
  if (!id) return <PlanList />;
  if (parts[2] === 'play') return <PlayScreen key={id} planId={id} query={query} />;
  return <Editor key={id} planId={id} />;
}
