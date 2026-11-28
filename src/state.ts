import type { Scenario } from './physics';

export interface Params {
  wind: number;
  intensity: number;
  dropSize: number;
  distance: number;
  walk: number;
  jog: number;
  sprint: number;
  height: number;
  width: number;
  depth: number;
  lean: number;
  seed: number;
  timeScale: number;
  showBox: boolean;
}

export type NumericKey = Exclude<keyof Params, 'showBox'>;

export interface NumberSpec {
  url: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export const SPECS: Record<NumericKey, NumberSpec> = {
  wind: { url: 'w', min: -10, max: 10, step: 0.1, value: 0 },
  intensity: { url: 'rain', min: 0.2, max: 100, step: 0.01, value: 20 },
  dropSize: { url: 'drop', min: 0.5, max: 5, step: 0.1, value: 1.8 },
  distance: { url: 'dist', min: 10, max: 200, step: 5, value: 50 },
  walk: { url: 'walk', min: 0.5, max: 12, step: 0.1, value: 1.4 },
  jog: { url: 'jog', min: 0.5, max: 12, step: 0.1, value: 3 },
  sprint: { url: 'sprint', min: 0.5, max: 12, step: 0.1, value: 7 },
  height: { url: 'h', min: 1.2, max: 2.1, step: 0.01, value: 1.75 },
  width: { url: 'bw', min: 0.3, max: 0.8, step: 0.01, value: 0.45 },
  depth: { url: 'bd', min: 0.15, max: 0.45, step: 0.01, value: 0.25 },
  lean: { url: 'lean', min: 0, max: 3, step: 0.1, value: 1.2 },
  seed: { url: 'seed', min: 1, max: 99999, step: 1, value: 7 },
  timeScale: { url: 't', min: 0.25, max: 8, step: 0.25, value: 2 },
};

export const TIME_SCALES = [0.25, 0.5, 1, 2, 4, 8] as const;

export const LANES = [
  { key: 'walk', label: 'Walk' },
  { key: 'jog', label: 'Jog' },
  { key: 'sprint', label: 'Sprint' },
] as const;

export type LaneKey = (typeof LANES)[number]['key'];

const NUMERIC_KEYS = Object.keys(SPECS) as NumericKey[];

/** Settings that change the rain or the runners, as opposed to how the run is shown. */
export const PHYSICS_KEYS: readonly NumericKey[] = NUMERIC_KEYS.filter((k) => k !== 'timeScale');

export function defaults(): Params {
  const p = { showBox: false } as Params;
  for (const k of NUMERIC_KEYS) p[k] = SPECS[k].value;
  return p;
}

function decimals(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

/** Clamps to the range and snaps to the step, so every value a URL can hold is one a slider can show. */
export function clampTo(key: NumericKey, value: number): number {
  const spec = SPECS[key];
  if (!Number.isFinite(value)) return spec.value;
  const clamped = Math.min(spec.max, Math.max(spec.min, value));
  const snapped = spec.min + Math.round((clamped - spec.min) / spec.step) * spec.step;
  return Number(Math.min(spec.max, snapped).toFixed(decimals(spec.step)));
}

export function format(key: NumericKey, value: number): string {
  return String(Number(value.toFixed(decimals(SPECS[key].step))));
}

export function encode(p: Params): string {
  const q = new URLSearchParams();
  for (const k of NUMERIC_KEYS) q.set(SPECS[k].url, format(k, p[k]));
  if (p.showBox) q.set('box', '1');
  return q.toString();
}

export function decode(search: string): Params {
  const q = new URLSearchParams(search);
  const p = defaults();
  for (const k of NUMERIC_KEYS) {
    const raw = q.get(SPECS[k].url);
    if (raw !== null && raw.trim() !== '') p[k] = clampTo(k, Number(raw));
  }
  p.showBox = q.get('box') === '1';
  return p;
}

export function laneSpeeds(p: Params): [number, number, number] {
  return [p.walk, p.jog, p.sprint];
}

export function toScenario(p: Params): Scenario {
  return {
    wind: p.wind,
    intensity: p.intensity,
    dropSize: p.dropSize,
    distance: p.distance,
    body: { height: p.height, width: p.width, depth: p.depth, leanPerSpeed: p.lean },
  };
}

/** Rain intensity uses a log slider: equal steps feel equal from drizzle to storm. */
export const INTENSITY_SLIDER_STEPS = 1000;

export function intensityFromSlider(x: number): number {
  const { min, max } = SPECS.intensity;
  return clampTo('intensity', Number((min * Math.pow(max / min, x / INTENSITY_SLIDER_STEPS)).toPrecision(3)));
}

export function intensityToSlider(value: number): number {
  const { min, max } = SPECS.intensity;
  return Math.round((Math.log(value / min) / Math.log(max / min)) * INTENSITY_SLIDER_STEPS);
}
