// @ts-check
// The detail add-on (lk3d 0.9.0): new materials, surface detail, the hull shape and the brighter studio, given to the
// engine as make(builders) (geometry.js, useDetail). It holds no core of its own: what it builds with, it is given (the
// core's Mesh, lathe, matrices…), and what it returns the core reads (shapes, materials, the shaders' slots, per-part
// and per-batch uniforms, environments). The ES module and the tools give it through detailed.js; a page that loads lk3d
// as a script, through dist/lk3d-detail.min.js (detail-script.js).

// The materials: [metalness, roughness, wrap], as the core's MATERIALS, and what each look does with it (LOOKS)
const MATERIALS = {
  'brushed-metal': [0.9, 0.35],
  polished: [0.95, 0.08],
  coated: [0, 0.5],
  gel: [0, 0.3, 0.5],
  clear: [0, 0.05],
};
// each material's kind for the shaders (uDet.x)
const KIND = { 'brushed-metal': 1, polished: 2, coated: 3, gel: 4, clear: 5 };

// How every material and feature draws in every look (lk3d-realism.md R2): the table the add-on's code follows, and
// what its tests hold it to (none may lack a look). pen and ink keep a drawing readable: no noise, nothing darker than
// the theme's shade step, full colour only where it means something.
export const LOOKS = {
  'brushed-metal': {
    pen: 'a light solid, as metal',
    ink: 'bands, as metal',
    studio: 'streaks across its axis',
    webgl1: 'metal',
    flat: 'metal',
  },
  polished: {
    pen: 'a light solid, one tone cooler',
    ink: 'bands, as metal',
    studio: 'crisp reflections',
    webgl1: 'metal',
    flat: 'metal',
  },
  coated: {
    pen: 'its colour at the wash',
    ink: 'bands',
    studio: 'a clear lacquer over the colour',
    webgl1: 'paint',
    flat: 'paint',
  },
  gel: {
    pen: 'a see-through wash, its outline kept',
    ink: 'see-through, no hatching',
    studio: 'a rim, light through it',
    webgl1: 'a see-through tint',
    flat: 'a see-through tint',
  },
  clear: {
    pen: 'see-through, one highlight stroke',
    ink: 'see-through, one highlight stroke, no hatching',
    studio: 'glass, refracting 0.6',
    webgl1: 'a see-through tint',
    flat: 'a see-through tint',
  },
  subsurface: {
    pen: 'nothing',
    ink: 'nothing',
    studio: 'light wrapping round, through thin edges',
    webgl1: 'nothing',
    flat: 'nothing',
  },
};
export const LOOK_NAMES = ['pen', 'ink', 'studio', 'webgl1', 'flat'];
/** what a looks table lacks: ["material: look", …] (none for the add-on's own) */
export const lookGaps = (/** @type {Record<string, Record<string, string>>} */ table) =>
  Object.entries(table).flatMap(([name, looks]) =>
    LOOK_NAMES.filter((look) => !looks[look]).map((look) => `${name}: ${look}`),
  );

