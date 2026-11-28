import { TIME_SCALES } from '../state';

export type Status = 'ready' | 'running' | 'finished';

export interface TransportHandlers {
  toggle(): void;
  restart(): void;
  skip(): void;
  timeScale(value: number): void;
  seed(value: number): void;
  newRain(): void;
}

const ICON = {
  play: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 2v10l8-5z" fill="currentColor"/></svg>',
  pause:
    '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 2h2.4v10H3.5zM8.1 2h2.4v10H8.1z" fill="currentColor"/></svg>',
  replay:
    '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2.2a4.8 4.8 0 1 1-4.5 3.1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1.4 1.8l1.4 3.9 3.6-1.7z" fill="currentColor"/></svg>',
};

export class Transport {
  private readonly playButton: HTMLButtonElement;
  private readonly clock: HTMLElement;
  private readonly scaleButtons: HTMLButtonElement[];
  private readonly seedInput: HTMLInputElement;
  private lastPlay = '';

  constructor(root: HTMLElement, h: TransportHandlers) {
    root.innerHTML = `
      <div class="group">
        <button class="btn primary" type="button" data-act="toggle" aria-keyshortcuts="Space"></button>
        <button class="btn" type="button" data-act="restart" aria-keyshortcuts="R">Restart</button>
        <button class="btn" type="button" data-act="skip" aria-keyshortcuts="E">Skip to end</button>
      </div>
      <div class="group">
        <div class="seg" role="group" aria-label="Playback speed">
          ${TIME_SCALES.map((s) => `<button type="button" data-scale="${s}">${s === 0.25 ? '¼' : s === 0.5 ? '½' : s}×</button>`).join('')}
        </div>
      </div>
      <span class="clock num" aria-live="off"></span>
      <div class="group seed-group">
        <label class="seed">seed <input type="number" min="1" max="99999" step="1" inputmode="numeric" /></label>
        <button class="btn" type="button" data-act="rain">New rain</button>
      </div>`;
    this.playButton = root.querySelector('[data-act="toggle"]')!;
    this.clock = root.querySelector('.clock')!;
    this.scaleButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-scale]')];
    this.seedInput = root.querySelector('.seed input')!;
    this.playButton.addEventListener('click', () => h.toggle());
    root.querySelector('[data-act="restart"]')!.addEventListener('click', () => h.restart());
    root.querySelector('[data-act="skip"]')!.addEventListener('click', () => h.skip());
    root.querySelector('[data-act="rain"]')!.addEventListener('click', () => h.newRain());
    for (const b of this.scaleButtons) b.addEventListener('click', () => h.timeScale(Number(b.dataset.scale)));
    this.seedInput.addEventListener('change', () => {
      const v = Number(this.seedInput.value);
      if (Number.isFinite(v)) h.seed(v);
    });
  }

  update(status: Status, playing: boolean, t: number, timeScale: number, seed: number): void {
    const mode = status === 'finished' ? 'replay' : playing ? 'pause' : 'play';
    if (mode !== this.lastPlay) {
      this.lastPlay = mode;
      const text = mode === 'replay' ? 'Replay' : mode === 'pause' ? 'Pause' : 'Play';
      this.playButton.innerHTML = `${ICON[mode]}<span>${text}</span>`;
    }
    const clock = status === 'ready' ? 't 0.0 s' : `t ${t.toFixed(1)} s`;
    if (this.clock.textContent !== clock) this.clock.textContent = clock;
    for (const b of this.scaleButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.scale) === timeScale));
    if (document.activeElement !== this.seedInput && this.seedInput.value !== String(seed)) {
      this.seedInput.value = String(seed);
    }
  }
}
