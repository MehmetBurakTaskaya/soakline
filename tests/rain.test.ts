import { describe, expect, it } from 'vitest';
import { dropDensity, dropVolume, RAIN_PRESETS, terminalVelocity, waterFraction } from '../src/physics';

describe('terminal velocity', () => {
  it('matches the measured curve at familiar sizes', () => {
    expect(terminalVelocity(0.5)).toBeCloseTo(2.02, 1);
    expect(terminalVelocity(2)).toBeCloseTo(6.55, 1);
    expect(terminalVelocity(5)).toBeCloseTo(9.14, 1);
  });

  it('grows with drop size', () => {
    let last = 0;
    for (let d = 0.5; d <= 5; d += 0.1) {
      const v = terminalVelocity(d);
      expect(v).toBeGreaterThan(last);
      last = v;
    }
  });
});

describe('water in the air', () => {
  it('turns back into the intensity when multiplied by the fall speed', () => {
    const vt = terminalVelocity(1.5);
    expect(waterFraction(10, vt) * vt * 3.6e6).toBeCloseTo(10, 10);
  });

  it('counts drops per cubic metre sensibly', () => {
    // 1 mm/h of 1 mm drops is a little over a hundred drops in every cubic metre.
    expect(dropDensity(1, 1)).toBeCloseTo(132.6, 0);
    expect(dropVolume(2)).toBeCloseTo(4.19e-9, 11);
  });

  it('gives heavier presets bigger drops', () => {
    for (let i = 1; i < RAIN_PRESETS.length; i++) {
      expect(RAIN_PRESETS[i]!.intensity).toBeGreaterThan(RAIN_PRESETS[i - 1]!.intensity);
      expect(RAIN_PRESETS[i]!.dropSize).toBeGreaterThan(RAIN_PRESETS[i - 1]!.dropSize);
    }
  });
});