// ---- the shaders' slots (shaders.js fills them before compiling)
// declarations: the part's kind and coat (uDet), its brushed axis in the world (uAxis), its subsurface colour (uSub)
// and seams: up to 16 planes in the shape's own frame (uSeam: normal, offset), uSeamW (width, depth, how many, pen),
// uLocal from the batch's coordinates to that frame; seam() is how much of a groove a fragment is in (0 to 1)
const MATERIAL = `uniform vec4 uDet; uniform vec3 uAxis; uniform vec4 uSub;
uniform vec4 uSeam[16]; uniform vec4 uSeamW; uniform mat4 uLocal;
uniform sampler2D uTexD; uniform vec4 uTexP;
float seam() {
  if (uSeamW.z < 0.5) return 0.0;
  vec3 p = (uLocal * vec4(vO, 1.0)).xyz;
  float g = 0.0;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uSeamW.z) break;
    float d = abs(dot(uSeam[i].xyz, p) - uSeam[i].w);
#ifdef GL2
    float f = fwidth(d);
#else
    float f = uSeamW.x * 0.25;
#endif
    g = max(g, 1.0 - smoothstep(uSeamW.x * 0.5, uSeamW.x * 0.5 + f, d));
  }
  return g;
}`;
// studio (WebGL 2): after the light is summed (col, linear, exposed), before tone mapping
const LIGHT = `
if (uDet.x > 0.5) {
  float k = uDet.x;
  if (k < 1.5) {
    vec3 T = normalize(uAxis - N * dot(N, uAxis)), B = cross(N, T);
    float th = dot(T, H) / 0.6, bh = dot(B, H) / 0.06;
    col += F0 * exp(-2.0 * (th * th + bh * bh) / (1.0 + NoH)) * NoL * sh * 1.6 * uExposure;
    col *= 0.93 + 0.14 * vn(vO * 40.0 * mix(vec3(1.0), vec3(0.02), vec3(equal(vec3(uDet.z), vec3(0.0, 1.0, 2.0)))));
  } else if (k > 2.5 && k < 3.5) {
    float ac = 0.0025, Fc = 0.04 + 0.96 * pow(1.0 - VoH, 5.0), Fe = (0.04 + 0.96 * pow(1.0 - NoV, 5.0)) * uDet.y;
    float Dc = ac * ac / (3.14159 * pow(NoH * NoH * (ac * ac - 1.0) + 1.0, 2.0));
    col = col * (1.0 - Fe) + (Dc * 0.25 / max(VoH * VoH, 1e-3) * Fc * uDet.y * NoL * 2.6 * sh + env(R, 0.05 * uEnvMax) * Fe) * uExposure;
  } else if (k > 3.5 && k < 4.5) {
    al = mix(al, 1.0, pow(1.0 - NoV, 3.0) * 0.6);
  }
}
// a texture projected in the shape's own frame (uTexP: 1 plane, 2 cylinder, 3 box; its axis; repeats a unit; strength),
// in place of the part's colour where it shows
if (uTexP.x > 0.5) {
  vec3 q = (uLocal * vec4(vO, 1.0)).xyz, n = abs(normalize(cross(dFdx(q), dFdy(q))));
  int ax = int(uTexP.y + 0.5);
  if (uTexP.x > 2.5) ax = n.x > n.y && n.x > n.z ? 0 : n.y > n.z ? 1 : 2;
  vec3 rr = ax == 0 ? q.yzx : ax == 1 ? q.zxy : q;
  vec2 uv = uTexP.x > 1.5 && uTexP.x < 2.5 ? vec2(atan(rr.x, rr.y) / 6.28318 * 4.0, rr.z) : rr.xy;
  vec3 t = toLinear(texture2D(uTexD, uv * uTexP.z).rgb);
  col *= mix(vec3(1.0), t / max(toLinear(C), vec3(0.02)), uTexP.w);
}
col *= 1.0 - clamp(0.35 + uSeamW.y * 15.0, 0.35, 0.75) * seam();
if (uSub.w > 0.5) col += toLinear(uSub.rgb) * (0.18 * max(0.0, 0.6 - NoL) + 0.6 * pow(max(dot(V, -L), 0.0), 4.0) * (1.0 - NoV)) * sh * uExposure;
// a rim light from behind and above (specular and wrap, no shadow), and a floor under the dark tones: a minimum of
// ambient light, so no lit part sinks into the dark
{
  vec3 Lr = normalize(-V + vec3(0.0, 0.9, 0.0));
  float rim = pow(1.0 - NoV, 3.0) * max(dot(N, Lr) + 0.3, 0.0) / 1.3;
  col += (F0 + diffC * 0.5) * rim * 0.9 * uExposure;
  col = max(col, diffC * 0.25 * ao * uExposure);
}
`;
// the studio environment (env and prefilter shaders): rectangular softboxes with sharper edges in place of the round
// ones, so that polished and clear parts show window-like highlights; a pale cyclorama for env: 'bright' (a light sky)
const ENV = `
float softbox(vec3 R, vec3 D, vec2 hs) {
  float f = dot(R, D);
  if (f <= 0.0) return 0.0;
  vec3 r = normalize(cross(D, vec3(0.0, 1.0, 0.0))), u = cross(r, D);
  vec2 p = abs(vec2(dot(R, r), dot(R, u)) / f);
  return (1.0 - smoothstep(hs.x, hs.x * 1.08, p.x)) * (1.0 - smoothstep(hs.y, hs.y * 1.08, p.y));
}
vec3 studioBoxes(vec3 R) {
  float pale = step(0.5, uSky.g);
  vec3 c = mix(uSky * mix(0.075, 0.72, pale), uSky, smoothstep(-0.05, 0.85, R.y));
  c += uKey * softbox(R, normalize(vec3(-0.55, 0.55, 0.65)), vec2(0.36, 0.24));
  c += uFill * softbox(R, normalize(vec3(0.75, 0.25, -0.45)), vec2(0.26, 0.18));
  float hz = (R.y - 0.12) * 9.0; c += (uSky.r + uSky.g + uSky.b) * mix(1.29, 0.2, pale) * exp(-hz * hz);
  return c;
}
#define studio studioBoxes
`;
// a pale cyclorama, its stage behind it, for light pages
const BRIGHT = {
  sky: [0.82, 0.84, 0.87],
  key: [5.4, 5.3, 5.1],
  fill: [2.2, 2.4, 2.6],
  bg: 'radial-gradient(ellipse at 50% 35%, #f6f7f9 0%, #e6e8ec 70%, #d8dbe0 100%)',
};
// pen: polished one tone cooler; clear one fixed highlight stroke
const PEN = `
if (uSeamW.w > 0.5 && al > 0.99) col = mix(col, uColor, seam());
if (uDet.x > 1.5 && uDet.x < 2.5) col *= vec3(0.96, 0.98, 1.02);
if (uDet.x > 4.5) col = mix(col, vec3(1.0), smoothstep(0.93, 0.95, dot(N, normalize(vec3(-0.5, 0.6, 0.6)))));
`;
// ink: gel and clear without hatching (their colour lit in bands, the paper's grain), clear's highlight stroke inked
const INK = `
if (uSeamW.w > 0.5 && al > 0.99) col = mix(col, uColor, seam());
if (uDet.x > 3.5) {
  col = mix(C * lit + vec3(0.06) * rim, uPaper, 0.08);
  if (uDet.x > 4.5) col = mix(col, uPaper, smoothstep(0.93, 0.95, dot(N, normalize(vec3(-0.5, 0.6, 0.6)))));
}
`;

