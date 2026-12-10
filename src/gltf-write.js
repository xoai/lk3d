// Writing a figure out as glTF 2.0 binary (.glb), for Blender, a game engine, a 3D viewer or a slide: each part a node
// with its mesh (positions, normals, its vertex colours) and a material (its studio colour, the metalness and roughness
// of its material, see-through when it is), named as the scene names it (its id and note under extras.lk3d), posed as
// the figure is now; and, when asked, each motion as an animation of the parts it moves (joints and keys both), sampled
// along its range at its speed. One root node holds the parts, scaled from the scene's unit to metres (glTF's).
// A part bent by bend joints, given its bones (options.bones), is a skinned mesh: a chain of bones under its node, each
// vertex weighted between two of them, the bones posed as the part is now and turned in each animation; without them
// (a page's export) it is written as it is bent now.
// Not written: textures (a textured model keeps its geometry and base colour), lines, labels, liquids' flow.
import { flatten, buildScene } from './geometry.js';
import { M, mulv } from './math.js';
import { stepState } from './stepstate.js';
import { tracksOf, motionMatrix, fadeOf, startOf } from './motion.js';
import { expand, pacing } from './sequence.js';
import { jointsOf, jointOf, solve } from './joints.js';
import { bendsOf, spineFor, frameAt } from './bend.js';

const UNIT = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, km: 1000 };
const BONES = 8; // (a bending part's skin: bones along its spine, root to tip)
// a frame (3 × 3, row-major, bend.js) at a point, as a column-major 4 × 4 matrix
const frameMatrix = (frame, at) => [
  frame[0],
  frame[3],
  frame[6],
  0,
  frame[1],
  frame[4],
  frame[7],
  0,
  frame[2],
  frame[5],
  frame[8],
  0,
  at[0],
  at[1],
  at[2],
  1,
];
const toLinear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4); // (glTF's colours are linear)

// a rigid matrix (column-major) as translation and rotation (a unit quaternion); null when it scales or shears
export function trs(m) {
  const columnLength = (k) => Math.hypot(m[4 * k], m[4 * k + 1], m[4 * k + 2]);
  if ([0, 1, 2].some((k) => Math.abs(columnLength(k) - 1) > 1e-4)) return null;
  const [a, b, c, , d, e, f, , g, h, i] = m,
    trace = a + e + i;
  let quaternion;
  if (trace > 0) {
    const factor = Math.sqrt(trace + 1) * 2;
    quaternion = [(f - h) / factor, (g - c) / factor, (b - d) / factor, factor / 4];
  } else if (a > e && a > i) {
    const factor = Math.sqrt(1 + a - e - i) * 2;
    quaternion = [factor / 4, (b + d) / factor, (g + c) / factor, (f - h) / factor];
  } else if (e > i) {
    const factor = Math.sqrt(1 + e - a - i) * 2;
    quaternion = [(b + d) / factor, factor / 4, (f + h) / factor, (g - c) / factor];
  } else {
    const factor = Math.sqrt(1 + i - a - e) * 2;
    quaternion = [(g + c) / factor, (f + h) / factor, factor / 4, (b - d) / factor];
  }
  const length = Math.hypot(...quaternion);
  return { translation: [m[12], m[13], m[14]], rotation: quaternion.map((component) => component / length) };
}

