import { describe, expect, it } from 'vitest';
import { cadence, pose, solveKnee } from '../src/render/gait';

describe('gait', () => {
  it('steps faster as speed rises', () => {
    let last = 0;
    for (let v = 0.5; v <= 12; v += 0.25) {
      expect(cadence(v)).toBeGreaterThan(last);
      last = cadence(v);
    }
    expect(cadence(1.4)).toBeCloseTo(1.84, 2);
  });

  it('keeps thigh and shin lengths fixed', () => {
    const [knee, foot] = solveKnee([0, 1], [0.3, 0.05], 0.44, 0.45);
    expect(Math.hypot(knee[0], knee[1] - 1)).toBeCloseTo(0.44, 9);
    expect(Math.hypot(foot[0] - knee[0], foot[1] - knee[1])).toBeCloseTo(0.45, 9);
    // Knees bend forward.
    expect(knee[0]).toBeGreaterThan(0.15);
  });

  it('keeps a foot on the ground at every moment of a walk', () => {
    for (let phase = 0; phase < 1; phase += 0.02) {
      const p = pose(1.4, phase, 1.75, 0.25, 0.03, 0, false);
      const lowest = Math.min(p.foot[0][1], p.foot[1][1]);
      expect(lowest).toBeLessThan(0.08);
    }
  });

  it('keeps the head above the hips when sprinting and leaning', () => {
    for (let phase = 0; phase < 1; phase += 0.05) {
      const p = pose(9, phase, 1.8, 0.25, 0.2, 0, false);
      expect(p.head[1]).toBeGreaterThan(p.hip[1] + 0.5);
      expect(p.head[0]).toBeGreaterThan(p.hip[0]);
    }
  });
});
