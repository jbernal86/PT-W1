// The editing session handed to every editor panel.
import type { TechniqueDemo } from '../../engine/demo';
import type { AthleteId, SolveIssue } from '../../engine/pose';
import type { Stage } from '../../engine/stage';
import type { DemoWarning } from '../../engine/validate';
import type { EditorPart } from '../../logic/editorState';

export type InspectorTab = 'pose' | 'steps' | 'demo' | 'checks';

export interface Ed {
  demo: TechniqueDemo;
  /** playhead, seconds */
  time: number;
  /** index of the key under the playhead, or -1 while between keys or playing (pose edits need a key) */
  keyIndex: number;
  /** the key most recently selected (always valid) */
  selKey: number;
  who: AthleteId;
  part: EditorPart;
  playing: boolean;
  speed: number;
  stage: Stage | null;
  /** solver issues for the pose under the playhead */
  issues: SolveIssue[];
  warnings: DemoWarning[];
  /** true while the debounced validation has not caught up with the latest edit */
  checking: boolean;
  canUndo: boolean;
  canRedo: boolean;

  /** apply an edit; edits sharing a tag within a short window become one undo step */
  apply(fn: (d: TechniqueDemo) => TechniqueDemo, tag?: string): TechniqueDemo;
  /** end the current gesture (pointer up / blur) */
  seal(): void;
  undo(): void;
  redo(): void;
  seekTo(t: number): void;
  selectKey(i: number): void;
  select(who: AthleteId, part?: EditorPart): void;
  togglePlay(): void;
  setSpeed(s: number): void;
  addKeyHere(): void;
  duplicateKey(): void;
  deleteKey(): void;
  retimeKey(i: number, t: number, tag: string): void;
  setTab(t: InspectorTab): void;
}
