// @ts-check
// dist/lk3d-detail.min.js: the detail add-on (detail.js) for a page that loads lk3d as a script (dist/lk3d.min.js). Load
// it after lk3d; a scene with a hull then mounts, and new materials, details and env: 'bright' are drawn as they are. It
// joins through LK3D.use; loaded after a figure was mounted, that figure is drawn again with it.
import { make } from './detail.js';

const global = /** @type {any} */ (globalThis);
// (inside the crease-shading worker, which runs the page's script text, core and add-ons together: nothing to do)
if (!global.lk3dAO) {
  const core = global.LK3D;
  if (!core || !core.use) throw new Error('lk3d-detail: needs lk3d 0.9.0 or later, loaded first (dist/lk3d.min.js)');
  if (!core.detail) core.use('detail', make, []); // (a second load: nothing changes)
}
