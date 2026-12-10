// Bending parts (bend.js): spines worked by hand. A quarter turn spread evenly is an arc of radius L / (π/2); a bend of
// 0 leaves the part as it is; a strand keeps its thickness; a wave's lag and grow; a whole turn back to its root; two
// bends; the part's joints found; the solved values carried through.     npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { bendsOf, curvatureOf, spineOf, spineFor, bendPoints, turnOf, STEPS } = require('../src/bend.js');
const { jointsOf, solve } = require('../src/joints.js');

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const nearV = (a, b, e = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < e);
const L = 2;
const strand = (more = {}) => ({
  id: 'tua',
  parts: ['tua'],
  bend: { root: [0, 0, 0], along: [0, -1, 0], axis: [0, 0, 1], length: L },
  ...more,
});
const even = (degrees) => () => degrees;
const bent = (spine, points, normals) => {
  const out = new Array(points.length),
    outNormals = normals && new Array(normals.length);
  bendPoints(spine, points, out, normals ? [[normals, outNormals]] : []);
  return normals ? [out, outNormals] : out;
};
const at = (flat, i) => flat.slice(i * 3, i * 3 + 3);

test('a quarter turn spread evenly is an arc of radius L / (π/2), turned about +z by the right-hand rule', () => {
  const spine = spineOf([strand()], [even(90)]),
    R = L / (Math.PI / 2);
  // on the spine: the tip at (R, −R, 0), the middle at (R (1 − cos 45°), −R sin 45°, 0), exactly (each step an arc)
  const [tip, middle, root] = [
    [0, -L, 0],
    [0, -L / 2, 0],
    [0, 0, 0],
  ];
  const out = bent(spine, [...tip, ...middle, ...root]);
  assert.ok(nearV(at(out, 0), [R, -R, 0]), `the tip: ${at(out, 0)}`);
  assert.ok(
    nearV(at(out, 1), [R * (1 - Math.cos(Math.PI / 4)), -R * Math.sin(Math.PI / 4), 0]),
    `the middle: ${at(out, 1)}`,
  );
  assert.ok(nearV(at(out, 2), [0, 0, 0]), 'the root stays');
  assert.ok(near(turnOf(spine), 90, 1e-9));
  assert.equal(spine.points.length, STEPS + 1);
});

test('a bend of 0 leaves every point and normal as it is', () => {
  const points = [0.1, -0.3, 0.05, -0.1, -1.9, 0, 0.3, 0.5, 0.2, 0, -3, 0.1],
    normals = [1, 0, 0, 0, 0, 1, 0.6, 0.8, 0, 0, -1, 0];
  const [out, outNormals] = bent(spineOf([strand()], [even(0)]), points, normals);
  assert.ok(nearV(out, points) && nearV(outNormals, normals));
});

test('a strand keeps its thickness, and its normals turn with it', () => {
  const spine = spineOf([strand()], [even(90)]);
  // a ring of radius 0.1 round the spine, half-way down, and its outward normals
  const ring = [],
    normals = [];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    ring.push(0.1 * Math.cos(a), -1, 0.1 * Math.sin(a));
    normals.push(Math.cos(a), 0, Math.sin(a));
  }
  const [out, outNormals] = bent(spine, ring, normals);
  const centre = bent(spine, [0, -1, 0]);
  for (let k = 0; k < 8; k++) {
    const p = at(out, k),
      n = at(outNormals, k),
      d = [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
    assert.ok(near(Math.hypot(...d), 0.1, 1e-12), `ring point ${k}: ${Math.hypot(...d)} from the spine`);
    assert.ok(near(Math.hypot(...n), 1, 1e-12), 'a normal stays a unit');
    assert.ok(
      nearV(
        d.map((v) => v / 0.1),
        n,
        1e-12,
      ),
      'and still points away from the spine',
    );
  }
  // past the tip: carried rigidly by the tip's frame (along its tangent, (1, 0, 0) at a quarter turn)
  const beyond = bent(spine, [0, -L - 0.5, 0]),
    R = L / (Math.PI / 2);
  assert.ok(nearV(beyond, [R + 0.5, -R, 0], 1e-9), `past the tip: ${beyond}`);
});

test('a whole turn brings the tip back to its root; turnOf says how far it turns', () => {
  const spine = spineOf([strand()], [even(360)]);
  assert.ok(nearV(bent(spine, [0, -L, 0]), [0, 0, 0], 1e-9));
  assert.ok(near(turnOf(spine), 360, 1e-9));
  assert.ok(turnOf(spineOf([strand()], [even(-400)])) > 360, 'either way');
});

