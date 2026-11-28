/**
 * The body is a box seen side-on: height H, depth D along the direction of travel, width W into the screen.
 * Wind only blows along the path, so nothing reaches the sides and the 2D outline is the whole story.
 *
 * Coordinates: x forward, z up, origin at the front-bottom corner (the toes), which is also the pivot for the lean.
 * Pivoting there keeps every corner at or above the ground for any forward lean.
 */

export interface Body {
  height: number;
  width: number;
  depth: number;
  /** Forward lean in degrees per m/s of running speed. */
  leanPerSpeed: number;
}

export const MAX_LEAN_DEG = 20;

export type Face = 'front' | 'top' | 'back' | 'bottom';

/** Faces in the order of the polygon edges below. */
export const FACES: readonly Face[] = ['front', 'top', 'back', 'bottom'];

/** Lean angle in radians at a given speed. */
export function leanAngle(body: Body, speed: number): number {
  const deg = Math.min(MAX_LEAN_DEG, Math.max(0, body.leanPerSpeed * Math.abs(speed)));
  return (deg * Math.PI) / 180;
}

/**
 * Corners counter-clockwise: front-bottom, front-top, back-top, back-bottom, as [x0, z0, x1, z1, ...].
 * Edge k runs from corner k to corner k+1 and belongs to FACES[k].
 */
export function boxCorners(height: number, depth: number, lean: number): Float64Array {
  const s = Math.sin(lean);
  const c = Math.cos(lean);
  return new Float64Array([
    0,
    0,
    height * s,
    height * c,
    -depth * c + height * s,
    depth * s + height * c,
    -depth * c,
    depth * s,
  ]);
}

export interface Bounds {
  minX: number;
  maxX: number;
  maxZ: number;
}

export function cornerBounds(corners: Float64Array): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let k = 0; k < 8; k += 2) {
    const x = corners[k]!;
    const z = corners[k + 1]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, maxZ };
}

export interface Entry {
  /** Line parameter (here: time) at which the line enters the polygon. */
  t: number;
  /** Index into FACES of the edge it enters through. */
  edge: number;
  /** Position along that edge, 0 at its start corner and 1 at its end corner. */
  along: number;
}

/**
 * Where the line p + t·d first enters the convex polygon (Cyrus–Beck clipping), or null if it misses.
 * The polygon is the box in its own frame, so p and d are relative to the toes.
 */
export function lineEntry(corners: Float64Array, px: number, pz: number, dx: number, dz: number): Entry | null {
  let tEnter = -Infinity;
  let tExit = Infinity;
  let edge = -1;
  for (let k = 0; k < 4; k++) {
    const ax = corners[2 * k]!;
    const az = corners[2 * k + 1]!;
    const bx = corners[(2 * k + 2) % 8]!;
    const bz = corners[(2 * k + 3) % 8]!;
    // Outward normal of a counter-clockwise edge (ex, ez) is (ez, -ex).
    const nx = bz - az;
    const nz = -(bx - ax);
    const num = nx * (px - ax) + nz * (pz - az);
    const den = nx * dx + nz * dz;
    if (den === 0) {
      if (num > 0) return null;
      continue;
    }
    const t = -num / den;
    if (den < 0) {
      if (t > tEnter) {
        tEnter = t;
        edge = k;
      }
    } else if (t < tExit) {
      tExit = t;
    }
    if (tEnter > tExit) return null;
  }
  if (edge < 0) return null;
  const ax = corners[2 * edge]!;
  const az = corners[2 * edge + 1]!;
  const ex = corners[(2 * edge + 2) % 8]! - ax;
  const ez = corners[(2 * edge + 3) % 8]! - az;
  const hx = px + tEnter * dx - ax;
  const hz = pz + tEnter * dz - az;
  const along = Math.min(1, Math.max(0, (hx * ex + hz * ez) / (ex * ex + ez * ez)));
  return { t: tEnter, edge, along };
}