// ---- shapes (R3): a hull, a bevel on box and extrude, a shade on any shape; each in the shape's own frame
const D2R = Math.PI / 180,
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null;
  };
// a hull: one closed body along x, rows [x, top, bottom, half-width], each an ellipse round x (0°: the top, 90°: +z);
// window {x, angle}: a hole through it (the pane, a shape of its own, is that piece alone)
function hull(/** @type {any} */ B, /** @type {number[][]} */ rows, /** @type {any} */ shape, /** @type {any} */ o) {
  const win = shape.window,
    seg = shape.seg || Math.max(12, Math.round(48 * (o.q ?? 1))),
    angles = new Set(Array.from({ length: seg }, (_, k) => (360 * k) / seg));
  const at = (/** @type {number[][]} */ list, /** @type {number} */ x) => {
    // (a row between two of a list: each number in proportion)
    let k = 0;
    while (k < list.length - 2 && list[k + 1][0] < x) k++;
    const [a, b] = [list[k], list[k + 1]],
      t = (x - a[0]) / (b[0] - a[0] || 1);
    return a.map((v, j) => v + (b[j] - v) * t);
  };
  let profile = rows;
  // smooth: a curve through the rows (Catmull-Rom, a few rows between each two given), not straight lines between them
  if (shape.smooth && rows.length > 2) {
    const steps = Math.max(2, Math.round(6 * (o.q ?? 1))),
      row = (/** @type {number} */ k) => rows[Math.max(0, Math.min(rows.length - 1, k))];
    profile = [];
    for (let k = 0; k < rows.length - 1; k++)
      for (let j = 0; j < steps; j++) {
        const t = j / steps,
          [p0, p1, p2, p3] = [row(k - 1), row(k), row(k + 1), row(k + 2)];
        profile.push(
          p1.map((v, i) => {
            const c =
              0.5 *
              (2 * v +
                (-p0[i] + p2[i]) * t +
                (2 * p0[i] - 5 * v + 4 * p2[i] - p3[i]) * t * t +
                (-p0[i] + 3 * v - 3 * p2[i] + p3[i]) * t * t * t);
            return i === 3 ? Math.max(0, c) : c;
          }),
        );
      }
    profile.push(rows[rows.length - 1]);
    // (the top kept above the bottom, a curve's overshoot between two close rows)
    for (const r of profile) if (r[1] < r[2]) r[1] = r[2] = (r[1] + r[2]) / 2;
  }
  const given = profile;
  if (win) {
    for (const a of win.angle) angles.add(((a % 360) + 360) % 360);
    profile = [
      ...rows,
      ...win.x.filter((x) => x > rows[0][0] && x < rows[rows.length - 1][0]).map((x) => at(given, x)),
    ].sort((p, q) => p[0] - q[0]);
  }
  const ring = [...angles].sort((a, b) => a - b),
    point = (/** @type {number[]} */ [x, top, bottom, half], /** @type {number} */ deg) => [
      x,
      (top + bottom) / 2 + ((top - bottom) / 2) * Math.cos(deg * D2R),
      half * Math.sin(deg * D2R),
    ],
    mesh = new B.Mesh(),
    ids = profile.map((row, i) =>
      ring.map((deg) => {
        const p = point(row, deg),
          // (the normal across the ring and along the profile; at a point end, along x)
          around = [0, (-(row[1] - row[2]) / 2) * Math.sin(deg * D2R), row[3] * Math.cos(deg * D2R)],
          along = sub(
            point(profile[Math.min(i + 1, profile.length - 1)], deg),
            point(profile[Math.max(i - 1, 0)], deg),
          ),
          n = unit(cross(around, along)) || [i ? 1 : -1, 0, 0];
        return mesh.vertex(p, n);
      }),
    );
  const inWindow = (i, j) => {
    if (!win) return false;
    const x = (profile[i][0] + profile[i + 1][0]) / 2,
      a = (ring[j] + (ring[j + 1] ?? ring[j] + 360)) / 2 / 1,
      [from, to] = win.angle.map((v) => ((v % 360) + 360) % 360);
    return x > win.x[0] && x < win.x[1] && (from <= to ? a > from && a < to : a > from || a < to);
  };
  for (let i = 0; i < profile.length - 1; i++)
    for (let j = 0; j < ring.length; j++)
      if (inWindow(i, j) === !!shape.pane) {
        const k = (j + 1) % ring.length;
        mesh.quad(ids[i][j], ids[i + 1][j], ids[i + 1][k], ids[i][k]);
      }
  return mesh;
}
// a box with rounded edges of radius r, in two or four segments (by quality): each face a grid whose borders, where it
// meets the next face, run along the middle of the bevels; those borders are marked, so pen draws one line for each
// edge of the sharp box
function bevelBox(
  /** @type {any} */ B,
  /** @type {number[]} */ size,
  /** @type {number} */ radius,
  /** @type {any} */ o,
) {
  const h = size.map((v) => v / 2),
    r = Math.min(radius, ...h.map((v) => v * 0.999)),
    steps = (o.q ?? 1) >= 0.6 ? 2 : 1,
    band = Array.from({ length: steps }, (_, j) => Math.tan(((j + 1) * 45 * D2R) / steps)),
    samples = h.map((v) => [
      ...band.map((t) => -(v - r) - r * t).reverse(),
      -(v - r),
      v - r,
      ...band.map((t) => v - r + r * t),
    ]),
    mesh = new B.Mesh(),
    marks = [];
  for (let a = 0; a < 3; a++)
    for (const s of [-1, 1]) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3],
        grid = samples[b].map((u) =>
          samples[c].map((v) => {
            const p = [0, 0, 0];
            p[a] = s * h[a];
            p[b] = u;
            p[c] = v;
            const q = p.map((x, i) => Math.max(-(h[i] - r), Math.min(h[i] - r, x))),
              n = unit(sub(p, q)) || [0, 0, 0];
            return mesh.vertex(
              q.map((x, i) => x + r * n[i]),
              n,
            );
          }),
        );
      const last = grid.length - 1,
        end = grid[0].length - 1;
      for (let i = 0; i < last; i++)
        for (let j = 0; j < end; j++) mesh.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
      for (let i = 0; i < last; i++) marks.push(grid[i][0], grid[i + 1][0], grid[i][end], grid[i + 1][end]);
      for (let j = 0; j < end; j++) marks.push(grid[0][j], grid[0][j + 1], grid[last][j], grid[last][j + 1]);
    }
  mesh.marks = marks;
  return mesh;
}
// an extrude whose two rims are rounded (radius r, two or four segments): the side wall, the rounded rims, and the caps
// (the core's extrude of the outline drawn in by r, its caps alone); the rims' middle rows marked
function bevelExtrude(
  /** @type {any} */ B,
  /** @type {any} */ value,
  /** @type {number} */ radius,
  /** @type {any} */ o,
) {
  let outline = value.outline;
  const depth = value.depth ?? 0.2,
    area = outline.reduce(
      (sum, p, k) => sum + p[0] * outline[(k + 1) % outline.length][1] - outline[(k + 1) % outline.length][0] * p[1],
      0,
    );
  if (area < 0) outline = outline.slice().reverse();
  const n = outline.length,
    r = Math.min(radius, depth * 0.499),
    steps = (o.q ?? 1) >= 0.6 ? 4 : 2,
    normal = (k) => {
      const [a, b] = [outline[k], outline[(k + 1) % n]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
    },
    // each corner drawn in by d, along the bisector of its two edges' outward normals (mitred)
    inset = (d) =>
      outline.map((p, k) => {
        const [m1, m2] = [normal((k + n - 1) % n), normal(k)],
          m = [m1[0] + m2[0], m1[1] + m2[1]],
          l = Math.hypot(m[0], m[1]) || 1,
          cos = (m[0] * m1[0] + m[1] * m1[1]) / l || 1;
        return [p[0] - (m[0] / l) * (d / cos), p[1] - (m[1] / l) * (d / cos)];
      }),
    mesh = new B.Mesh(),
    marks = [],
    // the rows from the bottom cap's rim, round the bottom bevel, up the wall and round the top one: [inset, z, cos, sin]
    rows = [
      ...Array.from({ length: steps + 1 }, (_, k) => {
        const f = (90 - (90 * k) / steps) * D2R;
        return [r * (1 - Math.cos(f)), -depth / 2 + r - r * Math.sin(f), Math.cos(f), -Math.sin(f)];
      }),
      ...Array.from({ length: steps + 1 }, (_, k) => {
        const f = ((90 * k) / steps) * D2R;
        return [r * (1 - Math.cos(f)), depth / 2 - r + r * Math.sin(f), Math.cos(f), Math.sin(f)];
      }),
    ],
    rings = rows.map(([d]) => inset(d));
  for (let k = 0; k < n; k++) {
    const e = normal(k),
      ids = rows.map(([, z, c, s], i) =>
        [k, (k + 1) % n].map((v) => mesh.vertex([rings[i][v][0], rings[i][v][1], z], [e[0] * c, e[1] * c, s])),
      );
    for (let i = 0; i < rows.length - 1; i++) mesh.quad(ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0]);
    for (const i of [steps / 2, rows.length - 1 - steps / 2]) marks.push(ids[i][0], ids[i][1]);
  }
  // the caps: the core's extrude of the drawn-in outline, its top and bottom faces only
  const caps = B.SHAPES.extrude({ outline: inset(r), depth }, {}, o),
    map = new Map();
  for (let t = 0; t < caps.indices.length; t += 3) {
    const tri = [caps.indices[t], caps.indices[t + 1], caps.indices[t + 2]];
    if (tri.some((v) => Math.abs(caps.normals[3 * v + 2]) < 0.5)) continue;
    const [a, b, c] = tri.map((v) => {
      if (!map.has(v))
        map.set(v, mesh.vertex(caps.positions.slice(3 * v, 3 * v + 3), caps.normals.slice(3 * v, 3 * v + 3)));
      return map.get(v);
    });
    mesh.triangle(a, b, c);
  }
  mesh.marks = marks;
  return mesh;
}
// colour across a shape along one of its axes (2 to 4 stops, low end to high), as vertex colours; at the pen look's
// wash (0.4 of the part's: the shaders draw a vertex colour at 0.7 of its alpha)
function shade(/** @type {any} */ mesh, /** @type {any} */ spec) {
  const axis = { x: 0, y: 1, z: 2 }[spec.along || 'y'],
    stops = spec.colors.map((hex) =>
      [1, 3, 5].map((k) => parseInt(hex.length === 4 ? hex[(k + 1) / 2].repeat(2) : hex.slice(k, k + 2), 16)),
    ),
    values = [];
  for (let k = 0; k < mesh.count; k++) values.push(mesh.positions[3 * k + axis]);
  const low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  mesh.colors = [];
  for (const v of values) {
    const t = ((v - low) / span) * (stops.length - 1),
      i = Math.min(stops.length - 2, Math.floor(t)),
      f = t - i;
    mesh.colors.push(
      ...stops[i].map((c, j) => Math.round(c + (stops[i + 1][j] - c) * f)),
      Math.round((0.4 / 0.7) * 255),
    );
  }
  return mesh;
}

