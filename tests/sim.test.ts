import { describe, expect, it } from 'vitest';
import {
  advanceLane,
  fieldSpec,
  laneResult,
  mulberry32,
  newLane,
  simulateTrip,
  tripWater,
  type Scenario,
} from '../src/physics';
import { scenario, upright } from './helpers';

function sumBins(r: ReturnType<typeof simulateTrip>): number {
  const b = r.bins;
  return ([...b.top, ...b.front, ...b.back].reduce((a, x) => a + x, 0) + b.bottom) * 1e6;
}

describe('particle simulation', () => {
  it('is reproducible from the seed', () => {
    const s = scenario({ wind: -2 });
    expect(simulateTrip(s, 7, 3)).toEqual(simulateTrip(s, 7, 3));
    expect(simulateTrip(s, 7, 3).hits).not.toBe(simulateTrip(s, 8, 3).hits);
  });

  it('does not care how the run is sliced into frames', () => {
    const s = scenario({ wind: 2.5 });
    const whole = simulateTrip(s, 3, 4);
    const spec = fieldSpec(s, 3);
    const lane = newLane(4);
    const rand = mulberry32(99);
    let t = 0;
    while (!lane.done) {
      const dt = 0.002 + rand() * 0.06;
      advanceLane(lane, s, spec, t, t + dt);
      t += dt;
    }
    const sliced = laneResult(lane);
    expect(sliced.hits).toBe(whole.hits);
    expect(sliced.sim).toBeCloseTo(whole.sim, 9);
    expect(sliced.time).toBeCloseTo(whole.time, 9);
  });

  const cases: Array<[string, Scenario, number]> = [
    ['walking, no wind', scenario({ intensity: 4, dropSize: 1.2 }), 1.4],
    ['jogging with a tailwind', scenario({ wind: 3 }), 3],
    ['sprinting into a storm headwind', scenario({ wind: -6, intensity: 60, dropSize: 2.5 }), 7],
    ['drizzle', scenario({ intensity: 0.5, dropSize: 0.5 }), 2],
    ['big drops, few of them', scenario({ intensity: 1, dropSize: 4.5, distance: 120 }), 1.4],
  ];

  it.each(cases)('agrees with the closed form: %s', (_name, s, speed) => {
    const r = simulateTrip(s, 11, speed);
    const formula = tripWater(s, speed).total;
    expect(r.formula).toBeCloseTo(formula, 6);
    expect(r.hits).toBeGreaterThan(50);
    expect(Math.abs(r.sim - formula)).toBeLessThan(4 * r.sigma);
  });

  it('averages onto the closed form over many seeds', () => {
    const s = scenario({ wind: -1.5 });
    let sum = 0;
    let variance = 0;
    const seeds = 12;
    for (let seed = 1; seed <= seeds; seed++) {
      const r = simulateTrip(s, seed, 2.2);
      sum += r.sim;
      variance += r.sigma * r.sigma;
    }
    const mean = sum / seeds;
    expect(Math.abs(mean - tripWater(s, 2.2).total)).toBeLessThan(3 * (Math.sqrt(variance) / seeds));
  });

  it('puts the water where the faces are', () => {
    const calm = simulateTrip(scenario({}, upright), 5, 3);
    expect(sumBins(calm)).toBeCloseTo(calm.sim, 9);
    expect(calm.bins.back.every((x) => x === 0)).toBe(true);

    // Matching a tailwind on an upright body: only the head gets wet.
    const matched = simulateTrip(scenario({ wind: 3 }, upright), 5, 3);
    const sides = [...matched.bins.front, ...matched.bins.back].reduce((a, x) => a + x, 0);
    expect(sides * 1e6).toBeLessThan(0.01 * matched.sim);
  });

  it('counts the same whether or not caught drops are remembered', () => {
    const s = scenario({ wind: -3 });
    const spec = fieldSpec(s, 2);
    const tracked = newLane(5, true);
    const untracked = newLane(5, false);
    for (let t = 0; !tracked.done; t += 1 / 60) {
      advanceLane(tracked, s, spec, t, t + 1 / 60);
      advanceLane(untracked, s, spec, t, t + 1 / 60);
    }
    expect(tracked.hits).toBe(untracked.hits);
  });

  it('keeps counting sensibly when the wind changes mid-run', () => {
    const s = scenario({ wind: -4 });
    let spec = fieldSpec(s, 4);
    const lane = newLane(2);
    let t = 0;
    let scn = s;
    while (!lane.done) {
      if (t > 8 && scn.wind < 0) {
        scn = { ...s, wind: 3 };
        spec = fieldSpec(scn, 4);
      }
      advanceLane(lane, scn, spec, t, t + 1 / 60);
      t += 1 / 60;
    }
    const r = laneResult(lane);
    expect(Math.abs(r.sim - r.formula) / r.formula).toBeLessThan(0.03);
  });
});
