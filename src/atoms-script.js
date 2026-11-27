// @ts-check
// dist/lk3d-atoms.min.js: the atoms add-on (atoms.js) for a page that loads lk3d as a script. Load it after lk3d.
import { make } from './atoms.js';

const global = /** @type {any} */ (globalThis);
// (inside the crease-shading worker, which runs the page's script text, core and add-ons together: nothing to do)
if (!global.lk3dAO) {
  const core = global.LK3D;
  if (!core || !core.use) throw new Error('lk3d-atoms: needs lk3d 0.9.0 or later, loaded first (dist/lk3d.min.js)');
  if (!core.atoms) core.use('atoms', make, []); // (a second load: nothing changes)
}
