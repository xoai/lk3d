// @ts-check
// Structures from the PDB for lk3d (lk3d-realism.md R7): an mmCIF or PDB file read, its atoms grouped into a scene's
// parts by chain and residue range, and written as a surface (a .glb: one mesh a group, a Gaussian density's isosurface)
// or as atoms or residue beads (an .lka block). Tools only (lk3d atoms, bin/lk3d.mjs): never in dist/ or a page's script.
//   readStructure(text, name) → { atoms, deposited, computed }
//   prepare(structure, groups, { as, up, scale, license }) → { file: bytes, kind, report }

// ---- reading
// a CIF value list split into tokens: words, 'quoted' and "quoted" values (an atom name C4' is written "C4'")
function tokens(line) {
  const out = [],
    re = /'((?:[^']|'(?!\s|$))*)'(?=\s|$)|"((?:[^"]|"(?!\s|$))*)"(?=\s|$)|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
/** @typedef {{ group: string, name: string, comp: string, element: string, chain: string, seq: number, x: number, y: number, z: number, model: number }} Atom */
/** @returns {Atom[]} */
function readCIF(text) {
  const lines = text.split('\n');
  let k = lines.findIndex((l, i) => l.trim() === 'loop_' && (lines[i + 1] || '').startsWith('_atom_site.'));
  if (k < 0) throw new Error('no _atom_site loop: not an mmCIF file of atoms');
  const columns = [];
  for (k++; lines[k].startsWith('_atom_site.'); k++) columns.push(lines[k].trim().slice('_atom_site.'.length));
  const at = (name, ...others) => [name, ...others].map((n) => columns.indexOf(n)).find((i) => i >= 0) ?? -1;
  const col = {
    group: at('group_PDB'),
    name: at('auth_atom_id', 'label_atom_id'),
    comp: at('auth_comp_id', 'label_comp_id'),
    element: at('type_symbol'),
    chain: at('auth_asym_id', 'label_asym_id'),
    seq: at('auth_seq_id', 'label_seq_id'),
    x: at('Cartn_x'),
    y: at('Cartn_y'),
    z: at('Cartn_z'),
    model: at('pdbx_PDB_model_num'),
    alt: at('label_alt_id'),
  };
  const out = [];
  for (; k < lines.length && /^(ATOM|HETATM)\s/.test(lines[k]); k++) {
    const r = tokens(lines[k]);
    if (col.alt >= 0 && !['.', '?', 'A'].includes(r[col.alt])) continue; // (one of each atom's alternate places)
    out.push({
      group: r[col.group],
      name: r[col.name],
      comp: r[col.comp],
      element: (r[col.element] || '').toUpperCase(),
      chain: r[col.chain],
      seq: +r[col.seq],
      x: +r[col.x],
      y: +r[col.y],
      z: +r[col.z],
      model: col.model >= 0 ? +r[col.model] : 1,
    });
  }
  return out;
}
/** @returns {Atom[]} */
function readPDB(text) {
  let model = 1;
  const out = [];
  for (const l of text.split('\n')) {
    if (l.startsWith('MODEL')) model = +l.slice(10, 14) || model;
    if (!/^(ATOM {2}|HETATM)/.test(l)) continue;
    const alt = l[16];
    if (alt !== ' ' && alt !== 'A') continue;
    out.push({
      group: l.slice(0, 6).trim(),
      name: l.slice(12, 16).trim(),
      comp: l.slice(17, 20).trim(),
      chain: l[21].trim(),
      seq: +l.slice(22, 26),
      x: +l.slice(30, 38),
      y: +l.slice(38, 46),
      z: +l.slice(46, 54),
      model,
      element: (l.slice(76, 78).trim() || l.slice(12, 14).trim().replace(/\d/g, '')).toUpperCase(),
    });
  }
  return out;
}
/** a structure from a file's text: its atoms (model 1), how many the file deposits, and whether it is a computed model */
export function readStructure(text, name = '') {
  const cif = /^\s*data_/m.test(text) && text.includes('_atom_site.'),
    read = cif ? readCIF(text) : readPDB(text),
    first = read.length ? read[0].model : 1,
    all = read.filter((a) => a.model === first); // (an NMR entry's first model)
  return {
    atoms: all,
    deposited: all.length,
    // (ModelCIF, an AlphaFold DB entry: a computed model, under its own licence)
    computed: /^_ma_/m.test(text) || /^data_AF-/m.test(text) || /^AF-/i.test(name),
  };
}

