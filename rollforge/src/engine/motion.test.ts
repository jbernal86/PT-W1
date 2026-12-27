import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { hipRotation } from './motion';

const I = new Quaternion();
/** hip rotation in degrees for a left thigh direction and shin direction; also checks the right side mirrors it */
function rot(d: [number, number, number], s: [number, number, number]) {
  const one = (m: number) => {
    const D = new Vector3(m * d[0], d[1], d[2]).normalize(), S = new Vector3(m * s[0], s[1], s[2]);
    // hinge = thigh x shin, as the knee folds the shin back
    const h = new Vector3().crossVectors(D, S).normalize();
    return Math.round((hipRotation(I, D, h, m > 0 ? 'L' : 'R') * 180) / Math.PI) + 0; // + 0 turns -0 into 0
  };
  expect(one(-1)).toBe(one(1));
  return one(1);
}

describe('hipRotation', () => {
  it('is zero where the knee folds straight', () => {
    expect(rot([0, -1, 0], [0, -0.5, -0.7])).toBe(0); // standing, heel to seat
    expect(rot([0, 0, 1], [0, -1, 0])).toBe(0); // on a chair
    expect(rot([0.7, 0, 0.7], [0, -1, 0])).toBe(0); // on a chair, knees apart
  });
  it('is external cross-legged and internal in a W sit', () => {
    expect(rot([0.7, 0, 0.7], [-1, -0.2, 0])).toBeGreaterThan(45);
    expect(rot([0.3, 0, 1], [1, 0, -0.6])).toBeLessThan(-45);
  });
});
