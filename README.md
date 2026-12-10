# lk3d

[![ci](https://github.com/xoai/lk3d/actions/workflows/ci.yml/badge.svg)](https://github.com/xoai/lk3d/actions/workflows/ci.yml)

A small engine for **explorable, accessible 3D diagrams built from data**: a machine, a cell, a molecule, an optical
bench, a fossil. Readers turn it, take it apart, cut it open, point at a part to read about it, and move parts by hand.
The scene is plain data (JSON), so it can be written, reviewed and checked like text.

![An AC generator, taken apart and cut open, with its parts labelled, in the drawn look](docs/generator.png)

```html
<div id="fig"></div>
<script src="https://unpkg.com/lk3d@0.10.0/dist/lk3d.min.js"></script>
<script>
  LK3D.mount(document.getElementById('fig'), {
    title: 'A bolt and a nut',
    parts: [
      {
        id: 'bolt',
        name: 'Bolt',
        note: 'its thread turns into the nut.',
        material: 'steel',
        color: '#9aa3ad',
        shapes: [{ cylinder: { r: 0.12, x0: -0.8, x1: 0.6 } }, { cylinder: { r: 0.22, x0: -0.95, x1: -0.8 } }],
      },
      {
        id: 'nut',
        name: 'Nut',
        note: 'screws onto the end of the bolt.',
        material: 'steel',
        color: '#c0c6cc',
        explode: [0.6, 0, 0],
        shapes: [{ cylinder: { r: 0.24, ri: 0.12, x0: 0.2, x1: 0.36 } }],
      },
    ],
  });
</script>
```

## What it does

- **Explore**: turn and zoom (mouse, touch, pen, keyboard) and pan (Shift-drag or right-drag); preset views; take the
  model apart (each part along its own path); cut it open, with the cut faces filled and hatched (a half, or a quarter with two planes), and move the cut through it (drag its face); see through casings;
  labels with leader lines that do not overlap; a note for each part.
- **Move parts by hand**: handles that turn (a focus ring, a rotor), slide (a piston, an object on a bench) or follow a
  path (a planet on its orbit), each also a range input for the keyboard and screen readers. Rays, field lines and
  forces as lines; streaks of air or blood flowing along paths, coloured cool to hot, as many and as fast as a page
  value says ([flow](docs/handles-and-lines.md#flow)); particles along paths; solid balls a simulation places.
- **Guided steps**: the figure explained in order, each step a few words and a state of the figure (where the camera
  looks, taken apart, cut open, which labels, a part chosen, a motion playing), gone through with Back and Next under
  the figure, said aloud as the reader comes to each, or driven by the page as its own text scrolls
  ([steps](docs/api.md#guided-steps)).
- **Mechanisms that move as they are joined**: a crank turns and its piston, rod and cam follow exactly, from joints
  rather than keys for each part ([joints](docs/handles-and-lines.md#joints-parts-posed-by-how-they-are-joined)).
- **Out to glTF**: the figure as a .glb for Blender, a game engine or a viewer, posed as shown (`fig.exportGLB()`,
  `lk3d export`), its motions as animations when asked (`fig.exportGLB({ animate: true })`, `lk3d export --animate`);
  the exporter is a script of its own (`dist/lk3d-export.min.js`), so a page that does not export does not carry it.
- **Liquids and gases by their laws**: a liquid fills its vessel to the level its volume gives, by the vessel's own
  shape, and pours through an open stopcock by Torricelli's law into the vessel below, as a falling stream; liquids
  stack by density; a gas holds its piston where pV = nRT puts it; warm air rises as a buoyant plume
  ([liquids and gases](docs/fluids.md)).
- **Shapes from a few numbers**: lathes, cylinders, tubes, coils, windings, blades for machines; cells, membranes,
  branching trees, molecules in CPK colours, DNA, rock layers, orbits for the sciences ([catalogue](docs/shapes.md)).
  glTF models for what generated shapes cannot draw, textured scans included ([models](docs/models.md)).
- **Three looks, four themes**: a clean pen look by default (light solids, thin outlines and edges, a soft shadow,
  colour where it matters), a realistic studio look (physically based materials, a generated environment, soft
  shadows, surface detail, glass that bends light) and a hand-drawn ink look, with an orthographic camera for a
  technical illustration; light, dark, blueprint and sepia themes, or the reader's own setting
  ([looks](docs/looks-and-materials.md)).
- **Dimensions**: lengths and angles drawn as on a technical drawing, their values worked out from the figure as shown,
  so a length to a part changes as the reader moves it ([dimensions](docs/handles-and-lines.md#dimensions)).
- **Honest scale**: a scale bar that keeps its true length as the view zooms, or a note saying what is not to scale.
- **Accessible**: the figure has a text description and lists its parts for screen readers; the keyboard turns it,
  zooms and goes through its parts (each said aloud with its note); every control works by keyboard, handles are read out, motion
  respects reduced-motion settings, English and Vietnamese words built in (add your own), themed by CSS variables.
- **Checked**: a JSON Schema for scenes and a validator that says what is wrong where ([format](docs/scene-format.md));
  a geometry check that finds parts running into each other when taken apart, parts hanging in the air and hidden
  labels; a molecule's chemistry checked (bond lengths against covalent radii, valences); `lk3d/measure` for the sizes,
  gaps, angles and counts a page's text states, each with its error; TypeScript types.
- **Made for AI agents too**: `npx lk3d check scene.json` and `npx lk3d render scene.json` (PNG pictures of the looks
  and poses you ask for, pen and ink by default, to look at), and an [Agent Skill](skill/lk3d/SKILL.md) that teaches an agent to build detailed, clean,
  correct figures: `npx lk3d skill install` (into `~/.claude/skills`; `--to codex` or a folder) or `npx lk3d skill
pack` (a zip to upload). The guides are also in [llms.txt](https://xoai.github.io/lk3d/llms.txt), and the schema at
  `https://xoai.github.io/lk3d/schema/1/scene.schema.json`.

## Small and fast

|                                                                                                                                   | Minified | Gzipped |
| --------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- |
| lk3d                                                                                                                              | 191 KB   | 74.5 KB |
| lk3d with the glTF reader (the models add-on), as three.js below has its loader                                                   | 199 KB   | 78.5 KB |
| lk3d with realism's materials and shapes (the detail add-on)                                                                      | 201 KB   | 79.4 KB |
| three.js r187, the smallest page                                                                                                  | 522 KB   | 131 KB  |
| three.js r187 with what lk3d does (PBR and glass, shadows, environment, controls, picking, glTF, labels, bloom, shape generators) | 708 KB   | 181 KB  |

What each source file adds is in [docs/size.md](docs/size.md); the budget is 74.7 KB gzipped, frozen at each measured step (at most 75.1 KB for bending parts).

It draws only when something changes, pauses off screen, lowers its resolution while frames run late, compiles its
realistic shaders in the background, never reads back from the GPU or the page layout while drawing, and falls back
from WebGL 2 to WebGL 1 to Canvas 2D. On a laptop every example scene holds a 120 Hz screen's rate with under 1 ms of
script per frame ([performance](docs/performance.md)); phones are still to be measured on more devices.

It runs in browsers from 2020 on: Chrome and Edge 80, Firefox 74, Safari 13.1 (iOS 13.4), Samsung Internet 13. The
bundle is built for ES2020, so older ones (an iPhone 6 kept on iOS 12) cannot run it at all.

## When not to use it

lk3d explains objects. For games, character animation (skins, morph targets), VR and AR, custom shaders or general 3D
scenes, use [three.js](https://threejs.org) or [Babylon.js](https://www.babylonjs.com); to show a single glTF model
with hotspots and AR, use [model-viewer](https://modelviewer.dev).

## Try it

The [playground](https://xoai.github.io/lk3d/playground/): write a scene as JSON and see it drawn as you type,
checked as `lk3d check` does (each problem shown where it is in the text), starting from an example; share it as a
link, or take it away as a .json or .glb file. From a checkout: `npm run playground`, then open `/playground/`.

## Use it

A page loads one script, the global `LK3D`, as above: from a CDN with its version pinned
(`https://unpkg.com/lk3d@0.10.0/dist/lk3d.min.js`, or `https://cdn.jsdelivr.net/npm/lk3d@0.10.0/dist/lk3d.min.js`), or a
copy of `dist/lk3d.min.js` next to the page. A page that shows a glTF model also loads the models add-on after it,
`dist/lk3d-models.min.js` (a scene with a model is refused without it, and says so), and a page that draws surfaces or
arrows (`fig.surface`, `fig.arrows`), or a card over the stage (`card: true`), loads the live add-on after it,
`dist/lk3d-live.min.js` (without it they are refused, naming it). A page whose scene has sequences, or that plays the
steps by themselves (`fig.tour`), loads the story add-on after it, `dist/lk3d-story.min.js`. A page that wants realism's materials (`brushed-metal`,
`polished`, `coated`, `gel`, `clear`), its shapes and surface detail (`hull`, `bevel`, `seams`, `shade`, `texture`) or
the brighter studio loads the detail add-on after it, `dist/lk3d-detail.min.js`: without it each material draws its
fallback, a shape its plain form, and a `hull` is refused, naming it. A page whose scene has a `bend` joint (parts that
bend all along a spine: tentacles, cilia, stems) loads the bend add-on after it, `dist/lk3d-bend.min.js` (without it
the scene is refused, naming it). A project with a bundler installs it and imports it (the module has the reader, surfaces and arrows):

```sh
npm install lk3d
```

```js
import LK3D from 'lk3d'; // or <script src="lk3d.min.js"> for the global LK3D
import { validate } from 'lk3d/validate'; // check a scene's form before showing it (and lk3d/lint: its geometry)
const fig = LK3D.mount(el, scene, { info: document.querySelector('#info'), onHandle: (id, v) => console.log(id, v) });
fig.set({ explode: 1 });
```

A page that writes no script of its own (Markdown, a content system) uses the element `<lk3d-figure>`, which the
same script defines: the scene from `src`, or from a JSON script inside it, and the options as attributes; the reader's
moves come as events ([the element](docs/api.md#the-element-lk3d-figure)).

```html
<script src="https://unpkg.com/lk3d@0.10.0/dist/lk3d.min.js"></script>
<lk3d-figure src="generator.json" look="pen" locale="vi"></lk3d-figure>
```

To build it yourself, or to work on it: `git clone https://github.com/xoai/lk3d.git`, then `npm install && npm run build`
(`dist/lk3d.min.js`).

- [API](docs/api.md): `mount`, its options and the figure's methods.
- [Scene format](docs/scene-format.md) · [Shapes](docs/shapes.md) · [Handles and lines](docs/handles-and-lines.md) ·
  [Looks and materials](docs/looks-and-materials.md) · [Models](docs/models.md) · [How it works](docs/design.md) ·
  [Performance](docs/performance.md) · [Accessibility](docs/accessibility.md) · [Recipes](docs/recipes.md).
- [Examples](examples/): a generator, a lens bench, a cell (and a guided tour of one), molecules, the Solar System, rock layers, a gauge, a fossil
  skull, the three looks, a circuit, air through a fan, a pendulum, a ripple tank, and a figure on a page that writes no script. `npm run examples` serves them.
- Reading a figure: drag to turn it, Shift-drag or right-drag to pan, pinch to zoom; the wheel zooms only with Ctrl
  held or once the figure has been clicked, and a finger moved up or down scrolls the page until the figure has been
  touched, so it never takes over the page's scrolling. On the keyboard, the arrow keys turn it, `+` and `-` zoom,
  Page Down and Page Up go through its parts and Escape lets go ([details](docs/api.md#the-readers-controls)).
- From the command line ([details](docs/api.md#the-command-line)):
  - `lk3d check scene.json [--json]`: form and geometry, and the scene's size; exit code 1 on any problem.
  - `lk3d render scene.json [--looks …] [--poses …] [--theme NAME] [--ortho] [--width 640] [--out DIR]`: PNG pictures
    of the looks and poses you ask for (pen and ink, at rest, apart and cut, by default), drawn by the engine in a
    headless browser (needs Playwright; from a checkout of the repository, `npm run build` first).
  - `lk3d export scene.json [out.glb] [--animate] [--motion id=value,…]`: the scene as glTF 2.0 binary.

## Develop

```sh
npm install
npm test               # geometry, models, handles, the validator, the geometry check, the skill, the locales
npm run typecheck      # the TypeScript types
npm run size           # fails if the bundle is over its budget (74.7 KB gzipped, BUDGET_KB in build.mjs)
npm run test:visual    # reference scenes compared with stored pictures (Chromium and Firefox on macOS; all three on Linux, in CI)
npm run lint           # ESLint and Prettier
npm run docs           # the scene-format reference and the shape pictures, made again
```

lk3d began as the 3D engine of [lessonkit](https://github.com/xoai/lessonkit), which builds verified interactive
lessons, and is developed there, in `packages/lk3d`. [github.com/xoai/lk3d](https://github.com/xoai/lk3d) is that
folder with its history, kept in step ([contributing](https://github.com/xoai/lk3d/blob/main/CONTRIBUTING.md)).

## Licence

MIT: the engine; its notice heads every built file, and stays with every copy of it. A figure you make with it is yours,
under the terms you choose: give the scene its `author` and `license` (and a `url`), and lk3d credits it under the figure
("© author, licence") and writes them into an exported .glb as glTF's `copyright`. lk3d's own name sits in the corner of
every figure it draws, and an exported .glb names it as its `generator`.
