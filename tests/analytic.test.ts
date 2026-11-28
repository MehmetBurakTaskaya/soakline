import { describe, expect, it } from 'vitest';
import {
  driestSpeed,
  faceRates,
  leanAngle,
  tailwindThreshold,
  terminalVelocity,
  tripWater,
  uprightTripWater,
} from '../src/physics';
import { scenario, speeds, upright } from './helpers';

describe('closed form', () => {
  it('matches the written-out upright formula', () => {
    for (const wind of [-6, -1, 0, 2, 5]) {
      for (const v of [0.8, 1.4, 3, 7, 11]) {
        const s = scenario({ wind }, upright);
        expect(tripWater(s, v).total).toBeCloseTo(uprightTripWater(s, v), 9);
      }
    }
  });

  it('puts the same water on your head whatever the drop size', () => {
    // Head water is intensity × head area × time; drop size only changes what you run into.
    const a = tripWater(scenario({ dropSize: 0.6 }, upright), 2).top;
    const b = tripWater(scenario({ dropSize: 4.5 }, upright), 2).top;
    expect(a).toBeCloseTo(b, 9);
  });

  it('scales with intensity and distance, and width cancels out of every comparison', () => {
    const base = scenario({ wind: -2 });
    const v = 3;
    expect(tripWater({ ...base, intensity: base.intensity * 3 }, v).total).toBeCloseTo(3 * tripWater(base, v).total, 9);
    expect(tripWater({ ...base, distance: base.distance * 2 }, v).total).toBeCloseTo(2 * tripWater(base, v).total, 9);
    const wide = { ...base, body: { ...base.body, width: base.body.width * 1.7 } };
    expect(tripWater(wide, 7).total / tripWater(wide, 1.4).total).toBeCloseTo(
      tripWater(base, 7).total / tripWater(base, 1.4).total,
      12,
    );
  });
});

describe('who stays driest', () => {
  const all = speeds(0.5, 12, 0.05);

  function strictlyDecreasing(values: number[]): boolean {
    return values.every((x, i) => i === 0 || x < values[i - 1]!);
  }

  it('with no wind, faster is always drier (upright or leaning)', () => {
    for (const dropSize of [0.5, 2, 5]) {
      expect(strictlyDecreasing(all.map((v) => tripWater(scenario({ dropSize }, upright), v).total))).toBe(true);
      expect(strictlyDecreasing(all.map((v) => tripWater(scenario({ dropSize }), v).total))).toBe(true);
    }
  });

  it('into a headwind, faster is always drier', () => {
    for (const wind of [-0.5, -3, -10]) {
      expect(strictlyDecreasing(all.map((v) => tripWater(scenario({ wind }), v).total))).toBe(true);
    }
  });

  it('with a tailwind above the threshold, the driest pace is the wind speed (upright body)', () => {
    for (const wind of [1.5, 3, 6]) {
      const s = scenario({ wind }, upright);
      expect(wind).toBeGreaterThan(tailwindThreshold(s));
      const best = driestSpeed(s, 0.5, 12);
      expect(best.interior).toBe(true);
      expect(best.speed).toBeCloseTo(wind, 2);
      // At the wind's speed the rain falls straight down on you: nothing on the chest or the back.
      const there = tripWater(s, wind);
      expect(there.front + there.back).toBeCloseTo(0, 9);
      // ...and going faster makes you wetter.
      expect(tripWater(s, wind + 2).total).toBeGreaterThan(there.total);
    }
  });

  it('with a tailwind below the threshold, the head still wins and faster stays better', () => {
    const calm = scenario({ wind: 0 }, upright);
    const wind = 0.6 * tailwindThreshold(calm);
    const best = driestSpeed(scenario({ wind }, upright), 0.5, 12);
    expect(best.interior).toBe(false);
    expect(best.speed).toBe(12);
  });

  it('when leaning, the driest pace is a little faster than the wind: rain then runs parallel to the body', () => {
    const wind = 3;
    const s = scenario({ wind });
    const vt = terminalVelocity(s.dropSize);
    // Solve v = w + v_t·tan(lean(v)) by iteration; that is where the rain falls along the spine.
    let parallel = wind;
    for (let i = 0; i < 50; i++) parallel = wind + vt * Math.tan(leanAngle(s.body, parallel));
    const best = driestSpeed(s, 0.5, 12);
    expect(best.speed).toBeGreaterThan(wind + 0.2);
    expect(best.speed).toBeCloseTo(parallel, 2);
    const r = faceRates(s, best.speed);
    expect((r.front + r.back) / r.total).toBeLessThan(1e-3);
  });
});