// a shape's seams as planes [nx, ny, nz, offset], in its own frame: rings across x, meridians through the x axis (a
// meridian's plane carries its opposite too: angles a and a + 180 are one plane), and planes given; at most 16
export function seamPlanes(/** @type {any} */ spec) {
  const planes = (spec.rings || []).map((/** @type {number} */ x) => [1, 0, 0, x]),
    m = spec.meridians,
    angles = Array.isArray(m) ? m : m ? Array.from({ length: m }, (_, k) => (360 * k) / m) : [],
    seen = new Set();
  for (const a of angles) {
    const key = Math.round((((a % 180) + 180) % 180) * 1000);
    if (seen.has(key)) continue;
    seen.add(key);
    planes.push([0, -Math.sin(a * D2R), Math.cos(a * D2R), 0]);
  }
  for (const p of spec.planes || []) {
    const n = unit(p.normal) || [1, 0, 0];
    planes.push([...n, p.offset || 0]);
  }
  return planes.slice(0, 16);
}

// A scene's texture as a WebGL texture, decoded off the main thread once for each context (createImageBitmap, as a
// model's maps are); null until it is ready, and for good if it cannot be decoded (the part's colour then shows)
const decoded = new WeakMap();
function texture(
  /** @type {WebGLRenderingContext} */ gl,
  /** @type {string} */ name,
  /** @type {any} */ given,
  /** @type {() => void} */ redraw,
) {
  if (!given || typeof given.data !== 'string' || typeof createImageBitmap !== 'function') return null;
  const mine = decoded.get(gl) || new Map();
  decoded.set(gl, mine);
  if (mine.has(name)) return mine.get(name);
  mine.set(name, null);
  const g = /** @type {any} */ (gl);
  g.lk3dPending = (g.lk3dPending | 0) + 1; // (fig.ready waits for it, as for a model's maps)
  const bytes = Uint8Array.from(atob(given.data), (c) => c.charCodeAt(0));
  createImageBitmap(new Blob([bytes], { type: 'image/webp' }))
    .then((bitmap) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      mine.set(name, tex);
    })
    .catch(() => {}) // (not a picture it can read: the part keeps its colour)
    .finally(() => {
      g.lk3dPending--;
      if (redraw) redraw();
    });
  return null;
}

