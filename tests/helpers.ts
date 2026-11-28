import type { Scenario } from '../src/physics';

export const ADULT = { height: 1.75, width: 0.45, depth: 0.25, leanPerSpeed: 1.2 };

export function scenario(overrides: Partial<Scenario> = {}, body: Partial<Scenario['body']> = {}): Scenario {
  return {
    wind: 0,
    intensity: 20,
    dropSize: 2,
    distance: 50,
    ...overrides,
    body: { ...ADULT, ...overrides.body, ...body },
  };
}

export const upright = { leanPerSpeed: 0 };

export function speeds(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(v);
  return out;
}
