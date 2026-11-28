import {
  advanceLane,
  driestSpeed,
  fieldSpec,
  newLane,
  RAIN_PRESETS,
  sweepWindAndDrop,
  tailwindThreshold,
  terminalVelocity,
  tripWater,
  wetnessCurve,
  type FieldSpec,
  type LaneRun,
  type Optimum,
  type Scenario,
  type SweepPoint,
  type SweepResult,
  type TripResult,
} from './physics';
import { CurveChart } from './render/curve';
import { cadence } from './render/gait';
import { LaneView } from './render/lane';
import { SweepMap } from './render/sweepMap';
import { readPalette, type Palette } from './render/theme';
import { SimClient } from './simClient';
import {
  clampTo,
  decode,
  encode,
  LANES,
  laneSpeeds,
  PHYSICS_KEYS,
  TIME_SCALES,
  toScenario,
  type NumericKey,
  type Params,
} from './state';
import { Controls, type Patch } from './ui/controls';
import { bindKeys } from './ui/keys';
import { buildLanes, heatScale, updateLane, type LaneDom } from './ui/lanes';
import { Transport, type Status } from './ui/transport';
import { verdict } from './verdict';

const MIN_SPEED = 0.5;
const MAX_SPEED = 12;
const VALIDATION_SPEEDS = [0.6, 0.9, 1.3, 1.8, 2.4, 3.1, 4, 5, 6.2, 7.6, 9.2, 11.5];
const THEMES = ['auto', 'light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

export interface CaptureApi {
  set(patch: Partial<Params>): void;
  step(dt: number, frames?: number): void;
  restart(): void;
  skip(): void;
  finished(): boolean;
  time(): number;
}

declare global {
  interface Window {
    soakline?: CaptureApi;
  }
}

function $(selector: string): HTMLElement {
  return document.querySelector<HTMLElement>(selector)!;
}

function gerund(label: string): string {
  return { Walk: 'walking', Jog: 'jogging', Sprint: 'sprinting' }[label] ?? label.toLowerCase();
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function windText(w: number): string {
  if (Math.abs(w) < 0.05) return 'no wind';
  return `a ${Math.abs(w).toFixed(1)} m/s ${w > 0 ? 'tailwind' : 'headwind'}`;
}

function fromResult(r: TripResult, distance: number): LaneRun {
  return {
    speed: r.speed,
    position: distance,
    done: true,
    finishTime: r.time,
    simWater: r.sim / 1e6,
    simVariance: (r.sigma / 1e6) ** 2,
    hits: r.hits,
    formulaWater: r.formula / 1e6,
    bins: r.bins,
    absorbed: null,
  };
}

export class App {
  private params: Params;
  private scn: Scenario;
  private spec: FieldSpec;
  private lanes: LaneRun[];
  private phases = [0, 0, 0];
  private t = 0;
  private status: Status = 'ready';
  private playing = false;
  private changedMidRun = false;
  private physicsVersion = 0;
  private runVersion = 0;
  private finalPending = false;
  private validation: TripResult[] = [];
  private sweep!: SweepResult;
  private optimum!: Optimum;
  private gaugeMax = 1;
  private palette: Palette;
  private theme: Theme = 'auto';
  private caseNote = '';
  private last = 0;
  private dirty = true;
  private chartsDirty = true;
  private urlTimer = 0;
  private validateTimer = 0;
  private verdictHtml = '';

  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly capture: boolean;
  private readonly sim = new SimClient();
  private readonly lanesEl = $('#lanes');
  private readonly lanesDom: LaneDom[];
  private readonly views: LaneView[];
  private readonly transport: Transport;
  private readonly controls: Controls;
  private readonly curve: CurveChart;
  private readonly sweepMap: SweepMap;

  constructor() {
    const query = new URLSearchParams(location.search);
    this.capture = query.has('capture');
    document.body.classList.toggle('capture', this.capture);
    document.body.classList.toggle('card', query.has('card'));
    this.params = decode(location.search);
    this.scn = toScenario(this.params);
    this.spec = fieldSpec(this.scn, this.params.seed);
    this.lanes = laneSpeeds(this.params).map((v) => newLane(v));

    this.initTheme();
    this.palette = readPalette();

    this.lanesDom = buildLanes(this.lanesEl);
    this.views = this.lanesDom.map((d) => new LaneView(d.canvas));
    this.transport = new Transport($('#transport'), {
      toggle: () => this.toggle(),
      restart: () => this.restartAndPlay(),
      skip: () => this.skip(),
      timeScale: (v) => this.update({ timeScale: v }),
      seed: (v) => this.update({ seed: clampTo('seed', v) }),
      newRain: () => this.update({ seed: 1 + Math.floor(Math.random() * 99999) }),
    });
    this.controls = new Controls($('#controls'), (patch) => this.update(patch, true));
    this.curve = new CurveChart($('#curve') as HTMLCanvasElement, (i, speed) =>
      this.update({ [LANES[i]!.key]: speed } as Patch, true),
    );
    this.curve.onChange = () => {
      this.chartsDirty = true;
    };
    this.sweepMap = new SweepMap($('#sweep') as HTMLCanvasElement, (wind, dropSize) =>
      this.update({ wind, dropSize }, true),
    );

    $('#best-case').addEventListener('click', () => this.useCase('best'));
    $('#worst-case').addEventListener('click', () => this.useCase('worst'));
    $('#share').addEventListener('click', () => void this.copyLink());
    $('#keys').addEventListener('click', () => this.showKeys());
    $('#theme').addEventListener('click', () => this.cycleTheme());

    bindKeys({
      toggle: () => this.toggle(),
      restart: () => this.restartAndPlay(),
      skip: () => this.skip(),
      wind: (d) => this.update({ wind: clampTo('wind', this.params.wind + d) }, true),
      calm: () => this.update({ wind: 0 }, true),
      preset: (i) => {
        const p = RAIN_PRESETS[i];
        if (p) this.update({ intensity: p.intensity, dropSize: p.dropSize });
      },
      slower: () => this.stepTimeScale(-1),
      faster: () => this.stepTimeScale(1),
      best: () => this.useCase('best'),
      worst: () => this.useCase('worst'),
      box: () => this.update({ showBox: !this.params.showBox }),
      theme: () => this.cycleTheme(),
      help: () => this.showKeys(),
    });

    new ResizeObserver(() => {
      this.dirty = true;
      this.chartsDirty = true;
    }).observe(document.body);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.repaint());

    this.apply(this.params, true);

    if (this.capture) this.exposeCapture();
    else if (this.reduced) this.skip();
    else this.play();

    requestAnimationFrame(this.loop);
  }

  // State

  private update(patch: Patch, fromUser = false): void {
    const next = { ...this.params, ...patch };
    for (const key of Object.keys(patch) as Array<keyof Params>) {
      if (key !== 'showBox') next[key] = clampTo(key as NumericKey, next[key] as number);
    }
    if (fromUser && ('wind' in patch || 'dropSize' in patch)) this.caseNote = '';
    this.apply(next);
  }

  private apply(next: Params, initial = false): void {
    const prev = this.params;
    const physics = initial || PHYSICS_KEYS.some((k) => prev[k] !== next[k]);
    this.params = next;
    if (physics) {
      this.scn = toScenario(next);
      this.spec = fieldSpec(this.scn, next.seed);
      this.physicsVersion++;
      const speeds = laneSpeeds(next);
      if (this.status === 'ready') {
        this.lanes = speeds.map((v) => newLane(v));
      } else if (this.status === 'running') {
        this.lanes.forEach((lane, i) => {
          if (!lane.done) lane.speed = speeds[i]!;
        });
        this.changedMidRun = true;
      } else {
        this.requestFinal();
      }
      this.validation = [];
      this.analyse();
      this.scheduleValidation();
      this.renderVerdict();
    }
    this.controls.sync(next);
    this.scheduleUrl();
    this.dirty = true;
  }

  /** Everything that follows from the settings alone: the curve, the optimum, the sweep and the notes. */
  private analyse(): void {
    const s = this.scn;
    const speeds = laneSpeeds(this.params);
    this.optimum = driestSpeed(s, MIN_SPEED, MAX_SPEED);
    const formula = speeds.map((v) => tripWater(s, v).total);
    this.gaugeMax = Math.max(...formula) * 1.12;
    this.sweep = sweepWindAndDrop(s, speeds);
    this.curve.setData({
      points: wetnessCurve(s, MIN_SPEED, MAX_SPEED, 300),
      lanes: LANES.map((l, i) => ({ label: l.label, short: l.label[0]!, speed: speeds[i]!, water: formula[i]! })),
      optimum: this.optimum,
      wind: s.wind,
      validation: this.validation,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
    });
    this.sweepMap.setData(this.sweep, s.wind, s.dropSize);
    this.renderCallout(speeds);
    this.renderParcelNote();
    $('#case-note').textContent = this.caseNote;
    this.chartsDirty = true;
  }

  private scheduleValidation(): void {
    clearTimeout(this.validateTimer);
    const version = this.physicsVersion;
    this.validateTimer = window.setTimeout(() => {
      const speeds = [...VALIDATION_SPEEDS];
      if (this.optimum.interior) speeds.push(this.optimum.speed);
      void this.sim.run('validate', this.scn, this.params.seed, speeds).then((results) => {
        if (!results || version !== this.physicsVersion) return;
        this.validation = results;
        this.analyse();
      });
    }, 250);
  }

  private requestFinal(): void {
    const version = this.physicsVersion;
    const run = this.runVersion;
    this.finalPending = true;
    this.lanesEl.classList.add('is-updating');
    void this.sim.run('final', this.scn, this.params.seed, laneSpeeds(this.params)).then((results) => {
      if (!results || version !== this.physicsVersion || run !== this.runVersion || this.status !== 'finished') return;
      this.finalPending = false;
      this.lanesEl.classList.remove('is-updating');
      this.lanes = results.map((r) => fromResult(r, this.scn.distance));
      this.t = Math.max(this.t, ...results.map((r) => r.time));
      this.changedMidRun = false;
      this.renderVerdict();
      this.dirty = true;
    });
  }

  private scheduleUrl(): void {
    if (this.capture) return;
    clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => this.writeUrl(), 200);
  }

  private writeUrl(): void {
    history.replaceState(null, '', `${location.pathname}?${encode(this.params)}`);
  }

  // Playback

  private play(): void {
    if (this.status === 'finished') this.restart();
    if (this.status === 'ready') this.status = 'running';
    this.playing = true;
    this.renderVerdict();
    this.dirty = true;
  }

  private pause(): void {
    this.playing = false;
    this.dirty = true;
  }

  private toggle(): void {
    if (this.status === 'finished') this.restartAndPlay();
    else if (this.playing) this.pause();
    else this.play();
  }

  private restart(): void {
    this.runVersion++;
    this.t = 0;
    this.status = 'ready';
    this.changedMidRun = false;
    this.finalPending = false;
    this.lanesEl.classList.remove('is-updating');
    this.lanes = laneSpeeds(this.params).map((v) => newLane(v));
    this.phases = [0, 0, 0];
    this.views.forEach((v) => v.clearSplashes());
    this.renderVerdict();
    this.dirty = true;
  }

  private restartAndPlay(): void {
    this.restart();
    this.play();
  }

  private skip(): void {
    this.runVersion++;
    this.status = 'finished';
    this.playing = !this.reduced;
    this.views.forEach((v) => v.clearSplashes());
    this.requestFinal();
    this.renderVerdict();
    this.dirty = true;
  }

  private stepTimeScale(dir: number): void {
    const i = TIME_SCALES.indexOf(this.params.timeScale as (typeof TIME_SCALES)[number]);
    const next = TIME_SCALES[Math.min(TIME_SCALES.length - 1, Math.max(0, (i < 0 ? 3 : i) + dir))]!;
    this.update({ timeScale: next });
  }

  private readonly loop = (now: number): void => {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.capture) this.advance(dt * this.params.timeScale);
    if (this.dirty || this.playing) this.render();
    if (this.chartsDirty) this.renderCharts();
    requestAnimationFrame(this.loop);
  };

  private advance(dt: number): void {
    if (!this.playing || dt <= 0) return;
    if (this.status === 'running') {
      const t0 = this.t;
      const t1 = t0 + dt;
      this.lanes.forEach((lane, i) => {
        if (lane.done) return;
        const view = this.views[i]!;
        const from = lane.position;
        const v = lane.speed;
        advanceLane(
          lane,
          this.scn,
          this.spec,
          t0,
          t1,
          this.reduced ? undefined : (x, z, face, th) => view.addHit(x, z, face, th, from + v * (th - t0)),
        );
        this.phases[i]! += (cadence(v) / 2) * dt;
      });
      this.t = t1;
      if (this.lanes.every((l) => l.done)) this.status = 'finished';
      this.renderVerdict();
    } else if (this.status === 'finished' && !this.reduced) {
      // The race is over but the rain keeps falling.
      this.t += dt;
    }
  }

  // Drawing

  private render(): void {
    this.dirty = false;
    const { height, depth } = this.scn.body;
    const heatMax = heatScale(this.lanes, height, depth);
    const settled = this.status === 'finished' && !this.finalPending;
    let driest = -1;
    if (settled) driest = this.lanes.reduce((a, l, i) => (l.simWater < this.lanes[a]!.simWater ? i : a), 0);
    this.lanes.forEach((lane, i) => {
      this.views[i]!.draw({
        t: this.t,
        lane,
        scn: this.scn,
        spec: this.spec,
        phase: this.phases[i]!,
        palette: this.palette,
        showBox: this.params.showBox,
        heatMax,
        calm: this.reduced,
      });
      updateLane(this.lanesDom[i]!, lane, LANES[i]!.label, this.gaugeMax, i === driest);
    });
    this.transport.update(this.status, this.playing, this.t, this.params.timeScale, this.params.seed);
  }

  private renderCharts(): void {
    this.chartsDirty = false;
    this.curve.draw(this.palette);
    this.sweepMap.draw(this.palette);
  }

  private renderVerdict(): void {
    let html: string;
    if (this.status === 'ready') {
      html = '<p class="pending">Three runners, one rain field. Press play, or Space.</p>';
    } else if (this.status === 'running') {
      const done = this.lanes.filter((l) => l.done).length;
      html = `<p class="pending">In the rain… ${done} of 3 under the shelter.</p>`;
    } else if (this.finalPending) {
      html = '<p class="pending">Working out the whole run…</p>';
    } else {
      const v = verdict(
        this.lanes.map((l, i) => ({ label: LANES[i]!.label, speed: l.speed, water: l.simWater * 1e6 })),
      );
      const headline = v.headline.replace(/^(\w+)/, '<strong>$1</strong>');
      const note = this.changedMidRun
        ? ' The settings changed during this run, so press R to replay it under the current ones.'
        : '';
      html = `<h2>${headline}</h2><p>${v.detail}${note}</p>`;
    }
    if (html !== this.verdictHtml) {
      this.verdictHtml = html;
      $('#verdict').innerHTML = html;
    }
  }

  private renderCallout(speeds: number[]): void {
    const s = this.scn;
    const opt = this.optimum;
    const w = s.wind;
    const el = $('#callout');
    const fastest = Math.max(...speeds);
    let html: string;
    let trap = false;
    if (opt.interior) {
      trap = true;
      const extra = (tripWater(s, Math.max(fastest, opt.speed + 0.5)).total / opt.water - 1) * 100;
      const where =
        s.body.leanPerSpeed > 0
          ? `a little faster than the ${w.toFixed(1)} m/s wind, where the rain runs parallel to your lean`
          : `the wind's own speed: the rain falls straight down and only your head gets wet`;
      const tail =
        fastest > opt.speed + 0.2
          ? `Faster than that, you run into rain the wind is carrying: sprinting at ${fastest.toFixed(1)} m/s catches ${extra.toFixed(0)}% more.`
          : 'Even your fastest lane is slower than that, so here faster still helps.';
      html = `<strong>Tailwind trap.</strong> The driest pace is ${opt.speed.toFixed(1)} m/s, ${where}. ${tail}`;
    } else if (w > 0.05) {
      const threshold = tailwindThreshold(s);
      html =
        w < threshold
          ? `A ${w.toFixed(1)} m/s tailwind is too light to change the answer: with ${s.dropSize.toFixed(1)} mm drops it would need to beat about ${threshold.toFixed(1)} m/s. Faster is still drier.`
          : `With ${windText(w)} the driest pace is above ${MAX_SPEED} m/s, faster than anyone runs: keep sprinting.`;
    } else if (w < -0.05) {
      html = `Into ${windText(w)}, faster is always drier: the rain on your head and the rain blown at you both shrink with your time outside.`;
    } else {
      html =
        'No wind: the rain you run into is the same at any pace, because you sweep through the same column of air. Only the rain on your head shrinks with time, so faster is drier.';
    }
    el.innerHTML = html;
    el.classList.toggle('is-trap', trap);
  }

  private renderParcelNote(): void {
    const n = this.spec.dropsPerParcel;
    const vt = terminalVelocity(this.scn.dropSize);
    const what =
      n > 1.5
        ? `a parcel of about ${n < 100 ? n.toFixed(0) : (Math.round(n / 10) * 10).toLocaleString('en')} drops`
        : 'one real drop';
    $('#parcel-note').textContent =
      `Each streak is ${what} of ${this.scn.dropSize.toFixed(1)} mm, falling at ${vt.toFixed(1)} m/s. ` +
      'The slant in each lane is the rain as that runner sees it.';
  }

  // Extras

  private useCase(kind: 'best' | 'worst'): void {
    const p: SweepPoint = kind === 'best' ? this.sweep.best : this.sweep.worst;
    const speeds = laneSpeeds(this.params);
    const fastIdx = speeds.indexOf(Math.max(...speeds));
    const slowIdx = speeds.indexOf(Math.min(...speeds));
    const fast = gerund(LANES[fastIdx]!.label);
    const slow = gerund(LANES[slowIdx]!.label);
    const where = `${windText(p.wind)} with ${p.dropSize.toFixed(1)} mm drops.`;
    if (kind === 'best') {
      const why =
        p.wind > 0
          ? `it keeps pace with the wind, so only the head gets wet, while ${slow} gets soaked from behind.`
          : 'less time out in rain that is blowing at you.';
      this.caseNote = `Best case for running: ${where} ${capital(fast)} catches ${(p.saving * 100).toFixed(0)}% less than ${slow}: ${why}`;
    } else if (p.saving < 0) {
      this.caseNote = `Worst case for running: ${where} ${capital(fast)} catches ${(1 - p.saving).toFixed(1)}× the water of ${slow}: ${slow} drifts along with the rain, ${fast} runs into it.`;
    } else {
      this.caseNote = `Running never costs here. The closest call: ${where} ${capital(fast)} still saves ${(p.saving * 100).toFixed(0)}%.`;
    }
    this.update({ wind: p.wind, dropSize: p.dropSize });
    if (!this.capture) this.restartAndPlay();
  }

  private async copyLink(): Promise<void> {
    clearTimeout(this.urlTimer);
    this.writeUrl();
    try {
      await navigator.clipboard.writeText(location.href);
      this.toast('Link copied: it opens with these exact settings.');
    } catch {
      this.toast('Copy the address bar: it holds every setting.');
    }
  }

  private toast(text: string): void {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('is-on');
    window.setTimeout(() => el.classList.remove('is-on'), 2200);
  }

  private showKeys(): void {
    const dialog = $('#keys-dialog') as HTMLDialogElement;
    if (dialog.open) dialog.close();
    else dialog.showModal();
  }

  private initTheme(): void {
    let saved: string | null;
    try {
      saved = localStorage.getItem('soakline-theme');
    } catch {
      saved = null;
    }
    this.setTheme(THEMES.includes(saved as Theme) ? (saved as Theme) : 'auto', false);
  }

  private setTheme(theme: Theme, save = true): void {
    this.theme = theme;
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    $('#theme').textContent = `Theme: ${theme}`;
    if (save) {
      try {
        localStorage.setItem('soakline-theme', theme);
      } catch {
        // Private windows may refuse storage; the theme still applies for this visit.
      }
    }
    this.repaint();
  }

  private cycleTheme(): void {
    this.setTheme(THEMES[(THEMES.indexOf(this.theme) + 1) % THEMES.length]!);
  }

  private repaint(): void {
    this.palette = readPalette();
    this.dirty = true;
    this.chartsDirty = true;
  }

  private exposeCapture(): void {
    window.soakline = {
      set: (patch) => {
        this.update(patch);
        this.render();
        this.renderCharts();
      },
      step: (dt, frames = 1) => {
        if (this.status === 'ready') this.status = 'running';
        this.playing = true;
        for (let i = 0; i < frames; i++) this.advance(dt);
        this.render();
        this.renderCharts();
      },
      restart: () => this.restart(),
      skip: () => this.skip(),
      finished: () => this.status === 'finished' && !this.finalPending,
      time: () => this.t,
    };
  }
}
