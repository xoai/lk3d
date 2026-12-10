// Bending parts (a joint's bend, joints.js): a part bent all along a spine, as a tentacle, a cilium or a stem bends,
// with no joint to kink at. The one place a bend is worked out: the figure (through the bend add-on), the geometry
// check, measuring and the export all call it, so each sees the shape the page draws. Written in the scene as data:
//   { id, parent, parts, bend: { root, along, axis, length }, drive | follow | value, wave: { lag, grow, per } }
//   { id, also: <the first bend's id>, parts (the same), bend: { axis }, drive | follow | value, wave }
// The spine starts at root and runs along `along` for `length`, at rest (where the parts are drawn, carried whole by
// the parent's joint as any part is). A joint's value is the spine's curvature in degrees over its whole length (0
// straight, 90 a quarter turn spread along it), turning the spine about the axis by the right-hand rule, as a turn
// joint turns. With a wave, the curvature a share t of the way along is the value the drive gives at the motion's value
// less lag · t · per, times 1 + grow · t: the root's movement runs down the spine, later towards the tip. A second bend
// (also) turns the same spine about its own axis, after the first, step by step.
// The spine is followed in steps; each carries a frame, so a point at rest root + s · along + offset goes to the
// spine's point at s plus the frame at s turning offset: a strand keeps its thickness, a sheet its width. Points before
// the root or past the tip are carried rigidly by the root's or the tip's frame. Normals turn with the frames.
import { scaled } from './keys.js';

export const STEPS = 24; // (the spine's steps: frames 3.75° apart at a quarter turn)

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};
// a 3 × 3 rotation (row-major) about a unit axis, by an angle in radians (Rodrigues)
function turn(axis, angle) {
  const [x, y, z] = axis,
    c = Math.cos(angle),
    s = Math.sin(angle),
    t = 1 - c;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}
const times = (a, b) => {
  const out = new Array(9);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++)
      out[row * 3 + col] = a[row * 3] * b[col] + a[row * 3 + 1] * b[3 + col] + a[row * 3 + 2] * b[6 + col];
  return out;
};
const apply = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

// a part's bend joints, the first and then its second bend (also), or [] for a part on none
export function bendsOf(sceneJoints, part) {
  if (!sceneJoints) return [];
  const on = sceneJoints.order.filter(
    (joint) => joint.bend && (joint.parts || []).some((name) => name === part.id || name === part.group),
  );
  const first = on.find((joint) => joint.also == null);
  return first ? [first, ...on.filter((joint) => joint.also === first.id)] : [];
}

// the curvature a share t (0 to 1) of the way along the spine, in degrees over its length: the joint's value; with a
// wave, the drive at the motion's value less lag · t · per, times 1 + grow · t. motionValue: the driving motion's value
// now, or undefined when the value is not the drive's (the page set it): then the value, grown, without the lag
export function curvatureOf(joint, value, motionValue) {
  const wave = joint.wave;
  if (!wave) return () => value;
  const lag = wave.lag || 0,
    grow = wave.grow || 0,
    per = wave.per ?? 1,
    drive = joint.drive;
  const driven = (m) => (typeof drive === 'string' ? m : scaled(drive, m));
  return (t) => (drive != null && motionValue != null ? driven(motionValue - lag * t * per) : value) * (1 + grow * t);
}

// the driving motion's id of a joint, or undefined
export const motionOf = (joint) => (joint.drive == null ? undefined : (joint.drive.motion ?? joint.drive));

// the spine of a part's bends ([first, second?]) at their curvatures (functions of t, as curvatureOf gives): its
// points (relative to the root) and frames at each step's start, and each step's turn: a vector along the axis it
// turns about, as long as the angle (radians). Each bend's axis is taken across the spine (what lies along it would
// twist, not bend); in a step two bends turn about the sum of their axes each times its angle (the same as one after
// the other, to within the square of a step's few degrees)
export function spineOf(bends, curvatures, steps = STEPS) {
  const first = bends[0].bend,
    along = unit(first.along),
    /** @type {{ root: number[], along: number[], length: number, steps: number, step: number, turns: number[][], points: number[][], frames: number[][] }} */
    spine = {
      root: first.root,
      along,
      length: first.length,
      steps,
      step: first.length / steps,
      turns: [],
      points: [[0, 0, 0]],
      frames: [IDENTITY],
    };
  for (let k = 0; k < steps; k++) {
    const turnBy = [0, 0, 0];
    bends.forEach((joint, b) => {
      const axis = joint.bend.axis,
        across = dot(axis, along),
        angle = (curvatures[b]((k + 0.5) / steps) * Math.PI) / 180 / steps,
        unitAxis = unit([axis[0] - across * along[0], axis[1] - across * along[1], axis[2] - across * along[2]]);
      for (let i = 0; i < 3; i++) turnBy[i] += unitAxis[i] * angle;
    });
    spine.turns.push(turnBy);
    const { at, frame } = within(spine, k, 1);
    spine.points.push(at);
    spine.frames.push(frame);
  }
  return spine;
}

// how far the spine turns in all (degrees): past 360° it passes through itself
export const turnOf = (spine) => (spine.turns.reduce((sum, turnBy) => sum + Math.hypot(...turnBy), 0) * 180) / Math.PI;

