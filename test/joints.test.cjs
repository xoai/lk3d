// Joints (joints.js): parts posed by how they are joined. A slider-crank solved exactly (against its closed form),
// a rod that stays on its pin, gears and cams that follow, joints carried by their parent, the order and its loops,
// the page's values, the engine and the geometry check using them, and the validator's cross-checks.     npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { jointsOf, solve, jointOf, motionsOf, transformPoint: pt } = require('../src/joints.js');
const { M } = require('../src/math.js');

const near = (a, b, e = 1e-5) => Math.abs(a - b) < e;
const nearV = (a, b, e = 1e-5) => a.every((v, i) => Math.abs(v - b[i]) < e);
// a crank of radius r about x through the origin, its pin at (0, r, 0) at top dead centre; a rod of length L up to the
// piston's pin at (0, r + L, 0); the piston slides along y
const r = 0.4,
  L = 1.3;
const ENGINE = {
  motions: [{ id: 'cycle', range: [0, 720], loop: true }],
  joints: [
    { id: 'crank', parts: ['crank'], turn: { axis: [1, 0, 0], center: [0, 0, 0] }, drive: 'cycle' },
    {
      id: 'piston',
      parts: ['piston'],
      slide: { axis: [0, 1, 0] },
      rod: { joint: 'crank', at: [0, r, 0], pin: [0, r + L, 0] },
    },
    {
      id: 'rod',
      parent: 'piston',
      parts: ['rod'],
      turn: { axis: [1, 0, 0], center: [0, r + L, 0] },
      aim: { joint: 'crank', at: [0, r, 0] },
    },
    { id: 'cam', parts: ['cam'], turn: { axis: [1, 0, 0], center: [0, 2, 0] }, follow: { joint: 'crank', ratio: 0.5 } },
    {
      id: 'valve',
      parts: ['valve'],
      slide: { axis: [0, -1, 0] },
      follow: {
        joint: 'cam',
        keys: [
          [0, 0],
          [90, 0.1],
          [180, 0],
        ],
      },
    },
  ],
};

test('a slider-crank, exactly: the piston where the closed form puts it, the rod on both pins', () => {
  const J = jointsOf(ENGINE);
  for (let th = 0; th <= 720; th += 15) {
    const { value, matrix } = solve(J, ENGINE.motions, { cycle: th });
    const a = (th * Math.PI) / 180;
    // the crank pin turned about +x: (0, r cos a, r sin a); the piston pin's height from the crank centre
    const pin = [0, r * Math.cos(a), r * Math.sin(a)],
      y = r * Math.cos(a) + Math.sqrt(L * L - (r * Math.sin(a)) ** 2);
    assert.ok(nearV(pt(matrix.get('crank'), [0, r, 0]), pin), `crank pin at ${th}°`);
    assert.ok(near(value.get('piston'), y - (r + L)), `piston at ${th}°: ${value.get('piston')} vs ${y - (r + L)}`);
    // the rod's two ends: on the piston pin (it rides with the piston) and on the crank pin (it is aimed there)
    const R = matrix.get('rod');
    assert.ok(nearV(pt(R, [0, r + L, 0]), [0, y, 0]), `rod's top end at ${th}°`);
    assert.ok(nearV(pt(R, [0, r, 0]), pin), `rod's bottom end at ${th}°`);
    assert.ok(near(value.get('cam'), th / 2));
  }
});