test('a wave: the tip follows the drive later (lag), and bends more or less than the root (grow)', () => {
  const joint = strand({
    drive: {
      motion: 'nhip',
      keys: [
        [0, 0],
        [1, 90],
      ],
    },
    wave: { lag: 1, per: 1 },
  });
  // at nhip = 1, the curvature a share t along is the drive at 1 − t: 90 (1 − t), so the spine turns 45° in all
  const lagging = curvatureOf(joint, 90, 1);
  assert.ok(near(lagging(0), 90) && near(lagging(0.5), 45) && near(lagging(1), 0));
  assert.ok(near(turnOf(spineOf([joint], [lagging])), 45, 1e-9));
  // grow: 1 + grow · t times the value; per: the motion's units a whole wave
  const growing = curvatureOf(strand({ drive: 'nhip', wave: { grow: 1 } }), 40, 40); // (driven as it is: 40 at nhip = 40)
  assert.ok(near(growing(0), 40) && near(growing(1), 80));
  const slow = curvatureOf(
    strand({
      drive: {
        motion: 'nhip',
        keys: [
          [0, 0],
          [1, 90],
        ],
      },
      wave: { lag: 0.5, per: 2 },
    }),
    90,
    1,
  );
  assert.ok(near(slow(1), 0), 'lag 0.5 of a wave 2 long: the tip a whole unit behind');
  // without a wave, or with the value the page set (no motion value), the same curvature all along (grown)
  assert.ok(near(curvatureOf(strand(), 30, 1)(0.7), 30));
  assert.ok(near(curvatureOf(joint, 30, undefined)(0.7), 30));
});

test('two bends: the second turns the same spine about its own axis, after the first', () => {
  const second = { id: 'xoay', also: 'tua', parts: ['tua'], bend: { axis: [1, 0, 0] } };
  // about x alone: along (0, −1, 0) turns towards −z
  const alone = spineOf([strand(), second], [even(0), even(90)]),
    R = L / (Math.PI / 2);
  assert.ok(nearV(bent(alone, [0, -L, 0]), [0, -R, -R], 1e-9), `${bent(alone, [0, -L, 0])}`);
  // both: out of either plane, and a ring round it keeps its radius
  const both = spineOf([strand(), second], [even(90), even(90)]),
    tip = bent(both, [0, -L, 0]);
  assert.ok(Math.abs(tip[0]) > 0.5 && Math.abs(tip[2]) > 0.5, `the tip leaves both planes: ${tip}`);
  const side = bent(both, [0.1, -1, 0]),
    centre = bent(both, [0, -1, 0]);
  assert.ok(near(Math.hypot(side[0] - centre[0], side[1] - centre[1], side[2] - centre[2]), 0.1, 1e-12));
  // an axis not quite across the spine is taken across it: a bend twists nothing
  const tilted = spineOf([strand({ bend: { ...strand().bend, axis: [0, 0.2, 1] } })], [even(90)]);
  assert.ok(nearV(bent(tilted, [0, -L, 0]), [R, -R, 0], 1e-9));
});

test("a part's bends are found in order; the solved values reach the spine, the wave reading the motion", () => {
  const scene = {
    joints: [
      { id: 'xoay', also: 'tua', parts: ['nhom'], bend: { axis: [1, 0, 0] }, value: 0 },
      { id: 'vat', parts: ['vat'], turn: { axis: [0, 0, 1] }, drive: 'nhip' },
      strand({
        parent: 'vat',
        parts: ['nhom'],
        drive: {
          motion: 'nhip',
          keys: [
            [0, 0],
            [1, 90],
          ],
        },
        wave: { lag: 1 },
      }),
    ],
  };
  const J = jointsOf(scene);
  assert.deepEqual(
    bendsOf(J, { id: 'a', group: 'nhom' }).map((j) => j.id),
    ['tua', 'xoay'],
  );
  assert.deepEqual(bendsOf(J, { id: 'vat' }), []);
  assert.deepEqual(bendsOf(null, { id: 'vat' }), []);
  const motions = [{ id: 'nhip', range: [0, 1] }],
    { value } = solve(J, motions, { nhip: 1 }),
    bends = bendsOf(J, { id: 'a', group: 'nhom' });
  assert.ok(near(turnOf(spineFor(bends, value, () => 1)), 45, 1e-9), 'the wave read at nhip = 1: 45° in all');
  // the page set tua's value itself: no lag, its value all along
  const set = solve(J, motions, { nhip: 1 }, { tua: 30 }).value;
  assert.ok(
    near(
      turnOf(
        spineFor(
          bends,
          set,
          () => 1,
          (id) => id === 'tua',
        ),
      ),
      30,
      1e-9,
    ),
  );
});
