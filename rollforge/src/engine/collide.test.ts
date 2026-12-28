import { describe, expect, it } from 'vitest';
import { newCapsules, overUnder } from './collide';

// an upper arm lying level along x, 0.2 m up
const arm = { ...newCapsules()[0] };
arm.a.set(-0.15, 0.2, 0);
arm.b.set(0.15, 0.2, 0);

describe('overUnder: does a line pass below a limb', () => {
  it('is the height above the limb where the two cross seen from above', () => {
    expect(overUnder(0, 0.1, -0.2, 0, 0.1, 0.2, arm)).toBeCloseTo(-0.1); // below
    expect(overUnder(0, 0.3, -0.2, 0, 0.3, 0.2, arm)).toBeCloseTo(0.1); // over
    expect(overUnder(0, 0.0, -0.2, 0, 0.2, 0.2, arm)).toBeCloseTo(-0.1); // rising: taken at the crossing
  });

  it('is not "under" when the line stays beside the limb, however low it is', () => {
    expect(overUnder(0.3, 0.0, -0.2, 0.3, 0.0, 0.2, arm)).toBeCloseTo(0.15); // past its end
    expect(overUnder(0, 0.0, -0.3, 0, 0.0, -0.1, arm)).toBeCloseTo(0.1); // stops 10 cm short of it
    expect(overUnder(0, 0.0, -0.3, 0, 0.0, -0.03, arm)).toBeCloseTo(-0.2); // stops 3 cm short, inside the arm's width: still under it
  });
});
