// The body pairs every technique demo is checked with. The app shows both partners at one height (matchBodies), so what differs is
// build and body type: light and heavy partners both ways round, and two very short or two very big athletes.
import { matchBodies } from '../engine/looks';
import { DEFAULT_BODY, type BodyParams } from '../engine/skeleton';

const small: BodyParams = { sex: 'f', height: 1.5, build: -0.7 }, big: BodyParams = { sex: 'm', height: 2.05, build: 0.7 };
const heavy: BodyParams = { ...DEFAULT_BODY, build: 0.7 }, lean: BodyParams = { ...DEFAULT_BODY, build: -0.7 };

export const BODY_PAIRS: [string, BodyParams, BodyParams][] = [
  ['default pair', DEFAULT_BODY, DEFAULT_BODY],
  ['small on big', ...matchBodies(small, big)],
  ['big on small', ...matchBodies(big, small)],
  ['default on small', ...matchBodies(DEFAULT_BODY, small)],
  ['small on default', ...matchBodies(small, DEFAULT_BODY)],
  ['default on big', ...matchBodies(DEFAULT_BODY, big)],
  ['big on default', ...matchBodies(big, DEFAULT_BODY)],
  ['lean on heavy', lean, heavy],
  ['heavy on lean', heavy, lean],
  ['both small', small, small],
  ['both big', big, big],
];
