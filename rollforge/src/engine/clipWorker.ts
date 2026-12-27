/// <reference lib="webworker" />
import { bakeDemo, type BakeOptions } from './motion';
import type { TechniqueDemo } from './demo';

self.onmessage = (e: MessageEvent<{ id: number; demo: TechniqueDemo; o: BakeOptions }>) => {
  const clip = bakeDemo(e.data.demo, e.data.o);
  (self as unknown as Worker).postMessage({ id: e.data.id, clip }, [clip.A.buffer, clip.B.buffer]);
};
