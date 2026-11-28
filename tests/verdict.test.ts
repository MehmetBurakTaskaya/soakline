import { describe, expect, it } from 'vitest';
import { verdict } from '../src/verdict';

describe('verdict', () => {
  it('names the driest lane and the margin', () => {
    const v = verdict([
      { label: 'Walk', speed: 1.4, water: 100 },
      { label: 'Jog', speed: 3, water: 80 },
      { label: 'Sprint', speed: 7, water: 60 },
    ]);
    expect(v.winner).toBe('Sprint');
    expect(v.headline).toBe('Sprinting kept you driest: 60.0 mL, 40% less than walking.');
  });

  it('calls out a tailwind where faster is not drier', () => {
    const v = verdict([
      { label: 'Walk', speed: 1.4, water: 65 },
      { label: 'Jog', speed: 3, water: 15 },
      { label: 'Sprint', speed: 7, water: 19 },
    ]);
    expect(v.winner).toBe('Jog');
    expect(v.detail).toMatch(/^Faster was not drier\. Sprinting caught 27% more than jogging/);
  });

  it('reports a dead heat', () => {
    const v = verdict([
      { label: 'Walk', speed: 1, water: 10 },
      { label: 'Jog', speed: 2, water: 10.01 },
      { label: 'Sprint', speed: 3, water: 10.02 },
    ]);
    expect(v.headline).toBe('A dead heat.');
  });
});