// built: the built scene (buildScene); options.matrix(part): where each part is now (default: as drawn);
// options.animations: [{ name, times: [s, …], matrix(part, k): the part's matrix at the k-th time, bones(part, k): its
// bones' own matrices then (a bending part's) }]; options.bones(part, mesh): a bending part's skin, or null: { local:
// each bone's own matrix now (the first's in the part's frame, each next in the one before's), joints and weights (four a
// vertex of mesh), inverseBind (a matrix a bone) }; options.spec and
// options.pose(values, explode) → (part) → matrix: each guided step as an animation (a pose and which parts show, at
// time 0: KHR_node_visibility through KHR_animation_pointer); options.alt; options.unit,
// options.title, options.author and options.license (glTF's copyright: "© author, licence"); options.flatten:
// geometry.js's flatten, passed in, so the exporter's own script (export-script.js) carries no second copy of the
// shapes. → the .glb's bytes
export function toGLB(built, options = {}) {
  const chunks = [],
    bufferViews = [],
    accessors = [],
    meshes = [],
    materials = [],
    nodes = [],
    animations = [];
  let binaryLength = 0;
  const addView = (typed, target) => {
    while (binaryLength % 4) {
      chunks.push(new Uint8Array(1));
      binaryLength++;
    }
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    chunks.push(bytes);
    bufferViews.push({ buffer: 0, byteOffset: binaryLength, byteLength: bytes.byteLength, ...(target && { target }) });
    binaryLength += bytes.byteLength;
    return bufferViews.length - 1;
  };
  const addAccessor = (typed, type, extra = {}) => {
    const components = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type],
      componentType =
        typed instanceof Float32Array
          ? 5126
          : typed instanceof Uint32Array
            ? 5125
            : typed instanceof Uint8Array
              ? 5121
              : 5123;
    accessors.push({
      bufferView: addView(typed, extra.target),
      componentType,
      count: typed.length / components,
      type,
      ...extra.minMax,
    });
    return accessors.length - 1;
  };
  const bounds = (values, components) => {
    const min = Array(components).fill(Infinity),
      max = Array(components).fill(-Infinity);
    for (let k = 0; k < values.length; k++) {
      min[k % components] = Math.min(min[k % components], values[k]);
      max[k % components] = Math.max(max[k % components], values[k]);
    }
    return { min, max };
  };
  const place = (node, matrix) => {
    const pose = trs(matrix);
    if (!pose) node.matrix = Array.from(matrix);
    else {
      if (pose.translation.some((value) => Math.abs(value) > 1e-7)) node.translation = pose.translation;
      if (Math.abs(pose.rotation[3]) < 1 - 1e-7) node.rotation = pose.rotation;
    }
  };
  const skins = [],
    nodeIndexOf = new Map(),
    // (what the animations move: each part's node, and a bending part's bones, each with its matrix at time k)
    moving = [];
  for (const part of built.parts) {
    if (part.hidden || !part.batches.length) continue;
    const mesh = options.flatten(part);
    if (!mesh.count) continue;
    const positions = new Float32Array(mesh.positions),
      normals = new Float32Array(mesh.normals),
      indices = mesh.count > 65535 ? new Uint32Array(mesh.indices) : new Uint16Array(mesh.indices);
    const baseColor = part.studioColor.map(toLinear);
    const attributes = {
      POSITION: addAccessor(positions, 'VEC3', { target: 34962, minMax: bounds(positions, 3) }),
      NORMAL: addAccessor(normals, 'VEC3', { target: 34962 }),
    };
    if (mesh.colors) {
      // (a vertex's own colour where it has one, over the part's: as the engine mixes them)
      const colors = new Float32Array(mesh.count * 4);
      for (let vertex = 0; vertex < mesh.count; vertex++) {
        const alpha = mesh.colors[4 * vertex + 3] / 255;
        for (let k = 0; k < 3; k++)
          colors[4 * vertex + k] = baseColor[k] + (toLinear(mesh.colors[4 * vertex + k] / 255) - baseColor[k]) * alpha;
        colors[4 * vertex + 3] = 1;
      }
      attributes.COLOR_0 = addAccessor(colors, 'VEC4', { target: 34962 });
    }
    materials.push({
      name: part.name || part.id,
      pbrMetallicRoughness: {
        baseColorFactor: [...(mesh.colors ? [1, 1, 1] : baseColor), part.alpha],
        metallicFactor: part.metalRoughness[0],
        roughnessFactor: part.metalRoughness[1],
      },
      ...(part.alpha < 1 && { alphaMode: 'BLEND' }),
      doubleSided: true, // (an open shell, a membrane: seen from both sides, as the engine draws them)
    });
    meshes.push({
      name: part.name || part.id,
      primitives: [
        { attributes, indices: addAccessor(indices, 'SCALAR', { target: 34963 }), material: materials.length - 1 },
      ],
    });
    const node = {
      name: part.name || part.id,
      mesh: meshes.length - 1,
      extras: { lk3d: { id: part.id, ...(part.note && { note: part.note }) } },
    };
    if (options.matrix) place(node, options.matrix(part));
    nodes.push(node);
    nodeIndexOf.set(part, nodes.length - 1);
    const partNode = nodes.length - 1;
    moving.push([partNode, (animation, k) => animation.matrix(part, k)]);
    // a bending part's skin: its bones a chain under its node, the first carried as the part is
    const skin = options.bones?.(part, mesh);
    if (skin) {
      attributes.JOINTS_0 = addAccessor(skin.joints, 'VEC4', { target: 34962 });
      attributes.WEIGHTS_0 = addAccessor(skin.weights, 'VEC4', { target: 34962 });
      const joints = skin.local.map((local, b) => {
        const bone = { name: `${part.id}-bone-${b}` };
        place(bone, local);
        nodes.push(bone);
        moving.push([nodes.length - 1, (animation, k) => animation.bones?.(part, k)[b]]);
        return nodes.length - 1;
      });
      joints.forEach((joint, b) => (nodes[b ? joints[b - 1] : partNode].children = [joint]));
      node.skin = skins.length;
      skins.push({ joints, inverseBindMatrices: addAccessor(skin.inverseBind, 'MAT4'), skeleton: joints[0] });
    }
  }
  // motions: a sampler per part and path (translation, rotation) that changes along the times
  let visibility = false;
  for (const animation of options.animations || []) {
    const times = new Float32Array(animation.times),
      channels = [],
      samplers = [];
    /** @type {number | null} */
    let input = null;
    for (const [nodeIndex, matrixAt] of moving) {
      // (a bone of an animation that does not pose bones keeps its pose now)
      const poses = animation.times.map((_, k) => matrixAt(animation, k)).map((matrix) => matrix && trs(matrix));
      if (poses.some((pose) => !pose)) continue;
      const moves = (path) =>
        poses.some((pose) => pose[path].some((value, i) => Math.abs(value - poses[0][path][i]) > 1e-6));
      // (a quaternion and its negation are one turn: kept on one side, so the turn in between is the short way)
      for (let k = 1; k < poses.length; k++)
        if (poses[k].rotation.reduce((dot, value, i) => dot + value * poses[k - 1].rotation[i], 0) < 0)
          poses[k].rotation = poses[k].rotation.map((value) => -value);
      for (const [path, type] of [
        ['translation', 'VEC3'],
        ['rotation', 'VEC4'],
      ]) {
        if (!moves(path)) continue;
        if (input == null)
          input = addAccessor(times, 'SCALAR', { minMax: { min: [times[0]], max: [times[times.length - 1]] } });
        samplers.push({
          input,
          output: addAccessor(new Float32Array(poses.flatMap((pose) => pose[path])), type),
          interpolation: 'LINEAR',
        });
        channels.push({ sampler: samplers.length - 1, target: { node: nodeIndex, path } });
      }
    }
    // (a part's visibility along the times, when the animation says it: a sequence's parts faded out, below 0.05, are
    // hidden, KHR_node_visibility; an exporter older than this field ignores it, and shows them)
    if (animation.visible)
      for (const [part, nodeIndex] of nodeIndexOf) {
        const seen = animation.times.map((_, k) => (animation.visible(part, k) ? 1 : 0));
        if (seen.every((value) => value === seen[0]) && seen[0]) continue;
        if (input == null)
          input = addAccessor(times, 'SCALAR', { minMax: { min: [times[0]], max: [times[times.length - 1]] } });
        nodes[nodeIndex].extensions = { ...nodes[nodeIndex].extensions, KHR_node_visibility: { visible: true } };
        samplers.push({ input, output: addAccessor(new Uint8Array(seen), 'SCALAR'), interpolation: 'STEP' });
        channels.push({
          sampler: samplers.length - 1,
          target: {
            path: 'pointer',
            extensions: {
              KHR_animation_pointer: { pointer: `/nodes/${nodeIndex}/extensions/KHR_node_visibility/visible` },
            },
          },
        });
        visibility = true;
      }
    if (channels.length) animations.push({ name: animation.name, channels, samplers });
  }
  // guided steps: an animation each (its id, else step-N), at time 0 every part where the step puts it (taken apart,
  // moved and turned by the step's motion values) and shown or hidden by it
  const spec = options.spec || {},
    steps = options.pose ? (spec.steps || []).filter((step) => step && typeof step === 'object') : [],
    used = steps.length || visibility ? ['KHR_node_visibility', 'KHR_animation_pointer'] : [];
  /** @type {number | null} */
  let zero = null;
  for (const [i, step] of steps.entries()) {
    const state = stepState(spec, step),
      at = options.pose(Object.fromEntries((spec.motions || []).map((m) => [m.id, state.motion(m)])), state.explode),
      channels = [],
      samplers = [],
      add = (output, target) => {
        samplers.push({ input: zero, output, interpolation: 'STEP' });
        channels.push({ sampler: samplers.length - 1, target });
      };
    zero ??= addAccessor(new Float32Array([0]), 'SCALAR', { minMax: { min: [0], max: [0] } });
    for (const [part, node] of nodeIndexOf) {
      const pose = !nodes[node].matrix && trs(at(part));
      if (pose)
        for (const [path, type] of [
          ['translation', 'VEC3'],
          ['rotation', 'VEC4'],
        ])
          add(addAccessor(new Float32Array(pose[path]), type), { node, path });
      nodes[node].extensions = { KHR_node_visibility: { visible: true } };
      add(addAccessor(new Uint8Array([state.hidden(part) ? 0 : 1]), 'SCALAR'), {
        path: 'pointer',
        extensions: { KHR_animation_pointer: { pointer: `/nodes/${node}/extensions/KHR_node_visibility/visible` } },
      });
    }
    animations.push({ name: step.id || `step-${i + 1}`, channels, samplers });
  }
  // the title, the alt text and each part's note as XMP (dc:title, dc:description), besides extras
  const words = (/** @type {string} */ text) => ({
      '@type': 'rdf:Alt',
      'rdf:_1': { '@language': 'x-default', '@value': text },
    }),
    packets = [
      {
        '@context': { dc: 'http://purl.org/dc/elements/1.1/', rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#' },
        ...(options.title && { 'dc:title': words(options.title) }),
        ...(options.alt && { 'dc:description': words(options.alt) }),
      },
    ];
  for (const [part, node] of nodeIndexOf)
    if (part.note) {
      packets.push({
        '@context': packets[0]['@context'],
        'dc:title': words(part.name || part.id),
        'dc:description': words(part.note),
      });
      nodes[node].extensions = { ...nodes[node].extensions, KHR_xmp_json_ld: { packet: packets.length - 1 } };
    }
  used.push('KHR_xmp_json_ld');
  const scale = UNIT[options.unit] ?? 1;
  const held = new Set(nodes.flatMap((node) => node.children || []));
  nodes.push({
    name: options.title || 'lk3d',
    children: nodes.map((_, i) => i).filter((i) => !held.has(i)),
    ...(scale !== 1 && { scale: [scale, scale, scale] }),
  });
  const json = {
    asset: {
      version: '2.0',
      generator: 'lk3d',
      extensions: { KHR_xmp_json_ld: { packet: 0 } },
      ...((options.author || options.license) && {
        copyright: [options.author && '© ' + options.author, options.license].filter(Boolean).join(', '),
      }),
    },
    scene: 0,
    scenes: [{ name: options.title || 'lk3d', nodes: [nodes.length - 1] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binaryLength + ((4 - (binaryLength % 4)) % 4) }],
    ...(animations.length && { animations }),
    ...(skins.length && { skins: skins }),
    extensionsUsed: used,
    extensions: { KHR_xmp_json_ld: { packets } },
  };
  // the container: a 12-byte header, the JSON chunk (padded with spaces) and the binary chunk (padded with zeros)
  const text = new TextEncoder().encode(JSON.stringify(json)),
    jsonLength = text.length + ((4 - (text.length % 4)) % 4),
    binLength = json.buffers[0].byteLength,
    out = new Uint8Array(12 + 8 + jsonLength + 8 + binLength),
    data = new DataView(out.buffer);
  data.setUint32(0, 0x46546c67, true);
  data.setUint32(4, 2, true);
  data.setUint32(8, out.length, true);
  data.setUint32(12, jsonLength, true);
  data.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonLength);
  data.setUint32(20 + jsonLength, binLength, true);
  data.setUint32(24 + jsonLength, 0x004e4942, true);
  let offset = 28 + jsonLength;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