test('follow: a ratio or keys read off the other joint; a page value over a drive', () => {
  const J = jointsOf(ENGINE);
  assert.ok(near(solve(J, ENGINE.motions, { cycle: 90 }).value.get('valve'), 0.05));
  assert.ok(near(solve(J, ENGINE.motions, { cycle: 180 }).value.get('valve'), 0.1));
  const pg = solve(J, ENGINE.motions, { cycle: 0 }, { crank: 180, piston: 5 });
  assert.ok(near(pg.value.get('crank'), 180));
  assert.ok(near(pg.value.get('piston'), -2 * r), 'a solved joint keeps to its rod, whatever the page says');
  // (the valve slides along -y: its parts move down)
  assert.ok(nearV(pt(solve(J, ENGINE.motions, { cycle: 180 }).matrix.get('valve'), [0, 3, 0]), [0, 2.9, 0]));
  // (no motion value: the motion's start)
  assert.ok(near(solve(J, ENGINE.motions).value.get('crank'), 0));
});

test('order, parts, motions read; loops and missing joints refused', () => {
  const J = jointsOf(ENGINE);
  assert.deepEqual(
    J.order.map((j) => j.id),
    ['crank', 'piston', 'rod', 'cam', 'valve'],
  );
  assert.equal(jointOf(J, { id: 'rod' }).id, 'rod');
  assert.equal(jointOf(J, { id: 'x', group: 'piston' }).id, 'piston');
  assert.equal(jointOf(J, { id: 'block' }), null);
  assert.deepEqual([...motionsOf(J, J.byId.get('valve'))], ['cycle']);
  assert.equal(jointsOf({}), null);
  const loop = {
    joints: [
      { id: 'a', parts: [], turn: { axis: [1, 0, 0] }, follow: { joint: 'b' } },
      { id: 'b', parts: [], turn: { axis: [1, 0, 0] }, follow: { joint: 'a' } },
    ],
  };
  assert.throws(() => jointsOf(loop), /loop/);
  assert.throws(
    () => jointsOf({ joints: [{ id: 'a', parts: [], turn: { axis: [1, 0, 0] }, parent: 'z' }] }),
    /no joint/,
  );
});

test('a joint carried by its parent: an arm on a turntable', () => {
  const J = jointsOf({
    joints: [
      { id: 'base', parts: ['base'], turn: { axis: [0, 1, 0], center: [0, 0, 0] }, value: 90 },
      { id: 'arm', parent: 'base', parts: ['arm'], turn: { axis: [0, 0, 1], center: [1, 0, 0] }, value: 90 },
    ],
  });
  const m = solve(J, []).matrix.get('arm');
  // the arm's tip (2, 0, 0): up about z through (1, 0, 0) → (1, 1, 0); then the base turns 90° about y → (0, 1, -1)
  assert.ok(nearV(pt(m, [2, 0, 0]), [0, 1, -1]));
  assert.ok(nearV(pt(M.id(), [1, 2, 3]), [1, 2, 3]));
});

test('the validator: what joints name must exist, one place for a value, no loops', () => {
  const { validate } = require('../src/validate.js');
  const part = (id) => ({ id, shapes: [{ box: [1, 1, 1] }] });
  const base = { parts: ['crank', 'piston', 'rod', 'cam', 'valve'].map(part), motions: ENGINE.motions };
  assert.deepEqual(validate({ ...base, joints: ENGINE.joints }), []);
  const msgs = (joints) => validate({ ...base, joints }).map((e) => `${e.path}: ${e.message}`);
  assert.deepEqual(
    msgs([
      { id: 'a', parts: ['nope'], turn: { axis: [1, 0, 0] }, drive: 'gone' },
      { id: 'b', parts: ['crank'], turn: { axis: [1, 0, 0] }, rod: { joint: 'a', at: [0, 0, 0], pin: [0, 1, 0] } },
      { id: 'c', parts: ['crank'], slide: { axis: [0, 1, 0] }, follow: { joint: 'zz' }, drive: 'cycle' },
    ]),
    [
      'joints[0].parts: moves "nope", which is no part or group',
      'joints[0].drive: "gone" is no motion',
      'joints[1].rod: a rod holds a slide (a piston): give the joint slide, not turn',
      'joints[2].parts: "crank" is on joint "b" already',
      'joints[2].follow.joint: "zz" is no joint',
      'joints[2].follow: its value comes from one place: drive or follow',
    ],
  );
  assert.ok(
    msgs([{ id: 'a', parts: [], slide: { axis: [0, 1, 0] }, turn: { axis: [1, 0, 0] } }]).some((m) =>
      /turns its parts \(turn\), slides them \(slide\) or bends/.test(m),
    ),
  );
  assert.deepEqual(
    msgs([
      { id: 'a', parts: [], turn: { axis: [1, 0, 0] }, follow: { joint: 'b' } },
      { id: 'b', parts: [], turn: { axis: [1, 0, 0] }, follow: { joint: 'a' } },
    ]),
    ['joints[0]: "a" reads itself through other joints (a loop)'],
  );
});

