/* global LK3D */ // (in the page: the engine, put there by addScriptTag)
// lk3d on a phone-like device: Chromium with the CPU slowed (4x and 6x, the usual stand-ins for mid- and low-end
// Android phones), a 390 px screen at 2.75 device pixels per CSS pixel, touch. For each scene: setup, first picture,
// picking ready, crease shading done (ms from mount), then 3 s of turning it a step each frame (frame ms, median and
// 95th percentile). The GPU is the machine's own, not slowed: frame times show the engine's CPU work, not a phone GPU.
// The page loads the add-ons a lesson's page does (dist/lk3d-detail.min.js: ADDONS=detail; none: ADDONS=). BASE=path to another
// engine's lk3d.min.js (lk3d 0.7.0's, for realism's cost rule, docs/performance.md) draws every scene with it too, alone,
// and says how the median frame grew. The materials board is drawn in studio, and a gel scene (a see-through bell over
// parts, in studio) besides. GPU time per frame is reported where EXT_disjoint_timer_query_webgl2 exists, never gated.
//   npm run build && node test/bench/phone.mjs        SCENES=cell,engine RATES=1,6 ENGINE=path/to/lk3d.min.js node test/bench/phone.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const LK = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { chromium } = require(LK + '/node_modules/playwright');
const engine = fs.readFileSync(process.env.ENGINE || LK + '/dist/lk3d.min.js', 'utf8'),
  addOns = (process.env.ADDONS ?? 'detail')
    .split(',')
    .filter(Boolean)
    .map((name) => fs.readFileSync(`${LK}/dist/lk3d-${name}.min.js`, 'utf8')),
  base = process.env.BASE && fs.readFileSync(process.env.BASE, 'utf8');