// ---- which atoms are kept
const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O']);
const NUCLEOTIDE = /^D?[ACGTUI]$/;
/** the atoms kept: no hydrogens, waters or lone ions; a HETATM residue in a polymer chain (a modified residue) kept;
 * ligands kept and listed */
export function keep(atoms) {
  const heavy = atoms.filter((a) => a.element !== 'H' && a.element !== 'D' && !WATER.has(a.comp)),
    polymer = new Set(heavy.filter((a) => a.group === 'ATOM').map((a) => a.chain)),
    residues = new Map();
  for (const a of heavy) {
    const key = `${a.chain}:${a.seq}:${a.comp}`;
    residues.set(key, [...(residues.get(key) || []), a]);
  }
  const kept = [],
    ligands = new Set();
  for (const [key, list] of residues) {
    const het = list.every((a) => a.group === 'HETATM');
    if (het && list.length === 1) continue; // (a lone ion)
    if (het && !polymer.has(list[0].chain)) ligands.add(key.split(':')[2]);
    kept.push(...list);
  }
  return { kept, ligands: [...ligands].sort() };
}

// ---- groups: part ids to chains and residue ranges ("A", "A:1-48", "G:209-272")
function parseGroups(groups) {
  return Object.entries(groups).map(([id, specs]) => ({
    id,
    match: [specs].flat().map((spec) => {
      const m = /^([^:]+)(?::(-?\d+)(?:-(-?\d+))?)?$/.exec(String(spec).trim());
      if (!m) throw new Error(`group ${id}: "${spec}" is not a chain or a chain:from-to range`);
      return {
        chain: m[1],
        from: m[2] == null ? -Infinity : +m[2],
        to: m[3] == null ? (m[2] == null ? Infinity : +m[2]) : +m[3],
      };
    }),
  }));
}
/** each kept atom's group (its index); refused: an atom in no group, a group that matches no atom, more than 32 */
export function assign(kept, groups) {
  const parsed = parseGroups(groups);
  if (parsed.length > 32) throw new Error(`${parsed.length} groups: at most 32`);
  const counts = parsed.map(() => 0),
    which = kept.map((a) => {
      const g = parsed.findIndex((p) => p.match.some((m) => m.chain === a.chain && a.seq >= m.from && a.seq <= m.to));
      if (g >= 0) counts[g]++;
      return g;
    });
  const orphans = kept.filter((_, k) => which[k] < 0);
  if (orphans.length) {
    const first = orphans[0];
    throw new Error(
      `${orphans.length} atoms are in no group (the first: ${first.name} of ${first.comp} ${first.chain}:${first.seq}): give every chain and residue range a group`,
    );
  }
  const empty = parsed.filter((_, g) => !counts[g]).map((p) => p.id);
  if (empty.length)
    throw new Error(`the group ${empty.join(', ')} matches no atom: check its chains and residue ranges`);
  return { which, ids: parsed.map((p) => p.id), counts };
}

// ---- placing: --up A:B turns the axis from group A's centre to group B's onto +y; --scale (0.1: Å to nm)
function placing(points, which, ids, up, scale) {
  const centre = (g) => {
    const list = points.filter((_, k) => g == null || which[k] === g);
    return [0, 1, 2].map((i) => list.reduce((s, p) => s + p[i], 0) / list.length);
  };
  const middle = centre(null);
  let rotate = (p) => p;
  if (up) {
    const [a, b] = up.split(':').map((id) => ids.indexOf(id));
    if (a < 0 || b < 0) throw new Error(`--up ${up}: name two groups`);
    const [ca, cb] = [centre(a), centre(b)],
      d = cb.map((v, i) => v - ca[i]),
      l = Math.hypot(...d),
      v = d.map((x) => x / l),
      // (Rodrigues: the rotation taking v onto +y)
      axis = [-v[2], 0, v[0]], // (v × y)
      s = Math.hypot(...axis),
      c = v[1];
    if (s > 1e-9) {
      const k = axis.map((x) => x / s);
      rotate = (p) => {
        const dot = k[0] * p[0] + k[1] * p[1] + k[2] * p[2],
          cross = [k[1] * p[2] - k[2] * p[1], k[2] * p[0] - k[0] * p[2], k[0] * p[1] - k[1] * p[0]];
        return [0, 1, 2].map((i) => p[i] * c + cross[i] * s + k[i] * dot * (1 - c));
      };
    } else if (c < 0) rotate = (p) => [p[0], -p[1], -p[2]];
  }
  return points.map((p) => rotate(p.map((v, i) => v - middle[i])).map((v) => v * scale));
}