test('the validator: a bend bends about an axis across its spine, carries nothing, and bends a part at most twice', () => {
  const { validate } = require('../src/validate.js');
  const part = (id, shapes = [{ box: [0.2, 2, 0.2] }]) => ({ id, shapes });
  const base = {
    parts: [part('flap'), part('tua'), part('tua-b'), part('tim', [{ model: 'heart' }])],
    motions: [{ id: 'nhip', range: [0, 1] }],
  };
  const flap = { id: 'flap', parts: ['flap'], turn: { axis: [1, 0, 0] }, drive: 'nhip' };
  const tua = {
    id: 'tua',
    parent: 'flap',
    parts: ['tua'],
    bend: { root: [0, 0, 0], along: [0, -1, 0], axis: [1, 0, 0], length: 2 },
    drive: {
      motion: 'nhip',
      keys: [
        [0, 0],
        [0.25, -18],
        [1, 0],
      ],
    },
    wave: { lag: 0.33, grow: 0.25, per: 1 },
  };
  const swirl = { id: 'xoay', also: 'tua', parts: ['tua'], bend: { axis: [0, 0, 1] }, drive: 'nhip' };
  // (the scene lists no models: what that says of the model part is not the bend's)
  const msgs = (joints) =>
    validate({ ...base, joints })
      .map((e) => `${e.path}: ${e.message}`)
      .filter((m) => !/model "heart"/.test(m));
  // right: a bend on a turning flap, its wave, and a second bend of the same part about another axis (listed either way)
  assert.deepEqual(msgs([flap, tua, swirl]), []);
  assert.deepEqual(msgs([swirl, flap, tua]), []);
  const with_ = (over) => ({ ...tua, ...over, bend: { ...tua.bend, ...over.bend } });
  const cases = [
    [
      [flap, with_({ bend: { axis: [0, 1, 0.1] } })],
      ["joints[1].bend.axis: the bend's axis lies along its spine: it cannot bend about it"],
    ],
    [
      [flap, with_({ bend: { axis: [0, -1, 0] } })],
      ["joints[1].bend.axis: the bend's axis lies along its spine: it cannot bend about it"],
    ],
    [[flap, with_({ bend: { axis: [0, 0, 0] } })], ['joints[1].bend.axis: has no direction: [0, 0, 0] points nowhere']],
    [
      [flap, with_({ bend: { along: [0, 0, 0] } })],
      ['joints[1].bend.along: has no direction: [0, 0, 0] points nowhere'],
    ],
    [
      [flap, { ...tua, bend: { axis: [1, 0, 0], length: 2 } }],
      [
        'joints[1].bend: a bend needs root, along and length: where its spine starts, which way it runs, how long it is',
      ],
    ],
    [
      [flap, { ...tua, drive: undefined, value: 20 }],
      ['joints[1].wave: a wave runs a motion down the spine: give the joint a drive by a motion'],
    ],
    [[{ ...flap, wave: { lag: 0.2 } }, tua], ["joints[0].wave: a wave runs down a bend's spine: give the joint bend"]],
    [
      [flap, tua, { ...flap, id: 'giac', parent: 'tua', parts: ['tua-b'] }],
      ['joints[2].parent: "tua" bends its parts: nothing hangs on a bend joint (it carries no point as it is)'],
    ],
    [
      [flap, { ...tua, drive: undefined, wave: undefined, rod: { joint: 'flap', at: [0, 0, 0], pin: [0, 1, 0] } }],
      ['joints[1].rod: a bend joint takes no rod or aim'],
    ],
    [
      [flap, tua, { ...swirl, bend: { ...swirl.bend, length: 2 } }],
      ["joints[2].bend: a second bend bends the first's spine: leave out root, along and length"],
    ],
    [
      [flap, tua, { ...swirl, parent: 'flap' }],
      ['joints[2].parent: a second bend rides on its first: leave out parent ("tua" has it)'],
    ],
    [
      [flap, tua, { ...swirl, also: 'flap', parts: ['flap'] }],
      ['joints[2].also: "flap" bends nothing: also names a bend joint'],
    ],
    [
      [flap, tua, { ...swirl, parts: ['tua', 'tua-b'] }],
      ['joints[2].parts: a second bend bends the same parts as "tua": list the same parts'],
    ],
    [
      [flap, tua, { ...swirl, bend: { axis: [0, 1, 0] } }],
      ["joints[2].bend.axis: the bend's axis lies along its spine: it cannot bend about it"],
    ],
    [
      [flap, tua, swirl, { ...swirl, id: 'xoay-2', also: 'xoay' }],
      ['joints[3].also: a part bends at most twice: name "tua", the first bend'],
    ],
    [
      [flap, tua, swirl, { ...swirl, id: 'xoay-2' }],
      [
        'joints[2].also: a part bends at most twice: "tua" has two second bends',
        'joints[3].parts: "tua" is on joint "xoay" already',
        'joints[3].also: a part bends at most twice: "tua" has two second bends',
      ],
    ],
    [
      [flap, { ...flap, id: 'x', parts: ['tua'], also: 'flap' }],
      ['joints[1].also: also names the first of two bends: give the joint bend'],
    ],
    [[flap, { ...tua, parts: ['tim'] }], ['joints[1].parts: "tim" is made of a model: a model\'s part cannot bend']],
    // a part on a bend and on another joint that is not its second bend is on two joints, as before
    [
      [flap, tua, { ...flap, id: 'quay', parent: undefined, parts: ['tua'] }],
      ['joints[2].parts: "tua" is on joint "tua" already'],
    ],
  ];
  for (const [joints, expected] of cases) {
    assert.deepEqual(msgs(joints), expected, JSON.stringify(joints));
  }
  // the schema: a joint is one of turn, slide, bend; a wave's numbers within their ranges
  assert.ok(
    msgs([{ ...tua, turn: { axis: [1, 0, 0] } }]).some((m) => /slides them \(slide\) or bends them \(bend\)/.test(m)),
  );
  assert.ok(msgs([flap, { ...tua, wave: { lag: 1.5 } }]).includes('joints[1].wave.lag: should be at most 1'));
  assert.ok(msgs([flap, { ...tua, wave: { grow: -2 } }]).includes('joints[1].wave.grow: should be at least -1'));
  assert.ok(msgs([flap, with_({ bend: { length: 0 } })]).includes('joints[1].bend.length: should be more than 0'));
});

