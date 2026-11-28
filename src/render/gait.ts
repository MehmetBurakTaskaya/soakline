/**
 * A procedural walk/run cycle. Feet follow a stance-and-swing path along the ground and the knees are solved with
 * two-bone IK, so a planted foot stays (nearly) planted while the ground scrolls past at the runner's speed.
 */

export const WALK_RUN_SPEED = 2;

/** Steps per second. Roughly what people do: about 1.8 at an easy walk, a little over 3 at a sprint. */
export function cadence(speed: number): number {
  return speed < WALK_RUN_SPEED ? 1 + 0.6 * speed : 2.45 + 0.11 * speed;
}

export type Point = [number, number];

export interface Pose {
  hip: Point;
  neck: Point;
  head: Point;
  headRadius: number;
  shoulder: Point;
  /** [near, far] */
  knee: [Point, Point];
  foot: [Point, Point];
  elbow: [Point, Point];
  hand: [Point, Point];
}

// Proportions as fractions of height.
const HIP = 0.53;
const THIGH = 0.25;
const SHIN = 0.255;
const ANKLE = 0.04;
const SHOULDER = 0.81;
const NECK = 0.855;
const HEAD = 0.928;
const HEAD_R = 0.067;
const UPPER_ARM = 0.17;
const FOREARM = 0.155;

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function ease(q: number): number {
  return (1 - Math.cos(Math.PI * q)) / 2;
}

/** Knee position for a leg from hip to foot, bending forward. Returns the knee and the reachable foot. */
export function solveKnee(hip: Point, foot: Point, thigh: number, shin: number): [Point, Point] {
  let dx = foot[0] - hip[0];
  let dz = foot[1] - hip[1];
  let d = Math.hypot(dx, dz);
  const reach = (thigh + shin) * 0.999;
  if (d > reach) {
    dx *= reach / d;
    dz *= reach / d;
    d = reach;
  }
  d = Math.max(d, Math.abs(thigh - shin) + 1e-6);
  const ux = dx / d;
  const uz = dz / d;
  const along = (thigh * thigh - shin * shin + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, thigh * thigh - along * along));
  // Of the two perpendiculars, the knee takes the one pointing forward.
  let nx = -uz;
  let nz = ux;
  if (nx < 0) {
    nx = -nx;
    nz = -nz;
  }
  return [
    [hip[0] + ux * along + nx * h, hip[1] + uz * along + nz * h],
    [hip[0] + dx, hip[1] + dz],
  ];
}

/**
 * Pose in world metres. `toes` is the front-bottom corner of the physics box, `phase` counts strides (0..1 is one
 * full cycle, both feet). The upper body leans with the box; the legs reach down to the real ground.
 */
export function pose(
  speed: number,
  phase: number,
  height: number,
  depth: number,
  lean: number,
  toes: number,
  standing: boolean,
): Pose {
  const H = height;
  const s = Math.sin(lean);
  const c = Math.cos(lean);
  const at = (bx: number, bz: number): Point => [toes + bx * c + bz * s, -bx * s + bz * c];
  const running = !standing && speed >= WALK_RUN_SPEED;
  const k = clamp01((speed - WALK_RUN_SPEED) / 6);
  const leg = (THIGH + SHIN) * H;
  const strides = cadence(speed) / 2;
  const duty = running ? 0.42 - 0.16 * k : 0.6;
  // Ground covered while one foot is down, capped where the leg would have to over-stretch.
  const stance = standing
    ? 0
    : Math.min((speed * duty) / strides, 2 * leg * Math.sin((running ? 30 : 26) * (Math.PI / 180)));
  const lowest = ANKLE * H + Math.sqrt(Math.max(0, (0.99 * leg) ** 2 - (stance / 2) ** 2));
  const standHip = HIP * H * (running ? 0.96 : 1);
  let drop: number;
  if (standing) drop = 0.01 * H;
  else if (running) drop = 0.03 * H * ((1 + Math.cos(4 * Math.PI * (phase - duty / 2))) / 2) + 0.01 * H;
  else drop = Math.max(0, standHip - lowest) * ((1 + Math.cos(4 * Math.PI * phase)) / 2);
  const hipZ = Math.min(standHip, standHip - drop);
  const hip = at(-depth / 2, hipZ / c);
  const lift = running ? (0.08 + 0.14 * k) * H : 0.06 * H;

  const knee: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];
  const foot: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];
  const elbow: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];
  const hand: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];

  const shoulder = at(-depth / 2, hipZ / c + (SHOULDER - HIP) * H);
  const armSwing = standing ? 0.05 : running ? Math.min(0.95, 0.55 + 0.05 * speed) : 0.3 + 0.1 * speed;
  const elbowBend = standing ? 0.15 : running ? 1.45 : 0.35;

  for (let side = 0; side < 2; side++) {
    const p = (((phase + side * 0.5) % 1) + 1) % 1;
    let fx: number;
    let fz: number;
    if (standing) {
      fx = (side === 0 ? 0.04 : -0.05) * H;
      fz = ANKLE * H;
    } else if (p < duty) {
      fx = stance / 2 - stance * (p / duty);
      fz = ANKLE * H;
    } else {
      const q = (p - duty) / (1 - duty);
      fx = -stance / 2 + stance * ease(q);
      fz = ANKLE * H + lift * Math.pow(Math.sin(Math.PI * q), running ? 0.8 : 1);
    }
    const [kn, ft] = solveKnee(hip, [hip[0] + fx, fz], THIGH * H, SHIN * H);
    knee[side] = kn;
    foot[side] = ft;

    // Arms swing against the leg on the same side.
    const a = -armSwing * Math.cos(2 * Math.PI * p);
    const ux = Math.sin(a);
    const uz = -Math.cos(a);
    const e: Point = [
      shoulder[0] + (ux * c + uz * s) * UPPER_ARM * H,
      shoulder[1] + (-ux * s + uz * c) * UPPER_ARM * H,
    ];
    const b = a + elbowBend;
    const vx = Math.sin(b);
    const vz = -Math.cos(b);
    elbow[side] = e;
    hand[side] = [e[0] + (vx * c + vz * s) * FOREARM * H, e[1] + (-vx * s + vz * c) * FOREARM * H];
  }

  return {
    hip,
    neck: at(-depth / 2, hipZ / c + (NECK - HIP) * H),
    head: at(-depth / 2 + 0.02 * H, hipZ / c + (HEAD - HIP) * H),
    headRadius: HEAD_R * H,
    shoulder,
    knee,
    foot,
    elbow,
    hand,
  };
}
