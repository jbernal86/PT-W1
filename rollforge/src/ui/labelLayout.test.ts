import { describe, expect, it } from 'vitest';
import { layoutLabels, type Box, type LabelIn } from './labelLayout';

const at = (x: number, y: number, more: Partial<LabelIn> = {}): LabelIn => ({ x, y, w: 90, h: 20, visible: true, ...more });
const view = { w: 360, h: 180 };
const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const boxes = (ls: LabelIn[], taken: Box[] = []) => layoutLabels(ls, view, taken).map((o, i) => ({ ...o, w: ls[i].w, h: ls[i].h })).filter((o) => o.show);

describe('labels over the 3D scene', () => {
  it('puts one label above its point', () => {
    expect(layoutLabels([at(180, 90)], view)[0]).toEqual({ x: 135, y: 60, place: 0, show: true });
  });
  it('never puts one label on another, or on the role tags, and never outside the picture', () => {
    const tags = [{ x: 8, y: 8, w: 130, h: 50 }, { x: 240, y: 8, w: 112, h: 22 }];
    for (let x = 0; x <= 360; x += 15) for (let y = 0; y <= 180; y += 15) {
      const out = boxes([at(x, y), at(x + 12, y + 14, { w: 60 }), at(x - 20, y + 5), at(180, 90)], tags);
      out.forEach((a, i) => {
        expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= view.w && a.y + a.h <= view.h, `inside at ${x},${y}`).toBe(true);
        [...tags, ...out.slice(i + 1)].forEach((b) => expect(over(a, b), `overlap at ${x},${y}`).toBe(false));
      });
    }
  });
  it('shows both names of two grips a hand apart', () => {
    expect(boxes([at(200, 90), at(212, 110)])).toHaveLength(2);
  });
  it('leaves out a name with no free place, and one that is behind the camera or outside the picture', () => {
    expect(boxes([at(180, 90)], [{ x: 0, y: 0, w: 360, h: 180 }])).toHaveLength(0);
    expect(boxes([at(180, 90, { visible: false }), at(-5, 90), at(180, 300)])).toHaveLength(0);
  });
  it('keeps the place it had while that is free', () => {
    expect(layoutLabels([at(180, 90, { last: 1 })], view)[0].place).toBe(1);
  });
});
