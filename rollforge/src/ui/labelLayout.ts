// Where the names of grips and contacts go over the 3D scene. Two contacts are often a hand apart, so on a phone their
// labels would lie on each other. Pure, so it can be tested; StageView measures and draws.

export interface Box { x: number; y: number; w: number; h: number }
export interface LabelIn {
  /** the point on the body, in pixels of the viewport */
  x: number; y: number;
  /** size of the drawn label */
  w: number; h: number;
  visible: boolean;
  /** the place it had in the last frame, tried first so labels do not jump about while the athletes move */
  last?: number;
}
export interface LabelOut { x: number; y: number; place: number; show: boolean }

const EDGE = 4;
const GAP = 3;
/** Offsets of the label's center from its point, in label sizes: above, below, to the sides, further up and down. */
const PLACES: [number, number][] = [[0, -1], [0, 1], [-0.62, -1], [0.62, -1], [-0.62, 1], [0.62, 1], [0, -2.2], [0, 2.2]];

const hits = (a: Box, b: Box) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

/**
 * Give every label a place near its point where it lies on no other label and on none of the `taken` boxes (role and
 * draft tags), inside the viewport. One that has no such place is left out: a name that cannot be read helps nobody,
 * and its ring stays. Earlier labels choose first.
 */
export function layoutLabels(labels: LabelIn[], view: { w: number; h: number }, taken: Box[] = []): LabelOut[] {
  const used = [...taken];
  return labels.map((l) => {
    const none = { x: 0, y: 0, place: l.last ?? 0, show: false };
    if (!l.visible || l.x < 0 || l.y < 0 || l.x > view.w || l.y > view.h) return none;
    const order = PLACES.map((_, i) => i);
    if (l.last !== undefined && PLACES[l.last]) order.unshift(l.last);
    for (const place of order) {
      const [dx, dy] = PLACES[place];
      const box = { x: l.x + dx * l.w - l.w / 2, y: l.y + dy * l.h - l.h / 2, w: l.w, h: l.h };
      box.x = Math.max(EDGE, Math.min(view.w - EDGE - l.w, box.x));
      if (box.y < EDGE || box.y + box.h > view.h - EDGE || used.some((u) => hits(box, u))) continue;
      used.push(box);
      return { x: box.x, y: box.y, place, show: true };
    }
    return none;
  });
}
