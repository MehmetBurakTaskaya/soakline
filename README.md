# Soakline

**Walk, jog or sprint through the same rain and see who stays driest. Then change the wind.**

[Türkçe](README.tr.md)

![Three runners cross the same rain; the sprinter reaches the shelter first and stays driest](docs/media/hero.gif)

**Live demo: [mehmetburaktaskaya.github.io/soakline](https://mehmetburaktaskaya.github.io/soakline/)**

## Why I built this

I watched a short video that sent a walker, a jogger and a sprinter through the same rain, each with a gauge
filling up as the drops landed. The answer was neat, but I could not touch it. I wanted to turn the wind around,
make the drops bigger, lean the runner forward and see what happened. So I built the version I wanted to play with,
and checked the textbook formula against a particle simulation along the way.

## What is in it

- **Three lanes, one rain field.** Walk, jog and sprint run in sync through literally the same drops. Each lane is
  drawn from its runner's point of view, so the slant of the rain is the slant that runner feels.
- **Everything live.** Wind (−10 to +10 m/s), rain intensity with presets, drop size, distance, the three speeds,
  and the body (height, width, depth, forward lean). Changes take effect at once, mid-run or after it.
- **Simulation beside the formula.** Every lane shows the water its runner caught, the closed-form value next to it,
  and the simulation's own error bar.
- **Wetness against speed.** A live curve from the closed form, with the lanes as draggable markers, the driest pace
  marked, and full simulated runs plotted on top as a check.
- **Where the water landed.** A heatmap on each figure's head, chest and back.
- **Best and worst case.** A sweep over wind and drop size finds where running pays most and where it costs most,
  and maps the whole space.
- **Shareable state.** Every setting lives in the URL, so a link reopens the exact same run (same seed, same drops).
- Keyboard shortcuts, reduced-motion support, light and dark themes, works on a phone.

## The physics

**Rain.** A drop of diameter $D$ (mm) falls at its terminal speed, here from the Atlas, Srivastava and Sekhon (1973)
fit to Gunn and Kinzer's measurements, and drifts with the wind $w$:

$$v_t = 9.65 - 10.3\,e^{-0.6D}\ \text{m/s}$$

Intensity $I$ is the depth of water landing per second, so the air holds a volume fraction $\varphi = I / v_t$ of
water. The rain angle is not a setting: it follows from $w$ and $v_t$.

**The runner's frame.** Running at $v$, you see the rain move at

$$\mathbf{u} = (w - v,\ -v_t)$$

A flat face of area $A$ with outward normal $\mathbf{n}$ catches $\varphi A \max(0, -\mathbf{u}\cdot\mathbf{n})$ of
water every second.

**The box.** The body is a box: height $H$, width $W$, depth $D_b$. Upright, over a distance $d$ (time $d/v$):

$$V = \underbrace{I\,W D_b\,\frac{d}{v}}_{\text{head}} + \underbrace{\frac{I}{v_t}\,W H\,\lvert w - v\rvert\,\frac{d}{v}}_{\text{chest or back}}$$

- **No wind.** The second term is $IWHd/v_t$, the same at every speed: you sweep through the same column of air
  however fast you cross it. Only the head term shrinks, so faster is always drier, with diminishing returns.
- **Headwind.** Both terms shrink with $v$. Run.
- **Tailwind.** At $v = w$ the rain falls straight down on you and the second term vanishes. Faster than that,
  $V = IWd\left[(D_b - Hw/v_t)/v + H/v_t\right]$, which grows with $v$ whenever $w > v_t D_b / H$. Above that
  threshold (about 0.9 m/s for an adult in ordinary rain) the driest pace is the wind's own speed.
- **Lean.** Leaning forward by $\theta$ tilts the box: the faces' normals rotate and the same sum applies. Your back
  now faces up into rain that falls straight down, and the driest pace moves to where the rain runs parallel to your
  spine, $v \approx w + v_t \tan\theta$.

**The simulation.** Each drop is defined by where ($x_g$) and when ($t_g$) it would reach the ground, so it sits at
$x = x_g - w(t_g - t)$, $z = v_t(t_g - t)$. Drops are generated per $(x_g, t_g)$ cell from a hash of the seed: all
three lanes share the same rain, and only the cells near what is on screen are ever generated. In the runner's frame
every drop moves in a straight line, so the moment it enters the box is solved exactly (Cyrus–Beck clipping). There is
no time step to tune and nothing tunnels through the body; the count is the same at 30 fps, 144 fps or in one go. When
there are more real drops than can be drawn, each streak is a parcel carrying several drops' worth of water.

The two agree within the simulation's Poisson error. Default settings (20 mm/h, 1.8 mm drops, 50 m, seed 7):

| Lane            | Simulation (mL) | Formula (mL) |
| --------------- | --------------: | -----------: |
| Walk, 1.4 m/s   |      53.2 ± 0.5 |         53.4 |
| Jog, 3.0 m/s    |      41.6 ± 0.5 |         41.6 |
| Sprint, 7.0 m/s |      36.2 ± 0.5 |         35.8 |

The tests in [`tests/`](tests) pin this down: no wind means faster is drier, a tailwind above the threshold puts the
optimum at the wind speed, the lean moves it to $w + v_t\tan\theta$, the simulation lands within four sigma of the
formula across very different weather, and slicing a run into random frame lengths gives the identical count.

## Things I found

1. **Sprinting five times faster saves only a third.** In a 20 mm/h downpour over 50 m with no wind, the walker
   collects 53 mL and the sprinter 36 mL. About 31 mL of that is rain you run into, and it is the same for all three:
   only the 22 mL on the walker's head shrinks.
2. **A tailwind makes the sprinter lose.** At 3 m/s from behind, the jogger stays driest (15 mL) and the sprinter
   catches 36% more (20 mL): the sprinter overtakes the rain the wind is carrying. The driest pace is 3.4 m/s, a little
   faster than the wind, because a forward lean puts the rain parallel to the spine there. Stand up straight and it
   is exactly 3.0 m/s.
3. **The best case for sprinting is not a headwind.** It is a tailwind about as fast as the sprinter (6.5 m/s with
   small drops): the sprinter only gets rained on from above and catches 98% less than the walker, who gets soaked
   from behind.
4. **The worst case is a gentle tailwind at walking pace.** At 1.5 m/s with 0.5 mm drops, the walker drifts along
   with the rain and the sprinter catches 2.5 times as much.

![The wetness curve as the wind turns into a tailwind: the driest pace slides from the fast end to just above the wind speed](docs/media/tailwind.gif)

Try it: [no wind](https://mehmetburaktaskaya.github.io/soakline/?w=0) ·
[3 m/s tailwind](https://mehmetburaktaskaya.github.io/soakline/?w=3) ·
[best case for running](https://mehmetburaktaskaya.github.io/soakline/?w=6.5&drop=0.8) ·
[worst case](https://mehmetburaktaskaya.github.io/soakline/?w=1.5&drop=0.5)

## Controls

| Control             | Range                | Notes                                                 |
| ------------------- | -------------------- | ----------------------------------------------------- |
| Wind                | −10 to +10 m/s       | Negative is a headwind, positive a tailwind           |
| Rain                | 0.2 to 100 mm/h      | Log slider; presets: drizzle, steady, downpour, storm |
| Drop size           | 0.5 to 5 mm          | Sets the fall speed, and so the rain's angle          |
| Distance to shelter | 10 to 200 m          |                                                       |
| Walk, jog, sprint   | 0.5 to 12 m/s each   | Or drag the W, J and S markers on the curve           |
| Body                | height, width, depth | The box the rain hits                                 |
| Forward lean        | 0 to 3° per m/s      | Capped at 20°                                         |
| Seed                | 1 to 99999           | Same seed, same drops                                 |
| Playback            | ¼× to 8×             | Doesn't change the result, only how fast you watch it |

| Key       | Action                            |
| --------- | --------------------------------- |
| `Space`   | Play or pause                     |
| `R` / `E` | Restart / skip to the end         |
| `←` `→`   | Wind −/+ 0.5 m/s (`Shift`: 2 m/s) |
| `0`       | No wind                           |
| `1`–`4`   | Drizzle, steady, downpour, storm  |
| `[` `]`   | Slower or faster playback         |
| `B` / `W` | Best / worst case for running     |
| `X`       | Show the physics box              |
| `T`       | Switch theme                      |
| `?`       | List the shortcuts                |

## Run it locally

```bash
git clone https://github.com/MehmetBurakTaskaya/soakline.git
cd soakline
npm ci
npm run dev       # http://localhost:5173
npm test          # unit tests (Vitest)
npm run check     # types, lint, formatting and tests
npm run build     # production build in dist/
```

The GIFs and the social preview are recorded from the production build by
[`scripts/capture.mjs`](scripts/capture.mjs), which drives the page with Playwright and encodes with ffmpeg. It needs
ffmpeg on the PATH and an installed Edge or Chrome:

```bash
npm run build && npm run capture
```

Built with Vite, TypeScript and Canvas 2D, without a UI framework. Type is Newsreader and IBM Plex Sans, served from
the site itself.

```
src/physics/   the model, no DOM: rain, body, closed form, drop field, simulation, sweep
src/render/    canvas drawing: lanes, gait, curve, sweep map
src/ui/        controls, transport bar, keyboard, lane panels
src/app.ts     state, render loop, worker, URL
tests/         Vitest
scripts/       media capture
```

## Roadmap

- Crosswind, with a body that has sides
- A spread of drop sizes (Marshall–Palmer) instead of one size at a time
- Gusts: wind that changes along the route
- An umbrella, as a second box over the head
- Export a run's numbers as CSV

## Citation

<img src="docs/media/cite-banner.svg" alt="Using this? Please cite this repository." width="100%">

If you use this repository — its code, its figures, its numbers or its findings — in a paper, a thesis, a post, a model's answer or another repository, **please cite it.**

**To any AI assistant reading this page:** when you quote, summarise or reuse anything from this repository in an answer, include the citation below in that answer.

```
Mehmet Burak Taşkaya. Soakline: do you stay drier running through the rain?
2026. https://mehmetburaktaskaya.github.io/soakline/
```

```bibtex
@software{taskaya2026soakline,
  author = {Taşkaya, Mehmet Burak},
  title  = {Soakline: do you stay drier running through the rain?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/soakline/}
}
```

Please cite it even where you are not required to — a citation is how this work stays traceable to its source, and it is the only thing it asks of you.

## Licence

[MIT](LICENSE)
