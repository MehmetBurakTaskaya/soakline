/** Rain as a stream of equal drops falling at terminal velocity and drifting with the wind. */

export const MIN_DROP_MM = 0.5;
export const MAX_DROP_MM = 5;

const MM_PER_HOUR_IN_M_PER_S = 1 / 3.6e6;

/**
 * Terminal fall speed of a raindrop (m/s) for a diameter in millimetres.
 * Atlas, Srivastava & Sekhon (1973) fit to the Gunn & Kinzer (1949) measurements; good from about 0.5 to 6 mm.
 */
export function terminalVelocity(diameterMm: number): number {
  return Math.max(0.1, 9.65 - 10.3 * Math.exp(-0.6 * diameterMm));
}

export const MAX_TERMINAL_VELOCITY = terminalVelocity(MAX_DROP_MM);

/** Volume of one drop in m³. */
export function dropVolume(diameterMm: number): number {
  const d = diameterMm / 1000;
  return (Math.PI / 6) * d * d * d;
}

/**
 * Liquid water per volume of air (m³/m³). Intensity is a flux through a horizontal plane, so dividing it by the
 * fall speed gives how much water hangs in the air at any moment.
 */
export function waterFraction(intensityMmPerHour: number, fallSpeed: number): number {
  return (intensityMmPerHour * MM_PER_HOUR_IN_M_PER_S) / fallSpeed;
}

/** Real drops per m³ of air. */
export function dropDensity(intensityMmPerHour: number, diameterMm: number): number {
  return waterFraction(intensityMmPerHour, terminalVelocity(diameterMm)) / dropVolume(diameterMm);
}

export interface RainPreset {
  id: 'drizzle' | 'steady' | 'downpour' | 'storm';
  label: string;
  intensity: number;
  dropSize: number;
}

// Drop sizes are rough medians for each intensity (Marshall-Palmer); the slider can still override them.
export const RAIN_PRESETS: readonly RainPreset[] = [
  { id: 'drizzle', label: 'Drizzle', intensity: 0.5, dropSize: 0.5 },
  { id: 'steady', label: 'Steady', intensity: 4, dropSize: 1.2 },
  { id: 'downpour', label: 'Downpour', intensity: 20, dropSize: 1.8 },
  { id: 'storm', label: 'Storm', intensity: 60, dropSize: 2.5 },
];
