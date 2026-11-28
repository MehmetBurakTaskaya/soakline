import {
  BINS_SIDE,
  BINS_TOP,
  boxCorners,
  CELL_T,
  CELL_X,
  cellDrops,
  cellKey,
  leanAngle,
  newCellBuffer,
  type Face,
  type FieldSpec,
  type LaneRun,
  type Scenario,
} from '../physics';
import { drawFigure } from './figure';
import { pose, type Point } from './gait';
import { sizeCanvas, type Palette } from './theme';

/** Metres of air shown above the ground. */
export const SKY_M = 2.5;
const GROUND_PX = 22;
/** Where the runner sits across the lane, as a fraction of its width. */
const RUNNER_AT = 0.36;
const ROOF_Z = 2.3;
const ROOF_BACK = 0.3;
const ROOF_LENGTH = 3.4;
const SPLASH_LIFE = 0.35;
const SPLASH_SLOTS = 160;

export interface LaneFrame {
  t: number;
  lane: LaneRun;
  scn: Scenario;
  spec: FieldSpec;
  phase: number;
  palette: Palette;
  showBox: boolean;
  /** Highest water per metre of face across all lanes, so the three heatmaps share one scale. */
  heatMax: number;
  calm: boolean;
}

const buffer = newCellBuffer();

export class LaneView {
  private readonly canvas: HTMLCanvasElement;
  private readonly splash = {
    x: new Float64Array(SPLASH_SLOTS),
    z: new Float64Array(SPLASH_SLOTS),
    vx: new Float64Array(SPLASH_SLOTS),
    vz: new Float64Array(SPLASH_SLOTS),
    born: new Float64Array(SPLASH_SLOTS).fill(-Infinity),
    next: 0,
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  clearSplashes(): void {
    this.splash.born.fill(-Infinity);
  }

  /** Remembers a caught drop as a short-lived splash that travels with the body. */
  addHit(x: number, z: number, face: Face, t: number, toes: number): void {
    const s = this.splash;
    const i = s.next;
    s.next = (i + 1) % SPLASH_SLOTS;
    const out = 0.5 + Math.random() * 0.8;
    const side = (Math.random() - 0.5) * 0.8;
    const [nx, nz] = face === 'front' ? [1, 0] : face === 'back' ? [-1, 0] : face === 'top' ? [0, 1] : [0, -1];
    s.x[i] = x - toes;
    s.z[i] = z;
    s.vx[i] = nx * out + nz * side;
    s.vz[i] = nz * out + Math.abs(nx) * (0.3 + Math.random() * 0.6);
    s.born[i] = t;
  }

  draw(f: LaneFrame): void {
    const { ctx, width, height } = sizeCanvas(this.canvas);
    const pal = f.palette;
    const scale = (height - GROUND_PX) / SKY_M;
    const groundY = height - GROUND_PX;
    const viewM = width / scale;
    const toes = f.lane.position;
    const camX = toes - RUNNER_AT * viewM;
    const X = (x: number) => (x - camX) * scale;
    const Y = (z: number) => groundY - z * scale;
    const toScreen = (p: Point): Point => [X(p[0]), Y(p[1])];
    const d = f.scn.distance;
    const roofFrom = d - ROOF_BACK;
    const roofTo = d + ROOF_LENGTH;

    ctx.clearRect(0, 0, width, height);

    // Ground: wet everywhere except under the shelter.
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, groundY, width, GROUND_PX);
    ctx.fillStyle = pal.dry;
    ctx.fillRect(X(roofFrom), groundY, (roofTo - roofFrom) * scale, GROUND_PX);
    ctx.fillStyle = pal.rule;
    ctx.fillRect(0, groundY, width, 1);

    this.drawTicks(ctx, camX, viewM, X, groundY, pal, d);
    this.drawRain(ctx, f, camX, viewM, scale, X, Y, roofFrom, roofTo);
    this.drawShelter(ctx, X, Y, roofFrom, roofTo, scale, pal);

    const lean = leanAngle(f.scn.body, f.lane.done ? 0 : f.lane.speed);
    const corners = boxCorners(f.scn.body.height, f.scn.body.depth, lean);
    this.drawHeat(ctx, f, corners, toes, X, Y, scale);
    if (f.showBox) this.drawBox(ctx, corners, toes, X, Y, pal);

    const standing = f.lane.done || f.t === 0;
    const p = pose(f.lane.speed, f.phase, f.scn.body.height, f.scn.body.depth, standing ? 0 : lean, toes, standing);
    drawFigure(ctx, p, toScreen, scale, f.scn.body.height, pal.ink, pal.muted);

    if (!f.calm) this.drawSplashes(ctx, f.t, toes, X, Y, pal);
  }

