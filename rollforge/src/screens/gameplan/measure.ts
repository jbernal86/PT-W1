// Text measuring for SVG labels (SVG cannot wrap text by itself). A hidden 2D canvas does the measuring; results are
// cached, and the cache is dropped when the web fonts finish loading so labels re-wrap with the real metrics.
import { useSyncExternalStore } from 'react';
import { NODE_W, wrapText } from '../../logic/gametree';

const FAMILY = `'Barlow Condensed', 'Arial Narrow', sans-serif`;
export const LABEL_FONT = { css: `600 16px ${FAMILY}`, size: 16, spacing: 0.32 };
export const FAR_FONT = { css: `700 22px ${FAMILY}`, size: 22, spacing: 0.22 };
export const EDGE_FONT = { css: `700 10.5px ${FAMILY}`, size: 10.5, spacing: 1.05 };
export const LABEL_MAX_W = NODE_W - 28;

let ctx: CanvasRenderingContext2D | null | undefined;
let epoch = 0;
const widths = new Map<string, number>();
const wraps = new Map<string, string[]>();
const listeners = new Set<() => void>();

function context(): CanvasRenderingContext2D | null {
  if (ctx === undefined) {
    try { ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d'); } catch { ctx = null; }
    if (typeof document !== 'undefined' && document.fonts) {
      const bump = () => { widths.clear(); wraps.clear(); epoch++; listeners.forEach((l) => l()); };
      document.fonts.ready.then(bump).catch(() => {});
      document.fonts.addEventListener?.('loadingdone', bump);
    }
  }
  return ctx;
}

export function textWidth(text: string, font: { css: string; size: number; spacing: number }): number {
  const key = font.css + '|' + text;
  let w = widths.get(key);
  if (w === undefined) {
    const c = context();
    if (c) { c.font = font.css; w = c.measureText(text).width + text.length * font.spacing; }
    else w = text.length * font.size * 0.42;
    widths.set(key, w);
  }
  return w;
}

/** Node label wrapped to at most two lines of the node box. */
export function labelLines(label: string): string[] {
  let l = wraps.get(label);
  if (!l) { l = wrapText(label || 'Untitled', LABEL_MAX_W, 2, (s) => textWidth(s, LABEL_FONT)); wraps.set(label, l); }
  return l;
}
/** Two big lines for the zoomed-out view (the small print is dropped there). */
export function farLines(label: string): string[] {
  const key = '\u0000far|' + label;
  let l = wraps.get(key);
  if (!l) { l = wrapText(label || 'Untitled', LABEL_MAX_W, 2, (s) => textWidth(s, FAR_FONT)); wraps.set(key, l); }
  return l;
}

/** Re-render when font metrics change. */
export function useFontEpoch(): number {
  return useSyncExternalStore(
    (cb) => { context(); listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => epoch,
    () => 0,
  );
}