const scenes = (process.env.SCENES || 'generator,cell,engine,solar,molecules,materials,gel').split(',');
// the scenes drawn in studio (realism's materials and gel are the point there); a gel scene: a see-through bell over parts
const STUDIO = new Set(['materials', 'gel']);
const GEL = {
  title: 'Gel',
  view: { yaw: -20, pitch: 20 },
  check: { float: true },
  parts: [
    { id: 'floor', material: 'matte', color: '#8a8f96', at: [0, -0.1, 0], shapes: [{ box: [4, 0.2, 4] }] },
    {
      id: 'bell',
      material: 'gel',
      opacity: 0.55,
      subsurface: '#ff9a8a',
      color: '#ffd0c8',
      at: [0, 1.1, 0],
      shapes: [{ ellipsoid: [1.2, 0.9, 1.2] }],
    },
    ...Array.from({ length: 12 }, (_, k) => ({
      id: 'bead' + k,
      material: 'paint',
      emit: 0.3,
      color: '#ffe08a',
      at: [Math.cos(k / 2) * 0.9, 0.3, Math.sin(k / 2) * 0.9],
      shapes: [{ sphere: 0.08 }],
    })),
  ],
};
const rates = (process.env.RATES || '1,4,6').split(',').map(Number);
const b = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2.75,
  isMobile: true,
  hasTouch: true,
});
const rows = [];
for (const name of scenes) {
  const scene = name === 'gel' ? JSON.stringify(GEL) : fs.readFileSync(`${LK}/test/visual/scenes/${name}.json`, 'utf8');
  for (const [label, scripts] of [['now', [engine, ...addOns]], ...(base ? [['base', [base]]] : [])])
    for (const rate of rates) {
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await p.setContent(
        `<!doctype html><meta charset=utf-8><body style="margin:0"><div id=g style="width:390px"></div>`,
      );
      for (const content of scripts) await p.addScriptTag({ content });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      const r = await p.evaluate(
        async ([scene, studio]) => {
          const gl = document.createElement('canvas').getContext('webgl2'),
            dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?';
          const t0 = performance.now();
          const fig = LK3D.mount(document.getElementById('g'), JSON.parse(scene), studio ? { style: 'studio' } : {});
          const setup = performance.now() - t0;
          const until = async (f, ms = 30000) => {
            const s = performance.now();
            while (!f() && performance.now() - s < ms) await new Promise((r) => setTimeout(r, 20));
            return performance.now() - t0;
          };
          await until(() => fig.stats().firstFrameMs != null);
          await until(() => fig.stats().treesMs != null && fig.stats().aoMs != null, 20000);
          const s0 = fig.stats(),
            first = s0.firstFrameMs,
            ready = Math.max(s0.treesMs ?? -1, s0.aoMs ?? -1);
          // turn it for 3 s, one step a frame, and time the frames
          const times = [],
            gpuTimes = [];
          let last = performance.now(),
            yaw = 0;
          // (GPU time: a timer query from one frame's start to the next, where the browser has the extension)
          const canvas = document.querySelector('#g canvas[tabindex]'),
            fgl = canvas && canvas.getContext('webgl2'),
            timer = fgl && fgl.getExtension('EXT_disjoint_timer_query_webgl2');
          let query = null;
          await new Promise((done) => {
            const end = performance.now() + 3000;
            const step = (now) => {
              if (timer) {
                if (query) {
                  fgl.endQuery(timer.TIME_ELAPSED_EXT);
                  const q = query;
                  setTimeout(() => {
                    if (
                      fgl.getQueryParameter(q, fgl.QUERY_RESULT_AVAILABLE) &&
                      !fgl.getParameter(timer.GPU_DISJOINT_EXT)
                    )
                      gpuTimes.push(fgl.getQueryParameter(q, fgl.QUERY_RESULT) / 1e6);
                  }, 100);
                }
                query = fgl.createQuery();
                fgl.beginQuery(timer.TIME_ELAPSED_EXT, query);
              }
              times.push(now - last);
              last = now;
              yaw += 2;
              fig.view({ yaw });
              if (now < end) requestAnimationFrame(step);
              else done();
            };
            requestAnimationFrame(step);
          });
          if (query) fgl.endQuery(timer.TIME_ELAPSED_EXT);
          await new Promise((r) => setTimeout(r, 300));
          times.shift();
          times.sort((a, b) => a - b);
          const q = (k) => times[Math.min(times.length - 1, Math.floor(k * times.length))];
          const st = fig.stats();
          return {
            gpu,
            setup: Math.round(setup),
            first: Math.round(first),
            ready: Math.round(ready),
            picking: Math.round(s0.treesMs ?? -1),
            shading: Math.round(s0.aoMs ?? -1),
            med: +q(0.5).toFixed(1),
            p95: +q(0.95).toFixed(1),
            frames: times.length,
            tris: st.triangles,
            dpr: st.dpr ?? st.pixelRatio,
            backend: st.backend ?? st.kind,
            gpuMs: gpuTimes.length ? +gpuTimes.sort((a, b) => a - b)[Math.floor(gpuTimes.length / 2)].toFixed(2) : null,
          };
        },
        [scene, STUDIO.has(name)],
      );
      rows.push({ scene: name, engine: label, cpu: rate + 'x', ...r });
      console.log(JSON.stringify(rows[rows.length - 1]));
      await p.close();
    }
}
await b.close();
// realism's cost rule: the median frame with the add-ons against BASE, scene by scene and rate by rate (at most 10 %)
if (base)
  for (const row of rows.filter((r) => r.engine === 'now')) {
    const was = rows.find((r) => r.engine === 'base' && r.scene === row.scene && r.cpu === row.cpu);
    if (was)
      console.log(
        `${row.scene} ${row.cpu}: median ${was.med} → ${row.med} ms (${(((row.med - was.med) / was.med) * 100).toFixed(1)} %)` +
          (row.gpuMs != null ? `, GPU ${was.gpuMs ?? '?'} → ${row.gpuMs} ms` : ''),
      );
  }
