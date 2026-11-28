import { leanAngle, type Body } from './body';
import { terminalVelocity, waterFraction } from './rain';

/** Everything the closed form needs, in SI units except intensity (mm/h) and drop size (mm). */
export interface Scenario {
  /** Along-path wind in m/s; positive blows the way you run (tailwind). */
  wind: number;
  intensity: number;
  dropSize: number;
  distance: number;
  body: Body;
}

export interface FaceRates {
  top: number;
  front: number;
  back: number;
  bottom: number;
  total: number;
}

/**
 * Water caught per second (m³/s) by each face at a steady speed.
 *
 * In the runner's frame the rain moves at u = (w − v, −v_t). A flat face of length L and width W with outward
 * normal n sweeps φ·W·L·max(0, −u·n) of water per second, where φ is the water fraction of the air.
 */
export function faceRates(scn: Scenario, speed: number): FaceRates {
  const vt = terminalVelocity(scn.dropSize);
  const phi = waterFraction(scn.intensity, vt);
  const lean = leanAngle(scn.body, speed);
  const s = Math.sin(lean);
  const c = Math.cos(lean);
  const ux = scn.wind - speed;
  const uz = -vt;
  const unTop = ux * s + uz * c; // u·n for the top face, n = (sin, cos)
  const unFront = ux * c - uz * s; // u·n for the front face, n = (cos, −sin)
  const k = phi * scn.body.width;
  const top = k * scn.body.depth * Math.max(0, -unTop);
  const bottom = k * scn.body.depth * Math.max(0, unTop);
  const front = k * scn.body.height * Math.max(0, -unFront);
  const back = k * scn.body.height * Math.max(0, unFront);
  return { top, front, back, bottom, total: top + front + back + bottom };
}

/** Water collected over the whole trip, in millilitres, split by face. */
export function tripWater(scn: Scenario, speed: number): FaceRates {
  const r = faceRates(scn, speed);
  const ml = (scn.distance / speed) * 1e6;
  return { top: r.top * ml, front: r.front * ml, back: r.back * ml, bottom: r.bottom * ml, total: r.total * ml };
}

/**
 * The upright closed form, written out for the explainer:
 *   V = I·W·D·(d/v) + (I/v_t)·W·H·|w − v|·(d/v)
 * The first term is rain on your head (it only cares about time outside); the second is rain you walk into.
 */
export function uprightTripWater(scn: Scenario, speed: number): number {
  const vt = terminalVelocity(scn.dropSize);
  const intensity = scn.intensity / 3.6e6;
  const { width: W, height: H, depth: D } = scn.body;
  const time = scn.distance / speed;
  return (intensity * W * D * time + (intensity / vt) * W * H * Math.abs(scn.wind - speed) * time) * 1e6;
}

/**
 * Upright body in a tailwind: running at the wind's own speed is driest once the wind is faster than this.
 * Below it, the head term still dominates and faster stays better.
 */
export function tailwindThreshold(scn: Scenario): number {
  return (terminalVelocity(scn.dropSize) * scn.body.depth) / scn.body.height;
}

export interface CurvePoint {
  speed: number;
  total: number;
  top: number;
  frontBack: number;
}

export function wetnessCurve(scn: Scenario, minSpeed: number, maxSpeed: number, samples: number): CurvePoint[] {
  const out: CurvePoint[] = [];
  for (let i = 0; i < samples; i++) {
    const speed = minSpeed + ((maxSpeed - minSpeed) * i) / (samples - 1);
    const w = tripWater(scn, speed);
    out.push({ speed, total: w.total, top: w.top + w.bottom, frontBack: w.front + w.back });
  }
  return out;
}

export interface Optimum {
  speed: number;
  water: number;
  /** True when the driest speed is inside the range rather than at its fast end. */
  interior: boolean;
}

/**
 * Driest speed in [minSpeed, maxSpeed]. The curve has a kink where the rain switches from your back to your front,
 * so a dense scan finds the right valley and a golden-section pass polishes it.
 */
export function driestSpeed(scn: Scenario, minSpeed: number, maxSpeed: number): Optimum {
  const n = 400;
  let best = 0;
  let bestWater = Infinity;
  const step = (maxSpeed - minSpeed) / n;
  for (let i = 0; i <= n; i++) {
    const w = tripWater(scn, minSpeed + i * step).total;
    if (w < bestWater) {
      bestWater = w;
      best = i;
    }
  }
  let lo = minSpeed + Math.max(0, best - 1) * step;
  let hi = minSpeed + Math.min(n, best + 1) * step;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 60; it++) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (tripWater(scn, a).total < tripWater(scn, b).total) hi = b;
    else lo = a;
  }
  let speed = (lo + hi) / 2;
  let water = tripWater(scn, speed).total;
  const atEnd = tripWater(scn, maxSpeed).total;
  if (atEnd <= water) {
    speed = maxSpeed;
    water = atEnd;
  }
  return { speed, water, interior: speed < maxSpeed - step };
}
