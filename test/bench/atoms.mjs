/* global BLOCKS */ // (in the page: the structure, put there with the page script)
// The atoms gate (lk3d-realism, stage 19): is drawing a structure's atoms as impostor spheres cheap enough for a phone's
// GPU? A prototype of the atoms add-on's drawing (not the add-on: stage 20 writes that in src/atoms.js), self-contained in
// one page: the .lka block lk3d atoms writes, instanced quads, each a sphere drawn in its fragment shader (as BALL_FS
// draws balls), with gl_FragDepth above 4 px of radius and a flat disc with an ink rim below it (early depth kept), lit
// by its element's colour and stored occlusion, turned a step each frame on a phone's stage (390 CSS px at 2.75 device
// px per px), orthographic, the whole structure fitted to the width. Each frame is drawn and waited for (a 1-pixel
// read), so a frame's time is the GPU's (or the software renderer's) work, not the screen's rate.
//
// Here the page runs in Chromium drawing in software (SwiftShader: GPU-bound on the CPU, the plan's stand-in for a
// low-end phone's GPU) and, with HW=1, on this machine's GPU. On a real phone: open the page it writes,
// test-results/bench-atoms.html (one file, the structure inside it), keep it in front and press Run.
//
//   node test/bench/atoms.mjs [CIF=path/to/6j5i.cif] [HW=1] [FRAMES=30]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { readStructure, prepare } from '../../src/atoms-read.js';
const require = createRequire(import.meta.url);
const LK = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { chromium } = require(LK + '/node_modules/playwright');

const cif = process.env.CIF || LK + '/../../sources/rcsb-pdb-6j5i.cif';
if (!fs.existsSync(cif)) {
  console.error(`no structure at ${cif}: give CIF=path/to/6j5i.cif (rcsb.org/entry/6J5I, CC0)`);
  process.exit(1);
}
const structure = readStructure(fs.readFileSync(cif, 'utf8'), cif.split('/').pop());
// one group a chain (at most 32; a structure with more chains shares the last group)
const chains = [...new Set(structure.atoms.map((a) => a.chain))],
  groups = Object.fromEntries(
    chains
      .slice(0, 31)
      .map((c) => [`chain-${c}`, [c]])
      .concat([['rest', chains.slice(31)]])
      .filter(([, l]) => l.length),
  );
const block = (as) => prepare(structure, groups, { as });
const atoms = block('atoms'),
  residues = block('residues');
console.log(
  `${cif.split('/').pop()}: ${atoms.report.deposited} atoms deposited, ${atoms.report.kept} kept; ` +
    `${atoms.report.records} atoms, ${residues.report.records} residue beads; ` +
    `blocks ${(atoms.bytes.length / 1024).toFixed(0)} KB and ${(residues.bytes.length / 1024).toFixed(0)} KB`,
);

