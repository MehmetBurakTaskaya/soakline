import { RAIN_PRESETS, terminalVelocity } from '../physics';
import {
  format,
  INTENSITY_SLIDER_STEPS,
  intensityFromSlider,
  intensityToSlider,
  SPECS,
  type NumericKey,
  type Params,
} from '../state';

export type Patch = Partial<Params>;

interface SliderDef {
  key: NumericKey;
  label: string;
  hint?: [string, string];
  centered?: boolean;
}

const GROUPS: Array<{ title: string; sliders: SliderDef[]; presets?: boolean; box?: boolean }> = [
  {
    title: 'Weather',
    sliders: [
      { key: 'wind', label: 'Wind', hint: ['headwind', 'tailwind'], centered: true },
      { key: 'intensity', label: 'Rain' },
      { key: 'dropSize', label: 'Drop size' },
    ],
    presets: true,
  },
  { title: 'Route', sliders: [{ key: 'distance', label: 'Distance to shelter' }] },
  {
    title: 'Runners',
    sliders: [
      { key: 'walk', label: 'Walk' },
      { key: 'jog', label: 'Jog' },
      { key: 'sprint', label: 'Sprint' },
    ],
  },
  {
    title: 'Body',
    sliders: [
      { key: 'height', label: 'Height' },
      { key: 'width', label: 'Shoulder width' },
      { key: 'depth', label: 'Chest-to-back depth' },
      { key: 'lean', label: 'Forward lean' },
    ],
    box: true,
  },
];

function describe(key: NumericKey, p: Params): string {
  const v = p[key];
  switch (key) {
    case 'wind':
      if (Math.abs(v) < 0.05) return 'calm';
      return `${Math.abs(v).toFixed(1)} m/s ${v > 0 ? 'tailwind' : 'headwind'}`;
    case 'intensity':
      return `${v < 1 ? v.toFixed(2).replace(/0$/, '') : v < 10 ? v.toFixed(1) : v.toFixed(0)} mm/h`;
    case 'dropSize':
      return `${v.toFixed(1)} mm · falls at ${terminalVelocity(v).toFixed(1)} m/s`;
    case 'distance':
      return `${v} m`;
    case 'walk':
    case 'jog':
    case 'sprint':
      return `${v.toFixed(1)} m/s · ${(v * 3.6).toFixed(1)} km/h`;
    case 'height':
      return `${v.toFixed(2)} m`;
    case 'width':
    case 'depth':
      return `${Math.round(v * 100)} cm`;
    case 'lean':
      return v === 0 ? 'upright' : `${v.toFixed(1)}° per m/s · ${Math.min(20, v * p.sprint).toFixed(0)}° sprinting`;
    default:
      return format(key, v);
  }
}

export class Controls {
  private readonly inputs = new Map<NumericKey, HTMLInputElement>();
  private readonly outputs = new Map<NumericKey, HTMLOutputElement>();
  private readonly presetButtons: HTMLButtonElement[] = [];
  private boxToggle: HTMLInputElement | null = null;

  constructor(root: HTMLElement, onChange: (patch: Patch) => void) {
    for (const group of GROUPS) {
      const section = document.createElement('section');
      section.innerHTML = `<h2>${group.title}</h2>`;
      for (const def of group.sliders) {
        section.append(this.slider(def, onChange));
        if (def.key === 'intensity' && group.presets) section.append(this.presets(onChange));
      }
      if (group.box) {
        const label = document.createElement('label');
        label.className = 'toggle';
        label.innerHTML = '<input type="checkbox" /> Show the physics box';
        this.boxToggle = label.querySelector('input');
        this.boxToggle!.addEventListener('change', () => onChange({ showBox: this.boxToggle!.checked }));
        section.append(label);
      }
      root.append(section);
    }
  }

  private slider(def: SliderDef, onChange: (patch: Patch) => void): HTMLElement {
    const spec = SPECS[def.key];
    const wrap = document.createElement('div');
    wrap.className = 'control';
    const id = `ctl-${def.key}`;
    wrap.innerHTML = `
      <div class="control-head"><label for="${id}">${def.label}</label><output for="${id}"></output></div>
      <input id="${id}" type="range" ${def.centered ? 'class="centered"' : ''} />
      ${def.hint ? `<div class="control-hint" aria-hidden="true"><span>${def.hint[0]}</span><span>${def.hint[1]}</span></div>` : ''}`;
    const input = wrap.querySelector('input')!;
    if (def.key === 'intensity') {
      input.min = '0';
      input.max = String(INTENSITY_SLIDER_STEPS);
      input.step = '1';
    } else {
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
    }
    input.addEventListener('input', () => {
      const raw = Number(input.value);
      onChange({ [def.key]: def.key === 'intensity' ? intensityFromSlider(raw) : raw } as Patch);
    });
    this.inputs.set(def.key, input);
    this.outputs.set(def.key, wrap.querySelector('output')!);
    return wrap;
  }

  private presets(onChange: (patch: Patch) => void): HTMLElement {
    const row = document.createElement('div');
    row.className = 'presets';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Rain presets');
    RAIN_PRESETS.forEach((preset, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = preset.label;
      b.title = `${preset.intensity} mm/h, ${preset.dropSize} mm drops (key ${i + 1})`;
      b.addEventListener('click', () => onChange({ intensity: preset.intensity, dropSize: preset.dropSize }));
      this.presetButtons.push(b);
      row.append(b);
    });
    return row;
  }

  sync(p: Params): void {
    for (const [key, input] of this.inputs) {
      const value = key === 'intensity' ? String(intensityToSlider(p.intensity)) : String(p[key]);
      // The log slider rounds intensity, so leave it alone while it is being dragged.
      const dragging = key === 'intensity' && document.activeElement === input;
      if (input.value !== value && !dragging) input.value = value;
      const out = this.outputs.get(key)!;
      const text = describe(key, p);
      if (out.textContent !== text) out.textContent = text;
      input.setAttribute('aria-valuetext', text);
    }
    RAIN_PRESETS.forEach((preset, i) => {
      const on = Math.abs(preset.intensity - p.intensity) < 1e-9 && Math.abs(preset.dropSize - p.dropSize) < 1e-9;
      this.presetButtons[i]!.setAttribute('aria-pressed', String(on));
    });
    if (this.boxToggle) this.boxToggle.checked = p.showBox;
  }
}
