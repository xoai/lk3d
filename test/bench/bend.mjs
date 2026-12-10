/* global LK3D */ // (in the page: the engine and the bend add-on, put there by addScriptTag)
// lk3d's own work per frame for bending parts: eight bundles of seven strands (about sua-robot's tentacles), each
// bundle a part on a bend joint whose motion moves every frame, each frame drawn with drawNow() and timed (median /
// 95th percentile, ms; the GPU's work is not in it), against the same bundles turned whole by a turn joint, with the CPU
// as it is and slowed 4 times (a phone's stand-in).
//   npm run build && node test/bench/bend.mjs        ENGINE=path/to/lk3d.min.js BEND=path/to/lk3d-bend.min.js
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const LK = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { chromium } = require(LK + '/node_modules/playwright');
const engine = fs.readFileSync(process.env.ENGINE || LK + '/dist/lk3d.min.js', 'utf8'),
  bender = fs.readFileSync(process.env.BEND || LK + '/dist/lk3d-bend.min.js', 'utf8');

// eight bundles round a ring, each of seven strands 3 long hanging down, a wire of 48 rings each
const RINGS = 48,
  L = 3;
const bundles = [...Array(8)].map((_, b) => {
  const a = (b * Math.PI) / 4,
    x = 2 * Math.cos(a),
    z = 2 * Math.sin(a);
  return {
    id: `b${b}`,
    name: `Bundle ${b}`,
    color: '#e59f80',
    shapes: [...Array(7)].map((_, s) => {
      const dx = 0.12 * Math.cos((s * Math.PI * 2) / 7),
        dz = 0.12 * Math.sin((s * Math.PI * 2) / 7);
      return { tube: [...Array(RINGS + 1)].map((_, k) => [x + dx, (-L * k) / RINGS, z + dz]), r: 0.04 };
    }),
    root: [x, 0, z],
    axis: [-Math.sin(a), 0, Math.cos(a)],
  };
});
const scene = (bending) => ({
  view: { yaw: -20, pitch: 15 },
  check: { float: true },
  parts: bundles.map(({ root, axis, ...part }) => part),
  motions: [{ id: 'nhip', range: [0, 1], loop: true }],
  joints: bundles.map((b) => ({
    id: b.id,
    parts: [b.id],
    ...(bending
      ? { bend: { root: b.root, along: [0, -1, 0], axis: b.axis, length: L }, wave: { lag: 0.33 } }
      : { turn: { axis: b.axis, center: b.root } }),
    drive: {
      motion: 'nhip',
      keys: [
        [0, 0],
        [0.25, -40],
        [1, 0],
      ],
    },
  })),
});

const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
for (const slowdown of [1, 4])
  for (const bending of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
    await page.setContent('<div id="g" style="width:860px"></div>');
    await page.addScriptTag({ content: engine });
    await page.addScriptTag({ content: bender });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    const result = await page.evaluate(async (scene) => {
      const fig = LK3D.mount(document.getElementById('g'), scene, { controls: false, adaptive: false });
      await fig.ready;
      const times = [];
      for (let k = 0; k < 120; k++) {
        fig.set({ motion: { nhip: (k % 60) / 60 } });
        const start = performance.now();
        fig.drawNow();
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      const triangles = fig.parts.reduce((sum, p) => sum + p.triangleCount, 0);
      return { renderer: fig.renderer, triangles, median: times[60], p95: times[114] };
    }, scene(bending));
    console.log(
      `${slowdown}× CPU, ${bending ? 'bending' : 'turned  '} (${result.renderer}, ${result.triangles} triangles): ${result.median.toFixed(2)} / ${result.p95.toFixed(2)} ms`,
    );
    await page.close();
  }
await browser.close();
