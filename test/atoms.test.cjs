// lk3d atoms (src/atoms-read.js): a structure from the PDB read, grouped into a scene's parts, and written as a surface
// (.glb) or atoms or residue beads (.lka); on 1CRN (crambin) and 1BNA (a DNA dodecamer), both CC0 (test/fixtures).
//   npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const FIX = path.join(__dirname, 'fixtures');
const lib = () => import('../src/atoms-read.js');
const read = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');
// an .lka block's records: [x, y, z] as stored (scale and offset applied), element class, group, occlusion
function records(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    scale = [0, 1, 2].map((k) => v.getFloat32(12 + 4 * k, true)),
    offset = [0, 1, 2].map((k) => v.getFloat32(24 + 4 * k, true)),
    names = v.getUint32(36, true),
    start = 40 + names + ((4 - (names % 4)) % 4),
    out = [];
  for (let at = start; at < bytes.length; at += 8)
    out.push({
      p: [0, 1, 2].map((a) => v.getInt16(at + 2 * a, true) * scale[a] + offset[a]),
      element: bytes[at + 6] & 7,
      group: bytes[at + 6] >> 3,
      occlusion: bytes[at + 7],
    });
  return {
    magic: String.fromCharCode(...bytes.subarray(0, 4)),
    deposited: v.getUint32(4, true),
    kept: v.getUint32(8, true),
    groups: JSON.parse(new TextDecoder().decode(bytes.subarray(40, 40 + names))),
    records: out,
  };
}

test("1CRN as atoms: 327 kept, each read back within 0.0023 Å of the file, in the file's order", async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure(read('1crn.cif'));
  const r = prepare(s, { crambin: ['A'] }, { as: 'atoms' }),
    block = records(r.bytes);
  assert.equal(block.magic, 'LKA1');
  assert.deepEqual([block.deposited, block.kept, block.records.length], [327, 327, 327]);
  assert.deepEqual(block.groups, ['crambin']);
  // (the stored positions are centred on the structure: compared after taking the file's centre away)
  const atoms = s.atoms,
    centre = [0, 1, 2].map((a) => atoms.reduce((t, x) => t + [x.x, x.y, x.z][a], 0) / atoms.length);
  let worst = 0;
  block.records.forEach((rec, k) => {
    const want = [atoms[k].x, atoms[k].y, atoms[k].z].map((v, a) => v - centre[a]);
    worst = Math.max(worst, ...rec.p.map((v, a) => Math.abs(v - want[a])));
  });
  assert.ok(worst <= 0.0023, `${worst} Å`);
  assert.ok(block.records.every((x) => x.group === 0) && block.records.some((x) => x.occlusion === 255));
  assert.equal(block.records[0].element, 1, 'the first atom, N: class 1');
});

test('1BNA as residues: a bead a nucleotide at its P, at C4′ where the 5′ end has none', async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure(read('1bna.cif'));
  const block = records(prepare(s, { a: ['A'], b: ['B'] }, { as: 'residues' }).bytes);
  assert.equal(block.records.length, 24);
  // each residue's P, or its C4′ where it has none; the beads are centred on their own middle, as the importer places them
  const beads = new Map();
  for (const a of s.atoms.filter((x) => x.comp !== 'HOH' && x.element !== 'H')) {
    const key = `${a.chain}:${a.seq}`,
      r = beads.get(key) || {};
    if (a.name === 'P') r.P = [a.x, a.y, a.z];
    if (a.name === "C4'") r.C4 = [a.x, a.y, a.z];
    beads.set(key, r);
  }
  const raw = [...beads.values()].map((r) => r.P || r.C4),
    c = [0, 1, 2].map((ax) => raw.reduce((t, p) => t + p[ax], 0) / raw.length),
    want = raw.map((p) => p.map((v, ax) => v - c[ax])),
    fallbacks = [...beads.values()].filter((r) => !r.P).length;
  assert.equal(fallbacks, 2, 'the two 5′ ends');
  block.records.forEach((rec, k) => {
    const d = Math.hypot(...rec.p.map((v, ax) => v - want[k][ax]));
    assert.ok(d < 0.01, `bead ${k}: ${d} Å from its atom`);
  });
});

test('hydrogens, waters and lone ions are dropped; a HETATM residue in a polymer chain is kept; ligands are listed', async () => {
  const { readStructure, keep } = await lib();
  const atoms = [
    { group: 'ATOM', name: 'CA', comp: 'ALA', element: 'C', chain: 'A', seq: 1, x: 0, y: 0, z: 0, model: 1 },
    { group: 'ATOM', name: 'H', comp: 'ALA', element: 'H', chain: 'A', seq: 1, x: 1, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'CA', comp: 'MSE', element: 'C', chain: 'A', seq: 2, x: 2, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'SE', comp: 'MSE', element: 'SE', chain: 'A', seq: 2, x: 3, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'O', comp: 'HOH', element: 'O', chain: 'A', seq: 101, x: 4, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'ZN', comp: 'ZN', element: 'ZN', chain: 'B', seq: 201, x: 5, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'C1', comp: 'ATP', element: 'C', chain: 'C', seq: 301, x: 6, y: 0, z: 0, model: 1 },
    { group: 'HETATM', name: 'P1', comp: 'ATP', element: 'P', chain: 'C', seq: 301, x: 7, y: 0, z: 0, model: 1 },
  ];
  const { kept, ligands } = keep(atoms);
  assert.deepEqual(
    kept.map((a) => `${a.comp}.${a.name}`),
    ['ALA.CA', 'MSE.CA', 'MSE.SE', 'ATP.C1', 'ATP.P1'],
  );
  assert.deepEqual(ligands, ['ATP']);
  void readStructure;
});

