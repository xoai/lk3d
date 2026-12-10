// Values read off keys: a motion's track (motion.js), a joint's drive or follow (joints.js) and a bend's wave (bend.js)
// read them the same way, from this one place (small and free of the engine's maths, so the bend add-on carries it).
// a value between keys [[t, v], …] (v a number or a vector), held past the first and last
export function between(keys, t, ease) {
  let keyIndex = 0;
  while (keyIndex + 2 < keys.length && t > keys[keyIndex + 1][0]) keyIndex++;
  const [t0, before] = keys[keyIndex],
    [t1, after] = keys[Math.min(keyIndex + 1, keys.length - 1)];
  let fraction = t1 > t0 ? Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) : 0;
  if (ease) fraction = fraction * fraction * (3 - 2 * fraction);
  return Array.isArray(before)
    ? before.map((value, i) => value + (after[i] - value) * fraction)
    : before + (after - before) * fraction;
}

// a joint's value from another value (a motion's, a joint's): scaled (ratio, offset) or read off keys
export const scaled = (rule, value) =>
  rule.keys ? between(rule.keys, value) : value * (rule.ratio ?? 1) + (rule.offset ?? 0);
