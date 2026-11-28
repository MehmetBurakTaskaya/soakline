import type { CurvePoint, Optimum, TripResult } from '../physics';
import { sizeCanvas, type Palette } from './theme';

export interface CurveLane {
  label: string;
  short: string;
  speed: number;
  water: number;
}

export interface CurveData {
  points: CurvePoint[];
  lanes: CurveLane[];
  optimum: Optimum;
  wind: number;
  validation: TripResult[];
  minSpeed: number;
  maxSpeed: number;
}

const PAD = { left: 46, right: 16, top: 18, bottom: 32 };

function niceStep(range: number, target: number): number {
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

/** Water against speed, from the closed form, with the lanes as draggable markers. */
export class CurveChart {
  private readonly canvas: HTMLCanvasElement;
  private data: CurveData | null = null;
  private yMax = 1;
  private hoverX: number | null = null;
  private dragging = -1;
  private width = 0;
  private height = 0;
  onChange: () => void = () => {};

  constructor(canvas: HTMLCanvasElement, onDrag: (lane: number, speed: number) => void) {
    this.canvas = canvas;
    canvas.addEventListener('pointerdown', (e) => {
      const lane = this.laneAt(e.offsetX, e.offsetY);
      if (lane < 0) return;
      this.dragging = lane;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      this.hoverX = e.offsetX;
      if (this.dragging >= 0 && this.data) {
        const speed = Math.round(this.xToSpeed(e.offsetX) * 10) / 10;
        onDrag(this.dragging, Math.min(this.data.maxSpeed, Math.max(this.data.minSpeed, speed)));
      }
      canvas.style.cursor = this.dragging >= 0 || this.laneAt(e.offsetX, e.offsetY) >= 0 ? 'ew-resize' : 'crosshair';
      this.onChange();
    });
    const end = () => {
      this.dragging = -1;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => {
      this.hoverX = null;
      this.onChange();
    });
  }

  setData(d: CurveData): void {
    this.data = d;
    // Scale to the lanes, not to the slowest simulated run, which can be several times wetter.
    this.yMax = Math.max(1e-6, ...d.lanes.map((l) => l.water), d.optimum.water) * 1.3;
  }

  private xToSpeed(x: number): number {
    const d = this.data!;
    return d.minSpeed + ((x - PAD.left) / (this.width - PAD.left - PAD.right)) * (d.maxSpeed - d.minSpeed);
  }

  private sx(speed: number): number {
    const d = this.data!;
    return PAD.left + ((speed - d.minSpeed) / (d.maxSpeed - d.minSpeed)) * (this.width - PAD.left - PAD.right);
  }

  private sy(water: number): number {
    return PAD.top + (1 - water / this.yMax) * (this.height - PAD.top - PAD.bottom);
  }

  private laneAt(x: number, y: number): number {
    if (!this.data) return -1;
    let best = -1;
    let bestD = 16;
    this.data.lanes.forEach((l, i) => {
      const d = Math.hypot(this.sx(l.speed) - x, this.sy(Math.min(l.water, this.yMax)) - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  draw(pal: Palette): void {
    const { ctx, width, height } = sizeCanvas(this.canvas);
    this.width = width;
    this.height = height;
    ctx.clearRect(0, 0, width, height);
    const d = this.data;
    if (!d) return;
    const plotBottom = height - PAD.bottom;
    const plotRight = width - PAD.right;

    ctx.font = '400 11px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const step = niceStep(this.yMax, 4);
    ctx.strokeStyle = pal.rule;
    ctx.fillStyle = pal.muted;
    ctx.lineWidth = 1;
    for (let v = 0; v <= this.yMax; v += step) {
      const y = Math.round(this.sy(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(step < 1 ? v.toFixed(1) : v.toFixed(0), PAD.left - 8, y);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let s = Math.ceil(d.minSpeed); s <= d.maxSpeed; s++) {
      const x = Math.round(this.sx(s)) + 0.5;
      ctx.fillRect(x - 0.5, plotBottom, 1, s % 2 === 0 ? 5 : 3);
      if (s % 2 === 0) ctx.fillText(String(s), x, plotBottom + 8);
    }
    ctx.textAlign = 'right';
    ctx.fillText('speed, m/s', plotRight, plotBottom + 19);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('mL', 4, 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top - 6, plotRight - PAD.left, plotBottom - PAD.top + 6);
    ctx.clip();

    if (d.wind > 0 && d.wind <= d.maxSpeed) {
      const x = Math.round(this.sx(d.wind)) + 0.5;
      ctx.strokeStyle = pal.muted;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(x, PAD.top);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = x > width - 90 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`wind ${d.wind.toFixed(1)} m/s`, x + (x > width - 90 ? -4 : 4), PAD.top - 4);
    }

    const line = (pick: (p: CurvePoint) => number, color: string, widthPx: number, dash: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx;
      ctx.setLineDash(dash);
      ctx.beginPath();
      d.points.forEach((p, i) => {
        const x = this.sx(p.speed);
        const y = this.sy(Math.min(pick(p), this.yMax * 2));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    };
    line((p) => p.top, pal.muted, 1.25, [5, 4]);
    line((p) => p.frontBack, pal.muted, 1.5, [1.5, 3]);
    line((p) => p.total, pal.ink, 2.25, []);

    // Simulated runs, with two-sigma bars.
    ctx.strokeStyle = pal.water;
    ctx.lineWidth = 1.5;
    for (const r of d.validation) {
      const x = this.sx(r.speed);
      const y = this.sy(r.sim);
      const e = (2 * r.sigma * (plotBottom - PAD.top)) / this.yMax;
      ctx.beginPath();
      ctx.moveTo(x, y - e);
      ctx.lineTo(x, y + e);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.paper;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // The driest pace.
    const ox = this.sx(d.optimum.speed);
    const oy = this.sy(d.optimum.water);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 11px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    const label = `driest · ${d.optimum.speed.toFixed(1)} m/s`;
    const right = ox > width - 120;
    ctx.textAlign = right ? 'right' : 'left';
    // A paper halo keeps the label readable where the curve runs through it.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = pal.paper;
    ctx.lineWidth = 4;
    ctx.strokeText(label, ox + (right ? -9 : 9), oy + 18);
    ctx.fillText(label, ox + (right ? -9 : 9), oy + 18);

    // Lane markers; the driest of the three gets the accent ring.
    const driest = d.lanes.reduce((a, l, i) => (l.water < d.lanes[a]!.water ? i : a), 0);
    ctx.font = '600 10px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    d.lanes.forEach((l, i) => {
      const x = this.sx(l.speed);
      const y = this.sy(Math.min(l.water, this.yMax));
      ctx.beginPath();
      ctx.arc(x, y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.paper;
      ctx.fill();
      ctx.lineWidth = i === driest ? 2.25 : 1.5;
      ctx.strokeStyle = i === driest ? pal.accent : pal.ink;
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.fillText(l.short, x, y + 0.5);
    });

    if (this.hoverX !== null && this.dragging < 0 && this.hoverX > PAD.left && this.hoverX < plotRight) {
      const speed = this.xToSpeed(this.hoverX);
      const nearest = d.points.reduce((a, p) => (Math.abs(p.speed - speed) < Math.abs(a.speed - speed) ? p : a));
      const x = this.sx(nearest.speed);
      ctx.strokeStyle = pal.faint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, PAD.top);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
      const text = `${nearest.speed.toFixed(1)} m/s → ${nearest.total.toFixed(1)} mL`;
      ctx.font = '500 11px "IBM Plex Sans", system-ui, sans-serif';
      const w = ctx.measureText(text).width + 12;
      const bx = Math.min(plotRight - w, Math.max(PAD.left, x + 8));
      ctx.fillStyle = pal.ink;
      ctx.fillRect(bx, plotBottom - 26, w, 20);
      ctx.fillStyle = pal.paper;
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + 6, plotBottom - 15.5);
    }
  }
}
