// @ts-check
// dist/lk3d-bend.min.js: bending parts (bend.js) for a page that loads lk3d as a script (dist/lk3d.min.js). Load it
// after lk3d; a scene with a bend joint then mounts. It joins through LK3D.use, which refuses it, naming what it lacks,
// on a core too old for it.
import { posePart } from './bend.js';

const global = /** @type {any} */ (globalThis);
// (inside the crease-shading worker, which runs the page's script text, core and add-ons together: nothing to do)
if (!global.lk3dAO) {
  const core = global.LK3D;
  if (!core || !core.use) throw new Error('lk3d-bend: load lk3d 0.10.0 or later first');
  if (!core.bend) core.use('bend', { pose: posePart }, ['refill']); // (a second load: nothing changes)
}