test('an atom in no group, a group that matches no atom, and more than 32 groups are refused, naming them', async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure(read('1crn.cif'));
  assert.throws(() => prepare(s, { head: ['A:1-20'] }), /in no group/);
  assert.throws(() => prepare(s, { all: ['A'], none: ['Z'] }), /none matches no atom|group none matches no atom/);
  assert.throws(
    () => prepare(s, Object.fromEntries(Array.from({ length: 33 }, (_, k) => ['g' + k, ['A:' + k]]))),
    /at most 32/,
  );
});

test('a computed model is refused without its licence', async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure('data_AF-P12345-F1\n' + read('1crn.cif').replace(/^data_1CRN/m, ''));
  assert.ok(s.computed);
  assert.throws(() => prepare(s, { crambin: ['A'] }), /licence/);
  assert.ok(prepare(s, { crambin: ['A'] }, { license: 'CC BY 4.0' }).bytes.length);
});

test("--up A:B puts the axis from group A's centre to group B's on +y; --scale takes Å to nm", async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure(read('1crn.cif'));
  const groups = { head: ['A:1-23'], tail: ['A:24-46'] },
    block = records(prepare(s, groups, { as: 'atoms', up: 'head:tail', scale: 0.1 }).bytes);
  const centre = (g) =>
    [0, 1, 2].map((a) => {
      const list = block.records.filter((r) => r.group === g);
      return list.reduce((t, r) => t + r.p[a], 0) / list.length;
    });
  const d = centre(1).map((v, a) => v - centre(0)[a]),
    l = Math.hypot(...d);
  assert.ok(d[1] / l > 0.9999, `the axis along +y: ${d.map((v) => v / l)}`);
  assert.ok(l > 0.5 && l < 3, `in nm: ${l}`);
});

test('--as surface: one mesh a group, with no hole, its counts in the header; measure reads them (atoms: part)', async () => {
  const { readStructure, prepare } = await lib(),
    s = readStructure(read('1crn.cif'));
  const { bytes } = prepare(s, { head: ['A:1-23'], tail: ['A:24-46'] }, { as: 'surface', scale: 0.1 });
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + v.getUint32(12, true))));
  assert.deepEqual(
    json.nodes.map((n) => n.name),
    ['head', 'tail'],
  );
  // (counted from the file: crambin's heavy atoms in residues 1 to 23, and the rest)
  const head = s.atoms.filter((a) => a.seq <= 23).length;
  assert.deepEqual(json.asset.extras.lk3d.groups, { head, tail: 327 - head });
  const LK3D = require('../src/index.js'),
    { isClosed } = require('../src/geometry.js'),
    data = Buffer.from(bytes).toString('base64'),
    scene = {
      models: { m: { data } },
      parts: [
        { id: 'head', shapes: [{ model: 'm', node: 'head' }] },
        { id: 'tail', shapes: [{ model: 'm', node: 'tail' }] },
      ],
    };
  // watertight: no edge on one face alone (surface nets may share an edge among four faces where two sheets almost
  // meet, which lk3d's isClosed, a 2-manifold test, counts as open; the head here is a 2-manifold)
  const watertight = (g) => {
    const id = new Map(),
      weld = (i) => {
        const k = [0, 1, 2].map((j) => g.positions[3 * i + j].toFixed(5)).join();
        if (!id.has(k)) id.set(k, i);
        return id.get(k);
      },
      edges = new Map();
    for (let t = 0; t < g.indices.length; t += 3) {
      const v = [0, 1, 2].map((j) => weld(g.indices[t + j]));
      for (let j = 0; j < 3; j++) {
        const key = [v[j], v[(j + 1) % 3]].sort((x, y) => x - y).join();
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
    return [...edges.values()].every((n) => n % 2 === 0);
  };
  const [first, second] = LK3D.build(scene, 1).parts;
  for (const part of [first, second]) assert.ok(part.triangleCount > 100 && watertight(part.g), `${part.id}: no hole`);
  assert.ok(isClosed(first.g), 'head: a closed 2-manifold');
  const { measure } = await import('../src/measure.js');
  assert.deepEqual(
    { ...measure(scene, { a: { atoms: 'head' }, b: { atoms: 'tail' } }).values },
    { a: head, b: 327 - head },
  );
});
