import { describe, expect, it } from 'vitest';
import { sweepWindAndDrop } from '../src/physics';
import { scenario } from './helpers';

const lanes = [1.4, 3, 7];

describe('best and worst case sweep', () => {
  const result = sweepWindAndDrop(scenario(), lanes);

  it('finds the extremes of the grid', () => {
    for (const x of result.saving) {
      expect(result.best.saving).toBeGreaterThanOrEqual(x);
      expect(result.worst.saving).toBeLessThanOrEqual(x);
    }
  });

  it('says sprinting pays most in a tailwind as fast as the sprinter, and costs most in one at walking pace', () => {
    // Matching the wind leaves the sprinter only the rain on their head, while the walker is soaked from behind.
    expect(result.best.wind).toBeGreaterThan(5);
    expect(result.best.wind).toBeLessThanOrEqual(7.5);
    expect(result.best.saving).toBeGreaterThan(0.9);
    expect(result.worst.wind).toBeGreaterThan(0.9);
    expect(result.worst.wind).toBeLessThan(2.1);
    expect(result.worst.saving).toBeLessThan(0);
    // Slow, small drops mean more water in the air for the sprinter to run into.
    expect(result.worst.dropSize).toBe(0.5);
  });

  it('ignores rain intensity and distance, which scale every lane alike', () => {
    const other = sweepWindAndDrop(scenario({ intensity: 60, distance: 180 }), lanes);
    other.saving.forEach((x, i) => expect(x).toBeCloseTo(result.saving[i]!, 12));
  });
});