// ---- a surface: a Gaussian density over the heavy atoms on a grid, its isosurface by surface nets
function surface(points, step = 2, sigma = 1.5, iso = 0.35) {
  const low = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])) - 3 * sigma - step),
    high = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])) + 3 * sigma + step),
    n = [0, 1, 2].map((i) => Math.ceil((high[i] - low[i]) / step) + 1),
    field = new Float32Array(n[0] * n[1] * n[2]),
    index = (i, j, k) => i + n[0] * (j + n[1] * k),
    reach = Math.ceil((3 * sigma) / step);
  for (const p of points) {
    const c = [0, 1, 2].map((a) => Math.round((p[a] - low[a]) / step));
    for (let k = c[2] - reach; k <= c[2] + reach; k++)
      for (let j = c[1] - reach; j <= c[1] + reach; j++)
        for (let i = c[0] - reach; i <= c[0] + reach; i++) {
          const g = [low[0] + i * step, low[1] + j * step, low[2] + k * step],
            d2 = (g[0] - p[0]) ** 2 + (g[1] - p[1]) ** 2 + (g[2] - p[2]) ** 2;
          field[index(i, j, k)] += Math.exp(-d2 / (2 * sigma * sigma));
        }
  }
  const at = (i, j, k) => field[index(i, j, k)] - iso,
    grad = (p) => {
      const f = (x, y, z) => {
        const g = [(x - low[0]) / step, (y - low[1]) / step, (z - low[2]) / step].map((v, a) =>
            Math.max(0, Math.min(n[a] - 1.001, v)),
          ),
          [i, j, k] = g.map(Math.floor),
          [u, v, w] = g.map((x, a) => x - [i, j, k][a]);
        let s = 0;
        for (const [di, dj, dk] of [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
          [1, 1, 0],
          [0, 0, 1],
          [1, 0, 1],
          [0, 1, 1],
          [1, 1, 1],
        ])
          s += field[index(i + di, j + dj, k + dk)] * (di ? u : 1 - u) * (dj ? v : 1 - v) * (dk ? w : 1 - w);
        return s;
      };
      const e = step * 0.5;
      return [
        f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]),
        f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]),
        f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e),
      ];
    };
  // a vertex in each cell the surface crosses: the mean of the crossings on its edges
  const cellVertex = new Int32Array((n[0] - 1) * (n[1] - 1) * (n[2] - 1)).fill(-1),
    cellIndex = (i, j, k) => i + (n[0] - 1) * (j + (n[1] - 1) * k),
    positions = [],
    normals = [],
    indices = [];
  const corners = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    edges = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const v = corners.map(([a, b, c]) => at(i + a, j + b, k + c));
        if (v.every((x) => x > 0) || v.every((x) => x <= 0)) continue;
        const sum = [0, 0, 0];
        let count = 0;
        for (const [a, b] of edges)
          if (v[a] > 0 !== v[b] > 0) {
            const t = v[a] / (v[a] - v[b]);
            for (let x = 0; x < 3; x++) sum[x] += corners[a][x] + (corners[b][x] - corners[a][x]) * t;
            count++;
          }
        const p = [
            low[0] + (i + sum[0] / count) * step,
            low[1] + (j + sum[1] / count) * step,
            low[2] + (k + sum[2] / count) * step,
          ],
          g = grad(p),
          l = Math.hypot(...g) || 1;
        cellVertex[cellIndex(i, j, k)] = positions.length / 3;
        positions.push(...p);
        normals.push(-g[0] / l, -g[1] / l, -g[2] / l);
      }
  // a quad across each grid edge the surface crosses, joining the four cells round it, turned to face outwards
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++)
        for (const [axis, du, dv] of /** @type {[number, number[], number[]][]} */ ([
          [0, [0, 1, 0], [0, 0, 1]],
          [1, [0, 0, 1], [1, 0, 0]],
          [2, [1, 0, 0], [0, 1, 0]],
        ])) {
          const o = [i, j, k],
            next = o.map((x, a) => x + (a === axis ? 1 : 0));
          if (next[axis] >= n[axis]) continue;
          const a0 = at(i, j, k) > 0,
            a1 = at(...next) > 0;
          if (a0 === a1) continue;
          const cell = (s, t) => {
            const c = o.map((x, a) => x - du[a] * s - dv[a] * t);
            return c.some((x, a) => x < 0 || x >= n[a] - 1) ? -1 : cellVertex[cellIndex(...c)];
          };
          const q = [cell(0, 0), cell(1, 0), cell(1, 1), cell(0, 1)];
          if (q.some((x) => x < 0)) continue;
          if (a0) indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else indices.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
  return { positions, normals, indices };
}