test('a bend joint is carried whole by its parent (a second bend by its first): its value is the curvature', () => {
  const J = jointsOf({
    joints: [
      { id: 'xoay', also: 'tua', parts: ['tua'], bend: { axis: [0, 0, 1] }, value: 30 },
      { id: 'flap', parts: ['flap'], turn: { axis: [0, 0, 1], center: [0, 0, 0] }, drive: 'nhip' },
      {
        id: 'tua',
        parent: 'flap',
        parts: ['tua'],
        bend: { root: [1, 0, 0], along: [0, -1, 0], axis: [1, 0, 0], length: 2 },
        drive: {
          motion: 'nhip',
          keys: [
            [0, 0],
            [90, -40],
          ],
        },
      },
    ],
  });
  // each after what it reads: the second bend after its first, the first after its parent
  assert.deepEqual(
    J.order.map((j) => j.id),
    ['flap', 'tua', 'xoay'],
  );
  const { value, matrix } = solve(J, [{ id: 'nhip', range: [0, 90] }], { nhip: 90 });
  assert.equal(value.get('tua'), -40);
  assert.equal(value.get('xoay'), 30);
  // the flap turns 90° about z: the spine's root (1, 0, 0) is carried to (0, 1, 0), unbent by the matrix
  assert.ok(nearV(pt(matrix.get('tua'), [1, 0, 0]), [0, 1, 0]));
  assert.deepEqual(matrix.get('xoay'), matrix.get('tua'));
  assert.equal(jointOf(J, { id: 'tua' }).bend != null, true);
  assert.deepEqual([...motionsOf(J, J.byId.get('xoay'))], ['nhip']);
});

