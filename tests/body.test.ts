import { describe, expect, it } from 'vitest';
import { boxCorners, FACES, leanAngle, lineEntry, MAX_LEAN_DEG } from '../src/physics';

const H = 1.8;
const D = 0.3;

describe('box', () => {
  it('is an upright rectangle with no lean', () => {
    expect(Array.from(boxCorners(H, D, 0))).toEqual([0, 0, 0, H, -D, H, -D, 0]);
  });

  it('never dips below the ground when leaning', () => {
    for (let deg = 0; deg <= MAX_LEAN_DEG; deg += 1) {
      const c = boxCorners(H, D, (deg * Math.PI) / 180);
      for (let k = 1; k < 8; k += 2) expect(c[k]!).toBeGreaterThanOrEqual(0);
    }
  });

  it('leans more with speed, up to a limit', () => {
    const body = { height: H, width: 0.4, depth: D, leanPerSpeed: 2 };
    expect(leanAngle(body, 1)).toBeLessThan(leanAngle(body, 3));
    expect(leanAngle(body, 100)).toBeCloseTo((MAX_LEAN_DEG * Math.PI) / 180, 12);
  });
});

describe('line entry', () => {
  const box = boxCorners(H, D, 0);

  it('catches rain falling straight onto the head', () => {
    const hit = lineEntry(box, -0.1, 5, 0, -1);
    expect(hit).not.toBeNull();
    expect(FACES[hit!.edge]).toBe('top');
    expect(hit!.t).toBeCloseTo(5 - H, 12);
    // The top edge runs from the front corner backwards: 0.1 m behind the toes is a third of the way.
    expect(hit!.along).toBeCloseTo(1 / 3, 12);
  });

  it('catches rain blowing into the chest', () => {
    const hit = lineEntry(box, 2, 1.2, -1, 0);
    expect(FACES[hit!.edge]).toBe('front');
    expect(hit!.t).toBeCloseTo(2, 12);
    expect(hit!.along).toBeCloseTo(1.2 / H, 12);
  });

  it('catches rain blown onto the back', () => {
    const hit = lineEntry(box, -2, 0.5, 1, 0);
    expect(FACES[hit!.edge]).toBe('back');
    expect(hit!.t).toBeCloseTo(2 - D, 12);
  });

  it('misses when the path passes in front', () => {
    expect(lineEntry(box, 0.5, 5, 0, -1)).toBeNull();
  });

  it('reports a past entry when the path starts inside', () => {
    expect(lineEntry(box, -0.1, 1, 0, -1)!.t).toBeLessThan(0);
  });
});