// bytes joined, and text as bytes (no Node Buffer: this module is plain JavaScript)
const join = (/** @type {Uint8Array[]} */ parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
};
const utf8 = (/** @type {string} */ text) => new TextEncoder().encode(text);

// ---- a GLB of named meshes (one node each), unsimplified; its header's counts in asset.extras.lk3d
export function writeGLB(/** @type {any[]} */ meshes, /** @type {any} */ extras) {
  /** @type {any[]} */ const views = [],
    /** @type {any[]} */ accessors = [],
    /** @type {Uint8Array[]} */ chunks = [];
  let offset = 0;
  const add = (/** @type {Float32Array | Uint32Array} */ array, target, type, componentType, count, minmax = {}) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      pad = (4 - (bytes.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes, new Uint8Array(pad));
    offset += bytes.length + pad;
    accessors.push({ bufferView: views.length - 1, componentType, count, type, ...minmax });
    return accessors.length - 1;
  };
  const nodes = [],
    gltfMeshes = [];
  for (const { name, positions, normals, indices } of meshes) {
    const p = new Float32Array(positions),
      axis = (/** @type {number} */ a) =>
        positions.filter((/** @type {number} */ _, /** @type {number} */ k) => k % 3 === a),
      min = [0, 1, 2].map((a) => Math.min(...axis(a))),
      max = [0, 1, 2].map((a) => Math.max(...axis(a)));
    const position = add(p, 34962, 'VEC3', 5126, p.length / 3, { min, max }),
      normal = add(new Float32Array(normals), 34962, 'VEC3', 5126, p.length / 3),
      index = add(new Uint32Array(indices), 34963, 'SCALAR', 5125, indices.length);
    gltfMeshes.push({ name, primitives: [{ attributes: { POSITION: position, NORMAL: normal }, indices: index }] });
    nodes.push({ name, mesh: gltfMeshes.length - 1 });
  }
  const json = {
      asset: { version: '2.0', generator: 'lk3d atoms', extras: { lk3d: extras } },
      scene: 0,
      scenes: [{ nodes: nodes.map((_, k) => k) }],
      nodes,
      meshes: gltfMeshes,
      accessors,
      bufferViews: views,
      buffers: [{ byteLength: offset }],
    },
    text = utf8(JSON.stringify(json)),
    jsonChunk = join([text, new Uint8Array((4 - (text.length % 4)) % 4).fill(0x20)]),
    bin = join(chunks);
  const chunk = (/** @type {string} */ type, /** @type {Uint8Array} */ data) => {
    const h = new Uint8Array(8);
    new DataView(h.buffer).setUint32(0, data.length, true);
    h.set(utf8(type), 4);
    return join([h, data]);
  };
  const head = new Uint8Array(12),
    view = new DataView(head.buffer);
  head.set(utf8('glTF'), 0);
  view.setUint32(4, 2, true);
  view.setUint32(8, 12 + 8 + jsonChunk.length + 8 + bin.length, true);
  return join([head, chunk('JSON', jsonChunk), chunk('BIN\0', bin)]);
}

