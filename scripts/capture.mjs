// Records the README media from the production build: two GIFs and the social preview image.
//
//   npm run build && npm run capture            (all of them)
//   npm run capture -- hero                     (just one: hero, tailwind or social)
//
// Needs ffmpeg on PATH and an installed Edge or Chrome (CAPTURE_BROWSER=chrome to switch).
// The page runs in capture mode, where nothing moves on its own: each frame advances the simulation by a fixed
// step, so the recordings come out the same on any machine.

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const CHANNEL = process.env.CAPTURE_BROWSER ?? 'msedge';
const PORT = 4399;
const MEDIA = 'docs/media';
const WORK = '.capture';
const only = process.argv[2];

mkdirSync(MEDIA, { recursive: true });
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'warn' });
const browser = await chromium.launch({ channel: CHANNEL, headless: true });

async function open(query, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/?${query}&capture=1`);
  await page.waitForFunction(() => window.soakline !== undefined);
  await page.evaluate(() => document.fonts.ready);
  page.errors = errors;
  return page;
}

/** Bounding box around several elements, with some breathing room and even sides. */
async function clipAround(page, selectors, pad = 12) {
  const boxes = await Promise.all(selectors.map((s) => page.locator(s).first().boundingBox()));
  const x0 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y0 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const x1 = Math.max(...boxes.map((b) => b.x + b.width)) + pad;
  const y1 = Math.max(...boxes.map((b) => b.y + b.height)) + pad;
  return { x: x0, y: y0, width: 2 * Math.round((x1 - x0) / 2), height: 2 * Math.round((y1 - y0) / 2) };
}

async function frames(name, page, clip, count, before) {
  const dir = join(WORK, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < count; i++) {
    await before(i);
    await page.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.png`), clip });
  }
  return dir;
}

function kb(path) {
  return `${(statSync(path).size / 1024).toFixed(0)} KB`;
}

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
}

/**
 * Rain changes every pixel of every frame, so the palette stays small and undithered to keep the files light.
 * It is built from a few chosen frames side by side, the last one included, so the accent colour of the verdict,
 * which only appears at the end, still gets a slot.
 */
function gif(dir, out, { fps, width, colors, count }) {
  const picks = [Math.floor(count / 3), Math.floor((2 * count) / 3), count - 1];
  const inputs = picks.flatMap((n) => ['-i', join(dir, `${String(n).padStart(4, '0')}.png`)]);
  const palette = join(dir, 'palette.png');
  ffmpeg([
    ...inputs,
    '-filter_complex',
    `hstack=inputs=${picks.length},scale=${width * picks.length}:-1:flags=lanczos,palettegen=max_colors=${colors}:stats_mode=full`,
    palette,
  ]);
  ffmpeg([
    '-framerate',
    String(fps),
    '-i',
    join(dir, '%04d.png'),
    '-i',
    palette,
    '-filter_complex',
    `[0:v]scale=${width}:-1:flags=lanczos[v];[v][1:v]paletteuse=dither=none:diff_mode=rectangle`,
    out,
  ]);
  console.log(`${out}: ${kb(out)}`);
}

const scenes = {
  // Steady rain, no wind, a short way to the shelter so the walker arrives too.
  async hero() {
    const fps = 12;
    const speedUp = 2;
    const distance = 16;
    const page = await open(`rain=4&drop=1.2&dist=${distance}`, { width: 960, height: 900 });
    const clip = await clipAround(page, ['.lanes', '#verdict']);
    const dt = speedUp / fps;
    // Until the walker reaches the shelter, then a still hold on the verdict (repeated frames cost next to nothing).
    const moving = Math.ceil(distance / 1.4 / dt) + 2;
    const count = moving + Math.round(2.5 * fps);
    const dir = await frames('hero', page, clip, count, (i) =>
      page.evaluate((d) => window.soakline.step(d), i === 0 || i >= moving ? 0 : dt),
    );
    gif(dir, join(MEDIA, 'hero.gif'), { fps, width: 680, colors: 48, count });
    return page;
  },

  // The curve as the wind swings from calm to a 6 m/s tailwind and settles at 3.
  async tailwind() {
    const fps = 15;
    const page = await open('w=0', { width: 1000, height: 1400 });
    await page.evaluate(() => window.soakline.set({ wind: 3 }));
    const clip = await clipAround(page, ['.curve']);
    await page.evaluate(() => window.soakline.set({ wind: 0 }));
    const plan = [];
    const hold = (w, n) => plan.push(...Array.from({ length: n }, (_, k) => ({ w, settle: k === 0 })));
    const ramp = (a, b, n) => plan.push(...Array.from({ length: n }, (_, k) => ({ w: a + ((b - a) * (k + 1)) / n })));
    hold(0, 15);
    ramp(0, 6, 54);
    hold(6, 15);
    ramp(6, 3, 30);
    hold(3, 40);
    const dir = await frames('tailwind', page, clip, plan.length, async (i) => {
      const { w, settle } = plan[i];
      await page.evaluate((wind) => window.soakline.set({ wind: Math.round(wind * 10) / 10 }), w);
      // On a hold, give the worker time to put the simulated runs back on the curve.
      if (settle) await page.waitForTimeout(1200);
      await page.evaluate(() => window.soakline.step(0));
    });
    gif(dir, join(MEDIA, 'tailwind.gif'), { fps, width: 760, colors: 64, count: plan.length });
    return page;
  },

  // GitHub shows the social preview at 1280×640.
  async social() {
    const page = await open('card=1&dist=20', { width: 1280, height: 640 });
    await page.evaluate(() => window.soakline.step(1 / 30, 72));
    const out = join(MEDIA, 'social-preview.png');
    await page.screenshot({ path: out });
    // The page's og:image points at the deployed copy.
    copyFileSync(out, join('public', 'social-preview.png'));
    console.log(`${out}: ${kb(out)}`);
    return page;
  },
};

for (const [name, scene] of Object.entries(scenes)) {
  if (only && only !== name) continue;
  const page = await scene();
  if (page.errors.length) console.warn(`${name}: page errors`, page.errors);
  await page.close();
}

await browser.close();
await new Promise((resolve) => server.httpServer.close(resolve));
