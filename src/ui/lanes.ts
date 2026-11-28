import { BINS_SIDE, BINS_TOP, type LaneRun } from '../physics';
import { LANES } from '../state';

export interface LaneDom {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  name: HTMLElement;
  speed: HTMLElement;
  water: HTMLElement;
  check: HTMLElement;
  where: HTMLElement;
  gauge: HTMLElement;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function buildLanes(container: HTMLElement): LaneDom[] {
  return LANES.map((lane) => {
    const root = el('div', 'lane');
    root.dataset.lane = lane.key;
    const info = el('div', 'lane-info');
    const name = el('div', 'lane-name');
    name.append(document.createTextNode(lane.label), el('span', 'lane-tag', 'driest'));
    const speed = el('div', 'lane-speed num');
    const water = el('div', 'lane-water num');
    const check = el('div', 'lane-check num');
    const where = el('div', 'lane-where num');
    info.append(name, speed, water, check, where);
    const gauge = el('div', 'gauge');
    gauge.setAttribute('role', 'meter');
    gauge.setAttribute('aria-valuemin', '0');
    gauge.append(el('div', 'gauge-fill'), el('div', 'gauge-mark'));
    // The canvas sits absolutely inside its own box, so resizing its bitmap can never feed back into the layout.
    const stage = el('div', 'lane-stage');
    const canvas = el('canvas', 'lane-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    stage.append(canvas);
    root.append(info, gauge, stage);
    container.append(root);
    return { root, canvas, name, speed, water, check, where, gauge };
  });
}

export function formatMl(ml: number): string {
  return ml >= 100 ? ml.toFixed(0) : ml.toFixed(1);
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function share(values: Float64Array, length: number): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum * length;
}

/** Writes one lane's numbers: simulated water, the formula next to it, and where on the body it landed. */
export function updateLane(dom: LaneDom, lane: LaneRun, label: string, gaugeMax: number, driest: boolean): void {
  const sim = lane.simWater * 1e6;
  const formula = lane.formulaWater * 1e6;
  const sigma = Math.sqrt(lane.simVariance) * 1e6;
  setText(dom.speed, `${lane.speed.toFixed(1)} m/s · ${(lane.speed * 3.6).toFixed(1)} km/h`);
  const waterText = formatMl(sim);
  if (dom.water.firstChild?.textContent !== waterText) {
    dom.water.innerHTML = `${waterText}<span class="unit">mL</span>`;
  }
  setText(dom.check, `formula ${formatMl(formula)} · sim ±${sigma < 0.05 ? sigma.toFixed(2) : sigma.toFixed(1)}`);
  const top = share(lane.bins.top, 1) + lane.bins.bottom;
  const front = share(lane.bins.front, 1);
  const back = share(lane.bins.back, 1);
  const total = top + front + back;
  if (total > 0) {
    const pct = (x: number) => Math.round((100 * x) / total);
    const nb = ' ';
    setText(dom.where, `head${nb}${pct(top)}% · front${nb}${pct(front)}% · back${nb}${pct(back)}%`);
  } else {
    setText(dom.where, 'dry so far');
  }
  const max = Math.max(gaugeMax, 1e-9);
  dom.gauge.style.setProperty('--fill', String(Math.min(1, sim / max)));
  dom.gauge.style.setProperty('--mark', String(Math.min(1, formula / max)));
  dom.gauge.setAttribute('aria-valuemax', max.toFixed(1));
  dom.gauge.setAttribute('aria-valuenow', sim.toFixed(1));
  dom.gauge.setAttribute('aria-label', `${label}: ${waterText} millilitres`);
  dom.root.classList.toggle('is-driest', driest);
}

/** Highest water per metre of face across lanes, for a shared heatmap scale. */
export function heatScale(lanes: readonly LaneRun[], height: number, depth: number): number {
  let max = 0;
  for (const lane of lanes) {
    for (const v of lane.bins.front) max = Math.max(max, v / (height / BINS_SIDE));
    for (const v of lane.bins.back) max = Math.max(max, v / (height / BINS_SIDE));
    for (const v of lane.bins.top) max = Math.max(max, v / (depth / BINS_TOP));
  }
  return max;
}