// ---- an .lka block: "LKA1", the deposited and kept counts, scale and offset (3 float32 each), the group names as JSON,
// then 8 bytes a record: three int16 positions (little-endian), a byte of element class (3 bits) and group (5 bits), a
// byte of occlusion; read back against the positions given, refused past half a step's error
const ELEMENT = { C: 0, N: 1, O: 2, S: 3, P: 4 };
export function writeLKA(
  /** @type {number[][]} */ points,
  /** @type {string[]} */ elements,
  /** @type {number[]} */ which,
  /** @type {string[]} */ ids,
  /** @type {number} */ deposited,
  /** @type {number} */ kept,
) {
  const low = [0, 1, 2].map((a) => Math.min(...points.map((p) => p[a]))),
    high = [0, 1, 2].map((a) => Math.max(...points.map((p) => p[a]))),
    scale = [0, 1, 2].map((a) => (high[a] - low[a]) / 65534 || 1),
    offset = [0, 1, 2].map((a) => (high[a] + low[a]) / 2),
    names = utf8(JSON.stringify(ids)),
    head = new Uint8Array(40),
    hv = new DataView(head.buffer);
  head.set(utf8('LKA1'), 0);
  hv.setUint32(4, deposited, true);
  hv.setUint32(8, kept, true);
  [...scale, ...offset].forEach((v, k) => hv.setFloat32(12 + 4 * k, v, true));
  hv.setUint32(36, names.length, true);
  const pad = new Uint8Array((4 - (names.length % 4)) % 4),
    records = new Uint8Array(points.length * 8),
    rv = new DataView(records.buffer),
    // (occlusion: how crowded each atom is, its neighbours within 8 Å of the given coordinates, 0 to 255)
    crowd = points.map((p) =>
      points.reduce((s, q) => s + ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < 64 ? 1 : 0), 0),
    ),
    most = Math.max(...crowd);
  let worst = 0;
  points.forEach((p, k) => {
    for (let a = 0; a < 3; a++) {
      const q = Math.max(-32767, Math.min(32767, Math.round((p[a] - offset[a]) / scale[a])));
      rv.setInt16(8 * k + 2 * a, q, true);
      // (read back as a page reads it: the stored float32 scale and offset)
      worst = Math.max(worst, Math.abs(q * Math.fround(scale[a]) + Math.fround(offset[a]) - p[a]));
    }
    records[8 * k + 6] = (Math.min(7, ELEMENT[elements[k]] ?? 5) & 7) | ((which[k] & 31) << 3);
    records[8 * k + 7] = Math.round((crowd[k] / most) * 255);
  });
  return { bytes: join([head, names, pad, records]), worst };
}

// ---- the whole: a structure, its groups, and what to make of it
/**
 * @param {{ atoms: Atom[], deposited: number, computed: boolean }} structure
 * @param {Record<string, string | string[]>} groups
 * @param {{ as?: string, up?: string, scale?: number, license?: string }} options
 */
export function prepare(structure, groups, { as = 'surface', up, scale = 1, license } = {}) {
  if (structure.computed && !license)
    throw new Error(
      'a computed model (ModelCIF, AlphaFold DB): give its licence with --license (AlphaFold DB models are CC BY 4.0, not CC0)',
    );
  const { kept, ligands } = keep(structure.atoms),
    { which, ids, counts } = assign(kept, groups),
    report = {
      deposited: structure.deposited,
      kept: kept.length,
      groups: Object.fromEntries(ids.map((id, g) => [id, counts[g]])),
      ligands,
    };
  if (as === 'surface') {
    const placed = placing(
        kept.map((a) => [a.x, a.y, a.z]),
        which,
        ids,
        up,
        1,
      ),
      meshes = ids.map((id, g) => ({ name: id, ...surface(placed.filter((_, k) => which[k] === g)) }));
    for (const m of meshes) m.positions = m.positions.map((v) => v * scale);
    return { kind: 'glb', bytes: writeGLB(meshes, { ...report, as, scale }), report };
  }
  if (as !== 'atoms' && as !== 'residues') throw new Error(`--as ${as}: surface, atoms or residues`);
  let chosen = kept.map((a, k) => ({ a, g: which[k] }));
  if (as === 'residues') {
    // a bead a residue: at its C-alpha (protein) or P (nucleic acid), else C4′ (a nucleic acid's 5′ end has no P)
    const residues = new Map();
    for (const item of chosen) {
      const key = `${item.a.chain}:${item.a.seq}`;
      residues.set(key, [...(residues.get(key) || []), item]);
    }
    chosen = [];
    for (const list of residues.values()) {
      const pick = (name) => list.find((i) => i.a.name === name);
      const bead = NUCLEOTIDE.test(list[0].a.comp) ? pick('P') || pick("C4'") || pick('C4*') : pick('CA');
      if (bead) chosen.push(bead);
    }
  }
  const points = placing(
      chosen.map((i) => [i.a.x, i.a.y, i.a.z]),
      chosen.map((i) => i.g),
      ids,
      up,
      scale,
    ),
    { bytes, worst } = writeLKA(
      points,
      chosen.map((i) => i.a.element),
      chosen.map((i) => i.g),
      ids,
      structure.deposited,
      kept.length,
    ),
    // (the read-back, in the source's units: half an int16 step over the structure, 0.0023 Å over 300 Å)
    limit = 0.0023 * scale;
  if (worst > limit)
    throw new Error(
      `the block reads back ${worst} off its source (at most ${limit}): too large a structure for 16 bits`,
    );
  return { kind: 'lka', bytes, report: { ...report, records: points.length, worst } };
}
