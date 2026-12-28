import { useCallback, useRef, useState } from 'react';

/**
 * The width of an element in CSS pixels, and the size of small chart text (0.75rem) at the user's own text size.
 * Charts draw at that width instead of stretching a fixed drawing, so their text stays the size it says it is.
 */
export function useWidth(fallback = 320): { ref: (el: HTMLElement | null) => void; width: number; text: number } {
  const [size, setSize] = useState({ width: fallback, text: 12 });
  const seen = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    seen.current?.disconnect();
    if (!el) return;
    const read = () => {
      const width = Math.round(el.clientWidth);
      const text = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.75;
      if (width > 0) setSize((was) => (was.width === width && was.text === text ? was : { width, text }));
    };
    read();
    seen.current = new ResizeObserver(read);
    seen.current.observe(el);
  }, []);
  return { ref, ...size };
}