test('the geometry check runs a joint-driven motion through its range', () => {
  const { lint } = require('../src/lint.js');
  // a block that slides up into a lid as the motion goes: only the joint moves it
  const scene = {
    parts: [
      { id: 'lid', shapes: [{ box: [2, 0.2, 2], at: [0, 2, 0] }] },
      { id: 'block', shapes: [{ box: [1, 1, 1] }] },
    ],
    motions: [{ id: 'lift', range: [0, 1] }],
    joints: [{ id: 'up', parts: ['block'], slide: { axis: [0, 1, 0] }, drive: { motion: 'lift', ratio: 1.8 } }],
  };
  const hit = lint(scene).problems.find((p) => /run into each other as lift moves/.test(p.message));
  assert.ok(hit, JSON.stringify(lint(scene).problems));
  scene.joints[0].drive.ratio = 0.5;
  assert.ok(!lint(scene).problems.some((p) => /as lift moves/.test(p.message)));
});

test('the geometry check does not report parts that turn together rigidly: their pose to each other never changes', () => {
  const { lint } = require('../src/lint.js');
  // feet under a plate, their tops on its underside (a watch's jewel settings), all on one joint that turns the model
  // over (to show its dial side), one on a child joint carried with them. Their faces meet, so the rounding of a
  // turned pose moved points of the feet in and out of the plate, and the turn was reported. A motion that moves one
  // against the plate is still caught.
  const scene = {
    parts: [
      { id: 'plate', shapes: [{ cylinder: { r: 2, x0: 0, x1: 0.2 }, rot: [0, 0, 90], seg: 96 }] },
      { id: 'foot', shapes: [{ cylinder: { r: 0.45, x0: -0.06, x1: 0, ri: 0.19 }, rot: [0, 0, 90] }] },
      { id: 'cap', shapes: [{ cylinder: { r: 0.4, x0: -0.06, x1: 0 }, rot: [0, 0, 90] }], at: [-0.8, 0, 0.6] },
    ],
    motions: [
      { id: 'over', range: [0, 1] },
      { id: 'sink', range: [0, 1] },
    ],
    joints: [
      {
        id: 'over',
        parts: ['plate', 'foot'],
        turn: { axis: [1, 0, 0], center: [0, 0.1, 0] },
        drive: {
          motion: 'over',
          keys: [
            [0, 0],
            [1, 180],
          ],
        },
      },
      { id: 'cap', parent: 'over', parts: ['cap'], slide: { axis: [0, 1, 0] }, drive: { motion: 'sink', ratio: 0.6 } },
    ],
  };
  const found = (motion) =>
    lint(scene)
      .problems.filter((p) => p.message.includes(`as ${motion} moves`))
      .map((p) => p.message.split(' run')[0]);
  assert.deepEqual(found('over'), []);
  assert.deepEqual(found('sink'), ['cap and plate']);
});
