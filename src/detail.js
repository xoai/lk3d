// @ts-check
// The detail add-on (lk3d 0.9.0): new materials, surface detail, the hull shape and the brighter studio, given to the
// engine as make(builders) (geometry.js, useDetail). It holds no core of its own: what it builds with, it is given (the
// core's Mesh, lathe, matrices…), and what it returns the core reads (shapes, materials, the shaders' slots, per-part
// and per-batch uniforms, environments). The ES module and the tools give it through detailed.js; a page that loads lk3d
// as a script, through dist/lk3d-detail.min.js (detail-script.js).

// The materials: [metalness, roughness, wrap], as the core's MATERIALS, and what each look does with it (LOOKS)
const MATERIALS = {
  'brushed-metal': [0.9, 0.35],
  polished: [0.95, 0.08],
  coated: [0, 0.5],
  gel: [0, 0.3, 0.5],
  clear: [0, 0.05],
};
// each material's kind for the shaders (uDet.x)
const KIND = { 'brushed-metal': 1, polished: 2, coated: 3, gel: 4, clear: 5 };

// How every material and feature draws in every look (lk3d-realism.md R2): the table the add-on's code follows, and
// what its tests hold it to (none may lack a look). pen and ink keep a drawing readable: no noise, nothing darker than
// the theme's shade step, full colour only where it means something.
export const LOOKS = {
  'brushed-metal': {
    pen: 'a light solid, as metal',
    ink: 'bands, as metal',
    studio: 'streaks across its axis',
    webgl1: 'metal',
    flat: 'metal',
  },
  polished: {
    pen: 'a light solid, one tone cooler',
    ink: 'bands, as metal',
    studio: 'crisp reflections',
    webgl1: 'metal',
    flat: 'metal',
  },
  coated: {
    pen: 'its colour at the wash',
    ink: 'bands',
    studio: 'a clear lacquer over the colour',
    webgl1: 'paint',
    flat: 'paint',
  },
  gel: {
    pen: 'a see-through wash, its outline kept',
    ink: 'see-through, no hatching',
    studio: 'a rim, light through it',
    webgl1: 'a see-through tint',
    flat: 'a see-through tint',
  },
  clear: {
    pen: 'see-through, one highlight stroke',
    ink: 'see-through, one highlight stroke, no hatching',
    studio: 'glass, refracting 0.6',
    webgl1: 'a see-through tint',
    flat: 'a see-through tint',
  },
  subsurface: {
    pen: 'nothing',
    ink: 'nothing',
    studio: 'light wrapping round, through thin edges',
    webgl1: 'nothing',
    flat: 'nothing',
  },
};
export const LOOK_NAMES = ['pen', 'ink', 'studio', 'webgl1', 'flat'];
/** what a looks table lacks: ["material: look", …] (none for the add-on's own) */
export const lookGaps = (/** @type {Record<string, Record<string, string>>} */ table) =>
  Object.entries(table).flatMap(([name, looks]) =>
    LOOK_NAMES.filter((look) => !looks[look]).map((look) => `${name}: ${look}`),
  );

// ---- the shaders' slots (shaders.js fills them before compiling)
// declarations: the part's kind and coat (uDet), its brushed axis in the world (uAxis), its subsurface colour (uSub)
const MATERIAL = `uniform vec4 uDet; uniform vec3 uAxis; uniform vec4 uSub;`;
// studio (WebGL 2): after the light is summed (col, linear, exposed), before tone mapping
const LIGHT = `
if (uDet.x > 0.5) {
  float k = uDet.x;
  if (k < 1.5) {
    vec3 T = normalize(uAxis - N * dot(N, uAxis)), B = cross(N, T);
    float th = dot(T, H) / 0.6, bh = dot(B, H) / 0.06;
    col += F0 * exp(-2.0 * (th * th + bh * bh) / (1.0 + NoH)) * NoL * sh * 1.6 * uExposure;
    col *= 0.93 + 0.14 * vn(vO * 40.0 * mix(vec3(1.0), vec3(0.02), vec3(equal(vec3(uDet.z), vec3(0.0, 1.0, 2.0)))));
  } else if (k > 2.5 && k < 3.5) {
    float ac = 0.0025, Fc = 0.04 + 0.96 * pow(1.0 - VoH, 5.0), Fe = (0.04 + 0.96 * pow(1.0 - NoV, 5.0)) * uDet.y;
    float Dc = ac * ac / (3.14159 * pow(NoH * NoH * (ac * ac - 1.0) + 1.0, 2.0));
    col = col * (1.0 - Fe) + (Dc * 0.25 / max(VoH * VoH, 1e-3) * Fc * uDet.y * NoL * 2.6 * sh + env(R, 0.05 * uEnvMax) * Fe) * uExposure;
  } else if (k > 3.5 && k < 4.5) {
    al = mix(al, 1.0, pow(1.0 - NoV, 3.0) * 0.6);
  }
}
if (uSub.w > 0.5) col += toLinear(uSub.rgb) * (0.18 * max(0.0, 0.6 - NoL) + 0.6 * pow(max(dot(V, -L), 0.0), 4.0) * (1.0 - NoV)) * sh * uExposure;
`;
// pen: polished one tone cooler; clear one fixed highlight stroke
const PEN = `
if (uDet.x > 1.5 && uDet.x < 2.5) col *= vec3(0.96, 0.98, 1.02);
if (uDet.x > 4.5) col = mix(col, vec3(1.0), smoothstep(0.93, 0.95, dot(N, normalize(vec3(-0.5, 0.6, 0.6)))));
`;
// ink: gel and clear without hatching (their colour lit in bands, the paper's grain), clear's highlight stroke inked
const INK = `
if (uDet.x > 3.5) {
  col = mix(C * lit + vec3(0.06) * rim, uPaper, 0.08);
  if (uDet.x > 4.5) col = mix(col, uPaper, smoothstep(0.93, 0.95, dot(N, normalize(vec3(-0.5, 0.6, 0.6)))));
}
`;

/** @param {any} builders the core's builders @returns {Record<string, any>} what the add-on adds */
export function make(builders) {
  void builders;
  const axes = { x: 0, y: 1, z: 2 };
  return {
    materials: MATERIALS,
    slots: { material: MATERIAL, light: LIGHT, pen: PEN, ink: INK },
    // a part's kind, coat, axis (in the world: its matrix's column) and subsurface colour, before it is drawn
    perPart(/** @type {WebGLRenderingContext} */ gl, /** @type {any} */ prog, /** @type {any} */ part) {
      const u = prog.uniforms;
      if (!u.uDet) return;
      const a = axes[part.axis] || 0;
      gl.uniform4f(u.uDet, KIND[part.material] || 0, part.coat ?? 1, a, 0);
      const m = part.matrix,
        c = 4 * a,
        x = m ? m[c] : 1,
        y = m ? m[c + 1] : 0,
        z = m ? m[c + 2] : 0,
        l = Math.hypot(x, y, z) || 1;
      if (u.uAxis) gl.uniform3f(u.uAxis, x / l, y / l, z / l);
      const s = part.subsurface;
      if (u.uSub) gl.uniform4f(u.uSub, s ? s[0] : 0, s ? s[1] : 0, s ? s[2] : 0, s ? 1 : 0);
    },
  };
}
