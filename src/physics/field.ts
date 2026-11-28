import { dropDensity, MAX_TERMINAL_VELOCITY, terminalVelocity, waterFraction } from './rain';
import type { Scenario } from './analytic';
import { hash3, mulberry32 } from './rng';

/**
 * The rain field is defined by where and when each drop would reach the ground: (x_g, t_g). A drop then sits at
 *   x = x_g − w·(t_g − t),  z = v_t·(t_g − t)   for t ≤ t_g.
 * Drops are drawn per (x_g, t_g) cell from a hash of the seed and the cell index, so the field is the same for every
 * lane, every frame rate and every replay, and only the cells near what we look at are ever generated.
 *
 * Each cell holds a fixed list of candidates; candidate k is kept when k + r_k < (expected drops in the cell).
 * Turning the rain up only appends drops to that list, so the field changes smoothly while a slider moves.
 */

export const CELL_X = 1;
export const CELL_T = 0.2;

/** Parcels per m² of the side-on plane at most; keeps a storm drawable at 60 fps. */
export const MAX_PARCEL_DENSITY = 180;

export const CANDIDATES_PER_CELL = Math.ceil(MAX_PARCEL_DENSITY * MAX_TERMINAL_VELOCITY * CELL_X * CELL_T);

/** How many parcels per m² to show: heavier rain looks denser, but not linearly so. */
export function visualDensity(intensity: number): number {
  return Math.min(MAX_PARCEL_DENSITY, Math.max(12, 28 * Math.sqrt(intensity)));
}

export interface FieldSpec {
  seed: number;
  wind: number;
  fallSpeed: number;
  /** Parcels per m² of the side-on plane. */
  density: number;
  /** Water carried by one parcel, m³. With few big drops a parcel is exactly one drop. */
  parcelVolume: number;
  /** Real drops represented by one parcel. */
  dropsPerParcel: number;
  /** Expected parcels landing per cell. */
  perCell: number;
}

/**
 * A parcel stands for a column of rain as wide as the body. Real drops per m² of that slab is n·W; when that is more
 * than we can draw, each streak carries several drops' worth of water instead.
 */
export function fieldSpec(scn: Scenario, seed: number): FieldSpec {
  const fallSpeed = terminalVelocity(scn.dropSize);
  const realPerArea = dropDensity(scn.intensity, scn.dropSize) * scn.body.width;
  const density = Math.min(visualDensity(scn.intensity), realPerArea);
  const parcelVolume = (waterFraction(scn.intensity, fallSpeed) * scn.body.width) / density;
  return {
    seed: seed >>> 0,
    wind: scn.wind,
    fallSpeed,
    density,
    parcelVolume,
    dropsPerParcel: realPerArea / density,
    perCell: density * fallSpeed * CELL_X * CELL_T,
  };
}

export function cellKey(i: number, j: number): number {
  return j * 2097152 + (i + 1048576);
}

export function cellRow(key: number): number {
  return Math.floor(key / 2097152);
}

/**
 * Writes the kept drops of cell (i, j) into `out` as triples (x_g, t_g, r) and returns how many there are.
 * r is a per-drop random number in [0, 1) the renderer can use for variety.
 */
export function cellDrops(spec: FieldSpec, i: number, j: number, out: Float64Array): number {
  const rand = mulberry32(hash3(spec.seed, i, j));
  const limit = spec.perCell;
  let n = 0;
  for (let k = 0; k < CANDIDATES_PER_CELL && k < limit; k++) {
    const xo = rand();
    const to = rand();
    const r = rand();
    if (k + r >= limit) break;
    out[3 * n] = (i + xo) * CELL_X;
    out[3 * n + 1] = (j + to) * CELL_T;
    out[3 * n + 2] = r;
    n++;
  }
  return n;
}

export function newCellBuffer(): Float64Array {
  return new Float64Array(CANDIDATES_PER_CELL * 3);
}