const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>lk3d atoms bench</title>
<style>body{font:15px system-ui;margin:0;background:#fafaf8;color:#222}canvas{display:block;width:100vw;height:100vw;background:#fff}
#out{white-space:pre-wrap;font:12px ui-monospace,monospace;padding:8px 12px}button{font:inherit;margin:8px 12px;padding:6px 14px}</style>
<canvas id="c"></canvas><button id="run">Run</button><div id="out">6J5I: ${atoms.report.records} atoms, ${residues.report.records} residue beads. Keep this tab in front and press Run (about a minute).</div>
<script>
const BLOCKS = { atoms: '${Buffer.from(atoms.bytes).toString('base64')}', residues: '${Buffer.from(residues.bytes).toString('base64')}' };
${pageScript.toString()}
pageScript();
</script>`;
fs.mkdirSync(LK + '/test-results', { recursive: true });
fs.writeFileSync(LK + '/test-results/bench-atoms.html', page);
console.log('wrote test-results/bench-atoms.html (open it on the phone, press Run)');

// ---- the page's own script (it runs in the browser, so it uses nothing from here)
function pageScript() {
  const canvas = document.getElementById('c'),
    out = document.getElementById('out');
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'default' });
  if (!gl) {
    out.textContent = 'no WebGL 2';
    return;
  }
  const info = gl.getExtension('WEBGL_debug_renderer_info'),
    renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  // ---- an .lka block (atoms-read.js's writeLKA): head, group names, 8 bytes a record
  function read(b64) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
      v = new DataView(bytes.buffer),
      scale = [0, 1, 2].map((k) => v.getFloat32(12 + 4 * k, true)),
      offset = [0, 1, 2].map((k) => v.getFloat32(24 + 4 * k, true)),
      len = v.getUint32(36, true),
      start = 40 + len + ((4 - (len % 4)) % 4),
      records = bytes.subarray(start),
      count = records.length / 8;
    // its extent, for fitting it to the stage
    let reach = 0;
    const rv = new DataView(records.buffer, records.byteOffset);
    for (let k = 0; k < count; k++) {
      let d = 0;
      for (let a = 0; a < 3; a++) d += (rv.getInt16(8 * k + 2 * a, true) * scale[a]) ** 2;
      reach = Math.max(reach, Math.sqrt(d));
    }
    return { records, count, scale, offset, reach };
  }
  const VS = `#version 300 es
  layout(location=0) in vec2 corner;
  layout(location=1) in vec3 q;
  layout(location=2) in vec2 kind;   // element class and group (one byte), occlusion (one byte)
  uniform vec3 scale; uniform mat3 turn; uniform vec2 extent; uniform float bead;
  out vec2 c; out vec3 col; out float occ; out float vz; out float r;
  const float RADIUS[6] = float[6](1.7, 1.55, 1.52, 1.8, 1.8, 1.7);   // van der Waals: C N O S P other (Å)
  const vec3 COLOUR[6] = vec3[6](vec3(.56,.58,.6), vec3(.35,.45,.85), vec3(.85,.3,.27), vec3(.9,.78,.3), vec3(.95,.6,.2), vec3(.7,.6,.8));
  void main() {
    int e = int(mod(kind.x, 8.0));
    r = bead > 0.0 ? bead : RADIUS[e];
    vec3 p = turn * (q * scale);
    c = corner; col = COLOUR[e]; occ = kind.y / 255.0; vz = p.z;
    gl_Position = vec4((p.xy + corner * r) / extent, -p.z / (extent.x * 2.0), 1.0);
  }`;
  const FS = (depth) => `#version 300 es
  precision highp float;
  in vec2 c; in vec3 col; in float occ; in float vz; in float r;
  uniform vec2 extent;
  out vec4 o;
  void main() {
    float d2 = dot(c, c);
    if (d2 > 1.0) discard;
    ${
      depth
        ? `float z = sqrt(1.0 - d2);
    vec3 n = vec3(c, z);
    gl_FragDepth = 0.5 - (vz + z * r) / (extent.x * 4.0);
    float light = 0.35 + 0.65 * max(dot(n, normalize(vec3(-0.4, 0.6, 0.7))), 0.0);
    o = vec4(col * light * (1.0 - 0.45 * occ), 1.0);`
        : `float rim = smoothstep(0.72, 0.9, d2);
    o = vec4(mix(col * (1.0 - 0.45 * occ), vec3(0.13), rim), 1.0);`
    }
  }`;
  function program(fs) {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VS],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  const programs = { sphere: program(FS(true)), disc: program(FS(false)) };
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vaos = {},
    blocks = {};
  for (const [name, b64] of Object.entries(BLOCKS)) {
    const b = (blocks[name] = read(b64)),
      vao = (vaos[name] = gl.createVertexArray()),
      buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, b.records, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.SHORT, false, 8, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, 8, 6);
    gl.vertexAttribDivisor(2, 1);
    // the same, expanded: six vertices an atom, each carrying its record (no instancing; WebGL 1's way, and a check on
    // whether a renderer is bound by its instances rather than by its fragments)
    const CORNERS = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1],
      corners = new Float32Array(b.count * 12),
      repeated = new Uint8Array(b.count * 48);
    for (let k = 0; k < b.count; k++) {
      corners.set(CORNERS, 12 * k);
      for (let v = 0; v < 6; v++) repeated.set(b.records.subarray(8 * k, 8 * k + 8), 48 * k + 8 * v);
    }
    const flat = (vaos[name + '-expanded'] = gl.createVertexArray());
    gl.bindVertexArray(flat);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, repeated, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.SHORT, false, 8, 0);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, 8, 6);
  }
  gl.bindVertexArray(null);
  const pixel = new Uint8Array(4);
  const BEAD = 2.4; // a residue bead's radius (Å): beads 3.8 Å apart along a chain, just overlapping

  // one setting: the level (atoms or residues), the resolution (1, or 0.55 as the engine's adaptive resolution goes)
  function frames({ level, res = 1, expanded = false, count = 30, warm = 5 }) {
    const b = blocks[level],
      dpr = window.devicePixelRatio || 1,
      w = Math.round(canvas.clientWidth * dpr * res),
      h = Math.round(canvas.clientHeight * dpr * res);
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    const halfX = b.reach * 1.02,
      half = [halfX, (halfX * h) / w],
      perUnit = w / (2 * halfX),
      radius = level === 'residues' ? BEAD : 1.7,
      px = radius * perUnit,
      kind = px > 4 ? 'sphere' : 'disc',
      p = programs[kind];
    gl.useProgram(p);
    gl.uniform3fv(gl.getUniformLocation(p, 'scale'), b.scale);
    gl.uniform2fv(gl.getUniformLocation(p, 'extent'), half);
    gl.uniform1f(gl.getUniformLocation(p, 'bead'), level === 'residues' ? BEAD : 0);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(vaos[level + (expanded ? '-expanded' : '')]);
    const times = [];
    for (let f = 0; f < warm + count; f++) {
      const a = f * 0.05,
        ca = Math.cos(a),
        sa = Math.sin(a);
      gl.uniformMatrix3fv(gl.getUniformLocation(p, 'turn'), false, [ca, 0, -sa, 0, 1, 0, sa, 0, ca]);
      const t0 = performance.now();
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (expanded) gl.drawArrays(gl.TRIANGLES, 0, b.count * 6);
      else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.count);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (f >= warm) times.push(performance.now() - t0);
    }
    times.sort((x, y) => x - y);
    // fragments shaded a frame, at most (every quad's covered disc, overlaps included)
    const covered = b.count * Math.PI * px * px;
    return {
      level,
      res,
      expanded,
      size: `${w}×${h}`,
      count: b.count,
      px: +px.toFixed(1),
      kind,
      fragments: +(covered / 1e6).toFixed(2),
      median: +times[times.length >> 1].toFixed(1),
      p95: +times[Math.min(times.length - 1, Math.floor(times.length * 0.95))].toFixed(1),
    };
  }
  const SETTINGS = [
    { level: 'atoms', res: 1 },
    { level: 'atoms', res: 0.55 },
    { level: 'atoms', res: 1, expanded: true },
    { level: 'atoms', res: 0.55, expanded: true },
    { level: 'residues', res: 1 },
    { level: 'residues', res: 0.55 },
  ];
  window.benchAtoms = (count) => ({
    renderer,
    dpr: window.devicePixelRatio,
    rows: SETTINGS.map((s) => frames({ ...s, count })),
  });
  document.getElementById('run').onclick = () => {
    out.textContent = 'running…';
    setTimeout(() => {
      const r = window.benchAtoms(30);
      out.textContent =
        `${r.renderer}, ${r.dpr} device px per px\nlevel      res   size        drawn   px   M frag  median  p95 (ms); * expanded, not instanced\n` +
        r.rows
          .map((x) =>
            [
              x.level.padEnd(9) + (x.expanded ? '*' : ' '),
              String(x.res).padEnd(5),
              x.size.padEnd(11),
              x.kind.padEnd(7),
              String(x.px).padEnd(4),
              String(x.fragments).padEnd(7),
              String(x.median).padEnd(7),
              x.p95,
            ].join(' '),
          )
          .join('\n');
    }, 50);
  };
}

// ---- here: Chromium as a phone (390 × 844 CSS px at 2.75), in software and, with HW=1, on this machine's GPU
const runs = [['software (SwiftShader)', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']]];
if (process.env.HW) runs.push(['this machine’s GPU', ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']]);
for (const [name, args] of runs) {
  const browser = await chromium.launch({ args });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2.75,
    isMobile: true,
    hasTouch: true,
  });
  const tab = await context.newPage();
  await tab.goto('file://' + LK + '/test-results/bench-atoms.html');
  const r = await tab.evaluate((n) => window.benchAtoms(n), Number(process.env.FRAMES || 30));
  console.log(`\n${name}: ${r.renderer}, ${r.dpr} device px per px`);
  console.log(
    '| Level | Resolution | Canvas | Quads | Drawn as | Radius px | Fragments (M, at most) | Frame median / 95th (ms) |',
  );
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of r.rows)
    console.log(
      `| ${x.level} (${x.count}) | ${x.res} | ${x.size} | ${x.expanded ? 'expanded' : 'instanced'} | ${x.kind} | ${x.px} | ${x.fragments} | ${x.median} / ${x.p95} |`,
    );
  await browser.close();
}