// a scene (data) straight to .glb, without a page (lk3d export, tools): posed at the motions' values (options.motion,
// else their starts) and the joints' (options.joints); options.animate: each motion as an animation, options.samples
// poses along its range
export function sceneToGLB(spec, options = {}) {
  const built = buildScene(spec, options.quality ?? 1),
    // (a scene's sequences as the motions they are: sequence.js)
    motions = [...(spec.motions || []), ...(spec.sequences || []).map((sequence) => expand(sequence, spec))],
    joints = jointsOf(spec);
  for (const part of built.parts) {
    part.tracks = tracksOf(motions, part);
    part.joint = jointOf(joints, part);
    part.bendJoints = bendsOf(joints, part);
  }
  const solveAt = (values) => joints && solve(joints, motions, values, options.joints || {});
  // a bending part's bones at the motions' values (bend.js): each bone's frame on the bent spine, as its own matrix
  // (the first's in the part's frame, each next in the one before's)
  const bonesAt = (values) => {
    // (a bending part has joints: solved, never null)
    const pose = /** @type {any} */ (solveAt(values));
    return (part) => {
      const spine = spineFor(
          part.bendJoints,
          pose.value,
          (id) => values[id] ?? startOf(motions.find((motion) => motion.id === id) || { range: [0] }),
          (id) => options.joints?.[id] != null,
        ),
        frames = Array.from({ length: BONES }, (_, b) => {
          const { at, frame } = frameAt(spine, (b * spine.length) / (BONES - 1));
          return frameMatrix(
            frame,
            [0, 1, 2].map((axis) => spine.root[axis] + at[axis]),
          );
        });
      return frames.map((matrix, b) => (b ? M.mul(M.invert(frames[b - 1]), matrix) : matrix));
    };
  };
  // its skin: each vertex weighted between the two bones either side of it along the spine at rest
  const bones = (part, mesh) => {
    if (!part.bendJoints.length) return null;
    const { root, along: given, length } = part.bendJoints[0].bend,
      size = Math.hypot(...given),
      along = given.map((value) => value / size),
      gap = length / (BONES - 1),
      joints = new Uint8Array(mesh.count * 4),
      weights = new Float32Array(mesh.count * 4);
    for (let v = 0; v < mesh.count; v++) {
      const s = Math.max(
          0,
          Math.min(
            length,
            [0, 1, 2].reduce((sum, axis) => sum + (mesh.positions[3 * v + axis] - root[axis]) * along[axis], 0),
          ),
        ),
        b = Math.min(BONES - 2, Math.floor(s / gap)),
        f = s / gap - b;
      joints.set([b, b + 1], 4 * v);
      weights.set([1 - f, f], 4 * v);
    }
    // (at rest each bone is a point of the straight spine, turned nowhere)
    const inverseBind = new Float32Array(16 * BONES);
    for (let b = 0; b < BONES; b++)
      inverseBind.set(
        frameMatrix(
          [1, 0, 0, 0, 1, 0, 0, 0, 1],
          root.map((value, axis) => -(value + along[axis] * gap * b)),
        ),
        16 * b,
      );
    return { local: bonesAt(now)(part), joints, weights, inverseBind };
  };
  const poseAt = (values) => {
    const pose = solveAt(values);
    return (part) => {
      let matrix = M.mul(M.trans(part.offset), motionMatrix(part.tracks, values));
      if (part.joint && pose) matrix = M.mul(matrix, pose.matrix.get(part.joint.id));
      return matrix;
    };
  };
  const now = { ...options.motion };
  // (a part faded out, below 0.05, at the pose exported is left out, as a hidden one is)
  for (const part of built.parts) if (fadeOf(part.tracks, now) < 0.05) part.hidden = true;
  const animations = !options.animate
    ? []
    : motions.map((motion) => {
        const [start, end] = motion.range,
          sampleCount = options.samples ?? 120,
          seconds = (end - start) / (motion.speed ?? end - start),
          // (a sequence at its pace: each stage's ms, then its hold; any other motion evenly along its range)
          paced = motion.stages
            ? pacing(motion)
            : Array.from({ length: sampleCount + 1 }, (_, k) => [
                start + ((end - start) * k) / sampleCount,
                (seconds * k) / sampleCount,
              ]),
          values = paced.map(([value]) => ({ ...now, [motion.id]: value })),
          poses = values.map(poseAt),
          bent = values.map(bonesAt);
        return {
          name: motion.stages ? motion.id : motion.name || motion.id,
          times: paced.map(([, time]) => time),
          matrix: (part, k) => poses[k](part),
          bones: (part, k) => bent[k](part),
          ...(motion.stages && { visible: (part, k) => fadeOf(part.tracks, values[k]) >= 0.05 }),
        };
      });
  return toGLB(built, {
    matrix: poseAt(now),
    animations,
    spec,
    alt: spec.alt,
    // (a step's pose: the motions at its values, each part moved out along its explode path by its amount)
    pose: (values, explode) => {
      const at = poseAt(values);
      return (part) => M.mul(M.trans(mulv(part.explode, explode)), at(part));
    },
    bones,
    unit: spec.unit,
    title: spec.title,
    author: spec.author,
    license: spec.license,
    flatten,
  });
}
