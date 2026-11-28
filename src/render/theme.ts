export interface Palette {
  paper: string;
  ink: string;
  ink2: string;
  muted: string;
  faint: string;
  rule: string;
  rain: string;
  water: string;
  accent: string;
  ground: string;
  dry: string;
}

/** Canvas colours come from the same CSS custom properties as the page, so both themes stay in step. */
export function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    paper: v('--paper'),
    ink: v('--ink'),
    ink2: v('--ink-2'),
    muted: v('--muted'),
    faint: v('--faint'),
    rule: v('--rule'),
    rain: v('--rain'),
    water: v('--water'),
    accent: v('--accent'),
    ground: v('--ground'),
    dry: v('--dry'),
  };
}

export function sizeCanvas(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
} {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height, dpr };
}
