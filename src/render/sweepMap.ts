import type { SweepResult } from '../physics';
import { sizeCanvas, type Palette } from './theme';

const PAD = { left: 30, right: 6, top: 6, bottom: 20 };

/** Saving of the fastest lane over the slowest, over every wind and drop size the sweep tried. */
export class SweepMap {
  private readonly canvas: HTMLCanvasElement;
  private sweep: SweepResult | null = null;
  private current = { wind: 0, dropSize: 2 };

  constructor(canvas: HTMLCanvasElement, onPick: (wind: number, dropSize: number) => void) {
    this.canvas = canvas;
    canvas.addEventListener('click', (e) => {
      const s = this.sweep;
      if (!s) return;
      const { width, height } = canvas.getBoundingClientRect();
      const fx = (e.offsetX - PAD.left) / (width - PAD.left - PAD.right);
      const fy = 1 - (e.offsetY - PAD.top) / (height - PAD.top - PAD.bottom);
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
      const wind = s.winds[Math.min(s.winds.length - 1, Math.floor(fx * s.winds.length))]!;
      const drop = s.drops[Math.min(s.drops.length - 1, Math.floor(fy * s.drops.length))]!;
      onPick(wind, drop);
    });
  }

  setData(sweep: SweepResult, wind: number, dropSize: number): void {
    this.sweep = sweep;
    this.current = { wind, dropSize };
  }

  draw(pal: Palette): void {
    const { ctx, width, height } = sizeCanvas(this.canvas);
    ctx.clearRect(0, 0, width, height);
    const s = this.sweep;
    if (!s) return;
    const nx = s.winds.length;
    const ny = s.drops.length;
    const w = (width - PAD.left - PAD.right) / nx;
    const h = (height - PAD.top - PAD.bottom) / ny;
    for (let a = 0; a < ny; a++) {
      for (let b = 0; b < nx; b++) {
        const v = s.saving[a * nx + b]!;
        ctx.fillStyle = v >= 0 ? pal.water : pal.accent;
        ctx.globalAlpha = 0.08 + 0.85 * Math.pow(Math.min(1, v >= 0 ? v : -v / 1.5), 0.75);
        ctx.fillRect(PAD.left + b * w, PAD.top + (ny - 1 - a) * h, Math.ceil(w), Math.ceil(h));
      }
    }
    ctx.globalAlpha = 1;

    const x = (wind: number) =>
      PAD.left + ((wind - s.winds[0]!) / (s.winds[nx - 1]! - s.winds[0]!)) * (nx - 1) * w + w / 2;
    const y = (drop: number) =>
      PAD.top + (ny - 1 - ((drop - s.drops[0]!) / (s.drops[ny - 1]! - s.drops[0]!)) * (ny - 1)) * h + h / 2;

    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x(0), PAD.top);
    ctx.lineTo(x(0), height - PAD.bottom);
    ctx.stroke();

    ctx.font = '600 10px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    for (const [p, text] of [
      [s.best, 'best'],
      [s.worst, 'worst'],
    ] as const) {
      const px = x(p.wind);
      const py = y(p.dropSize);
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      // Labels sit above their point, with a paper halo so they read on any cell colour.
      const flip = px > width - 44;
      const tx = px + (flip ? -6 : 6);
      const ty = py - 4;
      ctx.textAlign = flip ? 'right' : 'left';
      ctx.strokeStyle = pal.paper;
      ctx.lineWidth = 3;
      ctx.strokeText(text, tx, ty);
      ctx.fillText(text, tx, ty);
    }

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x(this.current.wind), y(this.current.dropSize), 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '400 10px "IBM Plex Sans", system-ui, sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('−10', PAD.left, height - PAD.bottom + 5);
    ctx.textAlign = 'center';
    ctx.fillText('0', x(0), height - PAD.bottom + 5);
    ctx.textAlign = 'right';
    ctx.fillText('+10 m/s', width - PAD.right, height - PAD.bottom + 5);
    ctx.textBaseline = 'middle';
    ctx.fillText('5 mm', PAD.left - 4, PAD.top + h / 2);
    ctx.fillText('0.5', PAD.left - 4, height - PAD.bottom - h / 2);
  }
}
