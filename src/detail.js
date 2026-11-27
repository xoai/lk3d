// @ts-check
// The detail add-on (lk3d 0.9.0): new materials, surface detail, the hull shape and the brighter studio, given to the
// engine as make(builders) (geometry.js, useDetail). It holds no core of its own: what it builds with, it is given (the
// core's Mesh, lathe, matrices…), and what it returns the core reads (shapes, materials, the shaders' slots, per-part
// and per-batch uniforms, environments). The ES module and the tools give it through detailed.js; a page that loads lk3d
// as a script, through dist/lk3d-detail.min.js (detail-script.js).
/** @param {any} builders the core's builders @returns {Record<string, any>} what the add-on adds */
export function make(builders) {
  void builders;
  return {};
}
