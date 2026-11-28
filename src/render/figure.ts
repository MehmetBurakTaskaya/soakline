import type { Point, Pose } from './gait';

export type ToScreen = (p: Point) => Point;

function limb(ctx: CanvasRenderingContext2D, pts: Point[], toScreen: ToScreen): void {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = toScreen(p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

/** A figure built from rounded strokes: far limbs in a lighter tone so the gait reads at a glance. */
export function drawFigure(
  ctx: CanvasRenderingContext2D,
  p: Pose,
  toScreen: ToScreen,
  scale: number,
  height: number,
  near: string,
  far: string,
): void {
  const limbWidth = Math.max(2, 0.052 * height * scale);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = far;
  ctx.lineWidth = limbWidth;
  limb(ctx, [p.shoulder, p.elbow[1], p.hand[1]], toScreen);
  limb(ctx, [p.hip, p.knee[1], p.foot[1]], toScreen);

  ctx.strokeStyle = near;
  ctx.lineWidth = Math.max(3, 0.1 * height * scale);
  limb(ctx, [p.hip, p.neck], toScreen);

  ctx.fillStyle = near;
  const [hx, hy] = toScreen(p.head);
  ctx.beginPath();
  ctx.arc(hx, hy, p.headRadius * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = limbWidth;
  limb(ctx, [p.hip, p.knee[0], p.foot[0]], toScreen);
  limb(ctx, [p.shoulder, p.elbow[0], p.hand[0]], toScreen);
  ctx.restore();
}