/** @param {any} builders the core's builders (Mesh, M, SHAPES) @returns {Record<string, any>} what the add-on adds */
export function make(builders) {
  const axes = { x: 0, y: 1, z: 2 },
    shapes = {
      hull: (/** @type {any} */ rows, /** @type {any} */ shape, /** @type {any} */ o) => {
        const mesh = hull(builders, rows, shape, o);
        return shape.shade ? shade(mesh, shape.shade) : mesh;
      },
    };
  // every core shape, with its bevel (box, extrude) and its shade
  for (const [kind, build] of Object.entries(builders.SHAPES))
    shapes[kind] = (/** @type {any} */ value, /** @type {any} */ shape, /** @type {any} */ o) => {
      const mesh =
        shape.bevel && kind === 'box'
          ? bevelBox(builders, value, shape.bevel, o)
          : shape.bevel && kind === 'extrude'
            ? bevelExtrude(builders, value, shape.bevel, o)
            : build(value, shape, o);
      return shape.shade ? shade(mesh, shape.shade) : mesh;
    };
  return {
    shapes,
    materials: MATERIALS,
    slots: { material: MATERIAL, light: LIGHT, pen: PEN, ink: INK, env: ENV },
    env: { bright: BRIGHT },
    // a batch's seams (a shape with seams is a batch of its own, out of the groups), or none
    perBatch(
      /** @type {WebGLRenderingContext} */ gl,
      /** @type {any} */ prog,
      /** @type {any} */ batch,
      /** @type {any} */ part,
      /** @type {() => void} */ redraw,
    ) {
      const u = prog.uniforms;
      if (u.uTexP) {
        const t = batch.detailShape && batch.detailShape.texture,
          ready = t && texture(gl, t.name, batch.textures && batch.textures[t.name], redraw);
        gl.uniform4f(
          u.uTexP,
          ready ? { plane: 1, cylinder: 2, box: 3 }[t.project] || 0 : 0,
          axes[t?.axis || 'z'] ?? 2,
          t?.scale ?? 1,
          t?.strength ?? 1,
        );
        if (ready) {
          gl.activeTexture(gl.TEXTURE7);
          gl.bindTexture(gl.TEXTURE_2D, ready);
          gl.uniform1i(u.uTexD, 7);
          gl.activeTexture(gl.TEXTURE0);
        }
        if (ready && u.uLocal) gl.uniformMatrix4fv(u.uLocal, false, batch.local);
      }
      if (!u.uSeamW) return;
      const spec = batch.detailShape && batch.detailShape.seams,
        planes = spec ? seamPlanes(spec) : [];
      gl.uniform4f(
        u.uSeamW,
        spec ? (spec.width ?? 0.02) : 0,
        spec ? (spec.depth ?? 0.01) : 0,
        planes.length,
        spec && spec.pen ? 1 : 0,
      );
      if (!planes.length) return;
      const data = new Float32Array(64);
      planes.forEach((p, k) => data.set(p, 4 * k));
      gl.uniform4fv(u['uSeam[0]'] || u.uSeam, data);
      gl.uniformMatrix4fv(u.uLocal, false, batch.local);
    },
    // a part's kind, coat, axis (in the world: its matrix's column) and subsurface colour, before it is drawn
    perPart(/** @type {WebGLRenderingContext} */ gl, /** @type {any} */ prog, /** @type {any} */ part) {
      const u = prog.uniforms;
      // (the texture's sampler on a unit of its own, always: left on unit 0 it would meet the shadow map's depth texture,
      // and WebGL would refuse every draw)
      if (u.uTexD) gl.uniform1i(u.uTexD, 7);
      if (!u.uDet) return;
      const a = axes[part.axis] || 0;
      gl.uniform4f(u.uDet, KIND[part.material] || 0, part.coat ?? 1, a, 0);
      const m = part.matrix,
        c = 4 * a,
        x = m ? m[c] : 1,
        y = m ? m[c + 1] : 0,
        z = m ? m[c + 2] : 0,
        l = Math.hypot(x, y, z) || 1;
      if (u.uAxis) gl.uniform3f(u.uAxis, x / l, y / l, z / l);
      const s = part.subsurface;
      if (u.uSub) gl.uniform4f(u.uSub, s ? s[0] : 0, s ? s[1] : 0, s ? s[2] : 0, s ? 1 : 0);
    },
  };
}
