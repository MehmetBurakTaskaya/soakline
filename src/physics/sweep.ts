import { tripWater, type Scenario } from './analytic';
import { MAX_DROP_MM, MIN_DROP_MM } from './rain';

export const SWEEP_WIND = { min: -10, max: 10, step: 0.5 };
// Same step as the drop-size slider, so a found case is exactly what the slider shows.
export const SWEEP_DROP = { min: MIN_DROP_MM, max: MAX_DROP_MM, step: 0.1 };

export interface SweepPoint {
  wind: number;
  dropSize: number;
  /** 1 − (fastest lane's water / slowest lane's water). Positive: running pays. */
  saving: number;
}

export interface SweepResult {
  winds: number[];
  drops: number[];
  /** saving[iDrop * winds.length + iWind] */
  saving: Float64Array;
  best: SweepPoint;
  worst: SweepPoint;
}

function range(r: { min: number; max: number; step: number }): number[] {
  const out: number[] = [];
  const n = Math.round((r.max - r.min) / r.step);
  for (let i = 0; i <= n; i++) out.push(Math.round((r.min + i * r.step) * 1000) / 1000);
  return out;
}

/**
 * Who wins depends only on wind, drop size, body and speeds. Rain intensity and distance multiply every lane by the
 * same factor, so they are left as they are and the search runs over the two that matter.
 */
export function sweepWindAndDrop(scn: Scenario, speeds: readonly number[]): SweepResult {
  const slow = Math.min(...speeds);
  const fast = Math.max(...speeds);
  const winds = range(SWEEP_WIND);
  const drops = range(SWEEP_DROP);
  const saving = new Float64Array(winds.length * drops.length);
  let best: SweepPoint = { wind: 0, dropSize: scn.dropSize, saving: -Infinity };
  let worst: SweepPoint = { wind: 0, dropSize: scn.dropSize, saving: Infinity };
  drops.forEach((dropSize, a) => {
    winds.forEach((wind, b) => {
      const s = { ...scn, wind, dropSize };
      const value = 1 - tripWater(s, fast).total / tripWater(s, slow).total;
      saving[a * winds.length + b] = value;
      if (value > best.saving) best = { wind, dropSize, saving: value };
      if (value < worst.saving) worst = { wind, dropSize, saving: value };
    });
  });
  return { winds, drops, saving, best, worst };
}
