// "My Game" — route entry for everything under /game.
//   /game            saved plans (?new=<context> opens the new plan sheet)
//   /game/mine       your choices, gaps and plans by purpose
//   /game/<id>       editor
//   /game/<id>/play  "What happens next?" walkthrough (optional ?from=<nodeId>&mode=study|recall)
import type { JSX } from 'react';
import './gameplan.css';
import { Editor } from './Editor';
import { PlanList } from './PlanList';
import { PlayScreen } from './Play';
import { MyGameScreen } from './MyGame';

export function GamePlansScreen({ parts, query }: { parts: string[]; query: URLSearchParams }): JSX.Element {
  const id = parts[1];
  if (!id) return <PlanList query={query} />;
  if (id === 'mine') return <MyGameScreen />;
  if (parts[2] === 'play') return <PlayScreen key={id} planId={id} query={query} />;
  return <Editor key={id} planId={id} />;
}