  private drawTicks(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewM: number,
    X: (x: number) => number,
    groundY: number,
    pal: Palette,
    distance: number,
  ): void {
    ctx.fillStyle = pal.faint;
    for (let m = Math.ceil(camX); m <= camX + viewM; m++) {
      const tall = m % 10 === 0 ? 7 : m % 5 === 0 ? 4 : 2;
      ctx.fillRect(Math.round(X(m)), groundY + 1, 1, tall);
    }
    ctx.font = '500 10px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = pal.muted;
    for (let m = Math.ceil(camX / 10) * 10; m <= camX + viewM; m += 10) {
      if (m < 0 || m > distance) continue;
      const label = m === 0 ? 'start' : `${m} m`;
      ctx.fillText(label, X(m) + 3, groundY + 8);
    }
  }

  private drawRain(
    ctx: CanvasRenderingContext2D,
    f: LaneFrame,
    camX: number,
    viewM: number,
    scale: number,
    X: (x: number) => number,
    Y: (z: number) => number,
    roofFrom: number,
    roofTo: number,
  ): void {
    const spec = f.spec;
    const vt = spec.fallSpeed;
    const w = spec.wind;
    const t = f.t;
    const fallTime = SKY_M / vt;
    const drift = w * fallTime;
    const i0 = Math.floor((camX + Math.min(0, drift) - 1) / CELL_X);
    const i1 = Math.floor((camX + viewM + Math.max(0, drift) + 1) / CELL_X);
    const j0 = Math.floor((t - 0.12) / CELL_T);
    const j1 = Math.floor((t + fallTime) / CELL_T);
    // Streaks follow the rain's velocity as the runner sees it: the camera moves with them.
    const camSpeed = f.lane.done || t === 0 ? 0 : f.lane.speed;
    const blur = f.calm ? 0.012 : 0.028;
    const sx = (w - camSpeed) * blur * scale;
    const sz = vt * blur * scale;
    const minLen = 2.5 / Math.max(1e-6, Math.hypot(sx, sz));
    const tx = sx * Math.max(1, minLen);
    const tz = sz * Math.max(1, minLen);
    const caughtMap = f.lane.absorbed;
    const bodyTop = f.scn.body.height + 0.1;

    const light = new Path2D();
    const dark = new Path2D();
    const splashes = new Path2D();
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const n = cellDrops(spec, i, j, buffer);
        if (n === 0) continue;
        const caught = caughtMap?.get(cellKey(i, j));
        for (let k = 0; k < n; k++) {
          const xg = buffer[3 * k]!;
          const tg = buffer[3 * k + 1]!;
          const r = buffer[3 * k + 2]!;
          const age = tg - t;
          if (age < 0) {
            // Just landed: a small splash on the ground, for a fraction of drops.
            if (f.calm || r > 0.3 || age < -0.12 || (xg > roofFrom && xg < roofTo)) continue;
            if (caught !== undefined && caught[k] === 1) continue;
            const life = -age / 0.12;
            const gx = X(xg);
            if (gx < -6 || gx > X(camX + viewM) + 6) continue;
            const half = 1.5 + 4 * life;
            const gy = Y(0);
            splashes.moveTo(gx - half, gy - 1 - 2 * life);
            splashes.lineTo(gx - half * 0.3, gy - 0.5);
            splashes.moveTo(gx + half, gy - 1 - 2 * life);
            splashes.lineTo(gx + half * 0.3, gy - 0.5);
            continue;
          }
          const z = vt * age;
          if (z > SKY_M + 0.2) continue;
          const x = xg - w * age;
          if (z < ROOF_Z && x > roofFrom && x < roofTo) continue;
          if (z < bodyTop && caught !== undefined && caught[k] === 1) continue;
          const px = X(x);
          if (px < -10 || px > X(camX + viewM) + 10) continue;
          const py = Y(z);
          const path = r < 0.5 ? light : dark;
          path.moveTo(px, py);
          path.lineTo(px - tx, py + tz);
        }
      }
    }
    ctx.save();
    ctx.strokeStyle = f.palette.rain;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.28;
    ctx.stroke(light);
    ctx.globalAlpha = 0.6;
    ctx.stroke(dark);
    ctx.globalAlpha = 0.5;
    ctx.stroke(splashes);
    ctx.restore();
  }

  private drawShelter(
    ctx: CanvasRenderingContext2D,
    X: (x: number) => number,
    Y: (z: number) => number,
    from: number,
    to: number,
    scale: number,
    pal: Palette,
  ): void {
    const left = X(from);
    const right = X(to);
    if (right < 0 || left > this.canvas.clientWidth) return;
    ctx.save();
    ctx.fillStyle = pal.ink2;
    const roofH = Math.max(3, 0.07 * scale);
    ctx.fillRect(left, Y(ROOF_Z) - roofH, right - left, roofH);
    const post = Math.max(2, 0.05 * scale);
    ctx.fillRect(X(from + 0.35), Y(ROOF_Z), post, Y(0) - Y(ROOF_Z));
    ctx.fillRect(X(to - 0.3) - post, Y(ROOF_Z), post, Y(0) - Y(ROOF_Z));
    ctx.fillStyle = pal.muted;
    ctx.font = '600 9px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('SHELTER', X(from + 0.35) + post + 5, Y(ROOF_Z) + 4);
    ctx.restore();
  }

  private drawHeat(
    ctx: CanvasRenderingContext2D,
    f: LaneFrame,
    corners: Float64Array,
    toes: number,
    X: (x: number) => number,
    Y: (z: number) => number,
    scale: number,
  ): void {
    if (f.heatMax <= 0) return;
    const bins = f.lane.bins;
    const offset = 4 / scale;
    const corner = (k: number): Point => [toes + corners[2 * k]!, corners[2 * k + 1]!];
    const strip = (a: Point, b: Point, from: number, to: number, value: number, normal: Point, length: number) => {
      if (value <= 0) return;
      const level = Math.min(1, value / (length * f.heatMax));
      const x0 = a[0] + (b[0] - a[0]) * from + normal[0] * offset;
      const z0 = a[1] + (b[1] - a[1]) * from + normal[1] * offset;
      const x1 = a[0] + (b[0] - a[0]) * to + normal[0] * offset;
      const z1 = a[1] + (b[1] - a[1]) * to + normal[1] * offset;
      ctx.globalAlpha = 0.15 + 0.85 * Math.pow(level, 0.7);
      ctx.beginPath();
      ctx.moveTo(X(x0), Y(z0));
      ctx.lineTo(X(x1), Y(z1));
      ctx.stroke();
    };
    const fb = corner(0);
    const ft = corner(1);
    const bt = corner(2);
    const bb = corner(3);
    const s = Math.sin(leanAngle(f.scn.body, f.lane.done ? 0 : f.lane.speed));
    const c = Math.cos(leanAngle(f.scn.body, f.lane.done ? 0 : f.lane.speed));
    const H = f.scn.body.height;
    const D = f.scn.body.depth;
    ctx.save();
    ctx.strokeStyle = f.palette.water;
    ctx.lineWidth = 5;
    ctx.lineCap = 'butt';
    for (let k = 0; k < BINS_SIDE; k++) {
      strip(fb, ft, k / BINS_SIDE, (k + 1) / BINS_SIDE, bins.front[k]!, [c, -s], H / BINS_SIDE);
      strip(bt, bb, 1 - (k + 1) / BINS_SIDE, 1 - k / BINS_SIDE, bins.back[k]!, [-c, s], H / BINS_SIDE);
    }
    for (let k = 0; k < BINS_TOP; k++) {
      strip(ft, bt, k / BINS_TOP, (k + 1) / BINS_TOP, bins.top[k]!, [s, c], D / BINS_TOP);
    }
    ctx.restore();
  }

  private drawBox(
    ctx: CanvasRenderingContext2D,
    corners: Float64Array,
    toes: number,
    X: (x: number) => number,
    Y: (z: number) => number,
    pal: Palette,
  ): void {
    ctx.save();
    ctx.strokeStyle = pal.muted;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const x = X(toes + corners[2 * k]!);
      const y = Y(corners[2 * k + 1]!);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawSplashes(
    ctx: CanvasRenderingContext2D,
    t: number,
    toes: number,
    X: (x: number) => number,
    Y: (z: number) => number,
    pal: Palette,
  ): void {
    const s = this.splash;
    ctx.save();
    ctx.fillStyle = pal.water;
    for (let i = 0; i < SPLASH_SLOTS; i++) {
      const age = t - s.born[i]!;
      if (age < 0 || age > SPLASH_LIFE) continue;
      const x = toes + s.x[i]! + s.vx[i]! * age;
      const z = s.z[i]! + s.vz[i]! * age - 4.9 * age * age;
      if (z < 0) continue;
      ctx.globalAlpha = 0.8 * (1 - age / SPLASH_LIFE);
      ctx.fillRect(X(x) - 1, Y(z) - 1, 2, 2);
    }
    ctx.restore();
  }
}
