import { faceRates, type Scenario } from './analytic';
import { boxCorners, cornerBounds, FACES, leanAngle, lineEntry, type Face } from './body';
import {
  CELL_T,
  CELL_X,
  CANDIDATES_PER_CELL,
  cellDrops,
  cellKey,
  cellRow,
  fieldSpec,
  newCellBuffer,
  type FieldSpec,
} from './field';

export const BINS_TOP = 6;
export const BINS_SIDE = 16;

export interface HeatBins {
  /** From the front edge of the head backwards. */
  top: Float64Array;
  /** From the feet up. */
  front: Float64Array;
  /** From the feet up. */
  back: Float64Array;
  bottom: number;
}

export interface LaneRun {
  speed: number;
  /** Position of the toes along the path, m. */
  position: number;
  done: boolean;
  finishTime: number;
  /** Water counted from simulated parcels, m³. */
  simWater: number;
  /** Sum of squared parcel volumes: the Poisson variance of simWater. */
  simVariance: number;
  hits: number;
  /** The closed form integrated over the same history, m³. Equals the trip formula when nothing changes mid-run. */
  formulaWater: number;
  bins: HeatBins;
  /** Parcels already caught, per cell, so they are not drawn or counted again. Null when not needed. */
  absorbed: Map<number, Uint8Array> | null;
}

export function newLane(speed: number, trackAbsorbed = true): LaneRun {
  return {
    speed,
    position: 0,
    done: false,
    finishTime: NaN,
    simWater: 0,
    simVariance: 0,
    hits: 0,
    formulaWater: 0,
    bins: {
      top: new Float64Array(BINS_TOP),
      front: new Float64Array(BINS_SIDE),
      back: new Float64Array(BINS_SIDE),
      bottom: 0,
    },
    absorbed: trackAbsorbed ? new Map() : null,
  };
}

export function isAbsorbed(lane: LaneRun, key: number, index: number): boolean {
  const set = lane.absorbed?.get(key);
  return set !== undefined && set[index] === 1;
}

export type HitListener = (x: number, z: number, face: Face, t: number) => void;

const scratch = newCellBuffer();

/**
 * Moves a lane from t0 to t1 and counts every parcel whose path enters the box in that window.
 *
 * In the runner's frame a parcel moves in a straight line, so its entry time is solved exactly instead of being
 * found by stepping. Counting entries with t0 ≤ t < t1 partitions time, which makes the result independent of how
 * the run is sliced into frames.
 */
export function advanceLane(
  lane: LaneRun,
  scn: Scenario,
  spec: FieldSpec,
  t0: number,
  t1: number,
  onHit?: HitListener,
): void {
  if (lane.done || t1 <= t0) return;
  const v = lane.speed;
  const tEnd = t0 + Math.max(0, scn.distance - lane.position) / v;
  const tb = Math.min(t1, tEnd);
  if (tb > t0) {
    const lean = leanAngle(scn.body, v);
    const corners = boxCorners(scn.body.height, scn.body.depth, lean);
    const bounds = cornerBounds(corners);
    const vt = spec.fallSpeed;
    const w = spec.wind;
    const fall = bounds.maxZ / vt;
    const xgMin = lane.position + bounds.minX + Math.min(0, w * fall);
    const xgMax = lane.position + v * (tb - t0) + bounds.maxX + Math.max(0, w * fall);
    const i0 = Math.floor(xgMin / CELL_X);
    const i1 = Math.floor(xgMax / CELL_X);
    const j0 = Math.floor(t0 / CELL_T);
    const j1 = Math.floor((tb + fall) / CELL_T);
    const dx = w - v;
    const dz = -vt;
    const shift = -lane.position + v * t0;
    const parcel = spec.parcelVolume;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const n = cellDrops(spec, i, j, scratch);
        if (n === 0) continue;
        const key = cellKey(i, j);
        let caught = lane.absorbed?.get(key);
        for (let k = 0; k < n; k++) {
          if (caught !== undefined && caught[k] === 1) continue;
          const xg = scratch[3 * k]!;
          const tg = scratch[3 * k + 1]!;
          const entry = lineEntry(corners, xg - w * tg + shift, vt * tg, dx, dz);
          if (entry === null || entry.t < t0 || entry.t >= tb) continue;
          lane.simWater += parcel;
          lane.simVariance += parcel * parcel;
          lane.hits++;
          addToBins(lane.bins, FACES[entry.edge]!, entry.along, parcel);
          if (lane.absorbed) {
            if (caught === undefined) {
              caught = new Uint8Array(CANDIDATES_PER_CELL);
              lane.absorbed.set(key, caught);
            }
            caught[k] = 1;
          }
          if (onHit) onHit(xg - w * (tg - entry.t), vt * (tg - entry.t), FACES[entry.edge]!, entry.t);
        }
      }
    }
    lane.formulaWater += faceRates(scn, v).total * (tb - t0);
    lane.position += v * (tb - t0);
  }
  if (tEnd <= t1) {
    lane.done = true;
    lane.position = Math.max(lane.position, scn.distance);
    lane.finishTime = tEnd;
  }
  if (lane.absorbed && lane.absorbed.size > 64) forgetLanded(lane.absorbed, t0);
}

function addToBins(bins: HeatBins, face: Face, along: number, volume: number): void {
  if (face === 'front') bins.front[Math.min(BINS_SIDE - 1, Math.floor(along * BINS_SIDE))]! += volume;
  // The back edge runs from the top corner down, so flip it to read from the feet up.
  else if (face === 'back') bins.back[Math.min(BINS_SIDE - 1, Math.floor((1 - along) * BINS_SIDE))]! += volume;
  else if (face === 'top') bins.top[Math.min(BINS_TOP - 1, Math.floor(along * BINS_TOP))]! += volume;
  else bins.bottom += volume;
}

function forgetLanded(absorbed: Map<number, Uint8Array>, now: number): void {
  for (const key of absorbed.keys()) {
    if ((cellRow(key) + 1) * CELL_T < now - 1) absorbed.delete(key);
  }
}

export interface TripResult {
  speed: number;
  /** mL */
  sim: number;
  /** One standard deviation of the parcel count, mL. */
  sigma: number;
  /** Closed form for the same trip, mL. */
  formula: number;
  hits: number;
  time: number;
  bins: HeatBins;
}

export function laneResult(lane: LaneRun): TripResult {
  return {
    speed: lane.speed,
    sim: lane.simWater * 1e6,
    sigma: Math.sqrt(lane.simVariance) * 1e6,
    formula: lane.formulaWater * 1e6,
    hits: lane.hits,
    time: lane.finishTime,
    bins: lane.bins,
  };
}

/** Runs one whole trip without drawing anything. */
export function simulateTrip(scn: Scenario, seed: number, speed: number): TripResult {
  const spec = fieldSpec(scn, seed);
  const lane = newLane(speed, false);
  let t = 0;
  // Slices only bound the cell window; the count does not depend on their length.
  const slice = Math.max(0.25, 2 / speed);
  while (!lane.done) {
    advanceLane(lane, scn, spec, t, t + slice);
    t += slice;
  }
  return laneResult(lane);
}
