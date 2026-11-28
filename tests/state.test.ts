import { describe, expect, it } from 'vitest';
import { clampTo, decode, defaults, encode, intensityFromSlider, intensityToSlider, SPECS } from '../src/state';

describe('URL state', () => {
  it('round-trips every setting', () => {
    const p = {
      ...defaults(),
      wind: 3.4,
      intensity: 12.5,
      dropSize: 0.9,
      walk: 1.1,
      sprint: 9.3,
      seed: 4242,
      showBox: true,
    };
    expect(decode(encode(p))).toEqual(p);
  });

  it('falls back to defaults for missing or broken values', () => {
    expect(decode('')).toEqual(defaults());
    expect(decode('w=banana&rain=').wind).toBe(SPECS.wind.value);
  });

  it('clamps and snaps values from hand-edited links', () => {
    const p = decode('w=-55&drop=2.345&dist=73&seed=1.7');
    expect(p.wind).toBe(-10);
    expect(p.dropSize).toBe(2.3);
    expect(p.distance).toBe(75);
    expect(p.seed).toBe(2);
    expect(clampTo('jog', 99)).toBe(12);
  });

  it('maps the rain slider both ways', () => {
    for (const x of [0, 250, 500, 1000]) expect(intensityToSlider(intensityFromSlider(x))).toBeCloseTo(x, -1);
    expect(intensityFromSlider(0)).toBe(SPECS.intensity.min);
    expect(intensityFromSlider(1000)).toBe(SPECS.intensity.max);
  });
});