// the point and frame a fraction f (0 to 1) of the way through step k, from that step's start: a stretch of constant
// curvature is an arc, whose chord is its length times sin(φ/2) / (φ/2), along the direction half-way round
function within(spine, k, f) {
  const { along, turns, points, frames, step } = spine,
    phi = Math.hypot(...turns[k]) * f,
    axis = unit(turns[k]),
    chord = f * step * (phi > 1e-9 ? Math.sin(phi / 2) / (phi / 2) : 1),
    direction = apply(frames[k], apply(turn(axis, phi / 2), along)),
    start = points[k];
  return {
    at: [start[0] + direction[0] * chord, start[1] + direction[1] * chord, start[2] + direction[2] * chord],
    frame: times(frames[k], turn(axis, phi)),
  };
}

// the spine's point (relative to its root) and frame a distance s along it (0 to its length)
/** @param {any} spine @param {number} s */
export function frameAt(spine, s) {
  const k = Math.min(spine.steps - 1, Math.floor(s / spine.step));
  return within(spine, k, s / spine.step - k);
}

// a part's rest positions (and normals) carried onto the spine, into out (and outNormals): flat arrays of x, y, z
// (turns: pairs [from, into] of flat arrays of directions turned with the points, normals and outline normals). A
// ring of points round the spine shares one place along it: its point and frame are worked out once
/** @param {any} spine @param {ArrayLike<number>} positions @param {number[]} out @param {any[][]} [turns] */
export function bendPoints(spine, positions, out, turns = []) {
  const { root, along, length } = spine;
  let last = -1,
    at = [0, 0, 0],
    frame = IDENTITY;
  for (let i = 0; i < positions.length; i += 3) {
    const relative = [positions[i] - root[0], positions[i + 1] - root[1], positions[i + 2] - root[2]],
      s = Math.max(0, Math.min(length, dot(relative, along)));
    if (s !== last) {
      ({ at, frame } = frameAt(spine, s));
      last = s;
    }
    const moved = apply(frame, [relative[0] - s * along[0], relative[1] - s * along[1], relative[2] - s * along[2]]);
    for (let axis = 0; axis < 3; axis++) out[i + axis] = root[axis] + at[axis] + moved[axis];
    for (const [from, into] of turns) {
      const turned = apply(frame, [from[i], from[i + 1], from[i + 2]]);
      for (let axis = 0; axis < 3; axis++) into[i + axis] = turned[axis];
    }
  }
  return out;
}

// the spine of a part's bends for solved joint values (joints.js's solve: its value map), the motions' values now
// (a function of a motion's id) and whether the page set each joint's value itself (a function of its id)
/**
 * @param {any[]} bends
 * @param {Map<string, number>} values
 * @param {(motion: string) => number | undefined} motionAt
 * @param {(joint: string) => boolean} [pageSet]
 */
export function spineFor(bends, values, motionAt, pageSet = () => false) {
  return spineOf(
    bends,
    bends.map((joint) =>
      curvatureOf(
        joint,
        values.get(joint.id) ?? 0,
        pageSet(joint.id) || motionOf(joint) == null ? undefined : motionAt(motionOf(joint)),
      ),
    ),
  );
}

// ---- the figure's side (the bend add-on, dist/lk3d-bend.min.js, given to the core through LK3D.use): a bending
// part's rest geometry bent into its batch for the pose now, its pick tree, outline, shadow, box and label point made
// again; nothing while the pose's version is the one it was bent for. part: a built part (geometry.js, its geometry
// its own, in the scene's frame); joints: jointsOf's; values: the solved joints' values; state: the figure's (motion,
// joints); host: what the core lends its add-ons (refill)
export function posePart(part, joints, values, state, version, host) {
  if (part.bentFor === version) return;
  part.bentFor = version;
  const bends = part.bendJoints || (part.bendJoints = bendsOf(joints, part)),
    spine = spineFor(
      bends,
      values,
      (id) => state.motion[id],
      (id) => state.joints[id] != null,
    ),
    low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (const batch of part.batches) {
    const mesh = batch.mesh,
      rest = batch.rest || (batch.rest = [mesh.positions.slice(), mesh.normals.slice(), batch.outlineNormals.slice()]),
      // (a new mesh over the same arrays: what is kept for the mesh, its pick tree, is made again for this one)
      bent = Object.assign(Object.create(Object.getPrototypeOf(mesh)), mesh);
    // (its outline normals turned with it, as its normals are, from theirs at rest)
    bendPoints(spine, rest[0], bent.positions, [
      [rest[1], bent.normals],
      [rest[2], batch.outlineNormals],
    ]);
    for (let i = 0; i < bent.positions.length; i++) {
      low[i % 3] = Math.min(low[i % 3], bent.positions[i]);
      high[i % 3] = Math.max(high[i % 3], bent.positions[i]);
    }
    batch.mesh = bent;
    batch.bvh = null;
    batch.version = (batch.version || 0) + 1; // (its shadow drawn again)
    host.refill(batch);
  }
  part.min = low;
  part.max = high;
  part.center = low.map((value, axis) => (value + high[axis]) / 2);
  // its label on the middle of its spine (or on the point the scene gives), bent with it
  const { root, along, length } = spine,
    anchor = Array.isArray(part.label) ? part.label : root.map((value, axis) => value + (along[axis] * length) / 2);
  part.anchor = bendPoints(spine, anchor, [0, 0, 0]);
}
