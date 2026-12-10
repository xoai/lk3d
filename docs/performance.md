# Performance

lk3d draws only when something changes, pauses when the figure is off screen, compiles the realistic look's shaders in
the background, and lowers its resolution while frames run late. These are the measurements behind that, made with
the benchmark page (`node lessonkit/js/bench.cjs` in the lessonkit repository writes `build/bench/current.html`; open
it, keep the tab in front, press Run).

## Size

The global script `dist/lk3d.min.js`, built by `npm run build`. The budget is 74.7 KB gzipped (57 KB until November 2026; 60 when the engine began checking scenes and models itself; 65 for room to grow; 67 for guided steps, the cut the reader moves, the element, and streaks and crease shading off the main thread; 68 in 0.4.0 for the figure's state and its description; 70.5 in 0.6.0 for hits, the page's own drags, turned parts, colour ramps and plane handles; 70.9 and then 71.1, 71.3, 71.5, 71.7, 71.9, 72.3, 72.5, 72.6, 72.7 in 0.8.0 for the add-on host and the scene format and sequences as motions and the story add-on's hooks and paced play and settled steps and fading and camera glides and the motion-aware box and motions that are alternatives and clips and the reader hook and the page-input pause and the tour's panel at phone width and the reader hook's rules and the page's paced, faded export, the first of the steps to at most 74.5 KB the user decided on 23 November 2026, each to the code's measured need; 72.9 after the review of sequences (27 November 2026), for camera follow over a stage's whole window and above the card's sheet and a clip's hold on the clock, the ceiling after 0.8.0; 73.7, 74.3 and then 74.5 in 0.9.0 for the detail add-on's registry, emit, exposure and high contrast, its shader slots, per-draw hooks and late add-on, and its credits and bevel marks, the second step, to the ceiling of 74.5 KB, frozen there; then 74.6 and 74.7 in 0.10.0 for the joints' solver carrying bend joints and the figure's bend hook, the first steps of the user's decision of 10 December 2026 for bending parts, to at most 75.1 KB; each a decision written in the CHANGELOG), and it is frozen at each step: a raise past 75.1 KB needs a new written decision in the CHANGELOG. `npm run size` fails past
it, and the CI workflow runs it. Two add-ons are scripts of their own, outside it, each with a budget of its own: the
glTF reader, `dist/lk3d-models.min.js` (7.7 KB, 3.9 KB gzipped; budget 5 KB), which a page loads only to show a model,
and the glTF exporter, `dist/lk3d-export.min.js` (5.9 KB, 2.9 KB gzipped; budget 3 KB), only to export.

|                                                                                                                                         | Minified | Gzipped |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- |
| lk3d 0.5.0 (the global script, unchanged: measuring and the chemistry check are tools, not in it)                                       | 174.1 KB | 67.4 KB |
| lk3d 0.4.0 (the global script; the models add-on is 7.7 KB, 3.9 KB gzipped)                                                             | 174.1 KB | 67.4 KB |
| lk3d 0.3.0 (the global script; the models add-on is 7.7 KB, 3.9 KB gzipped)                                                             | 164.0 KB | 63.6 KB |
| lk3d 0.2.1                                                                                                                              | 170.5 KB | 66.6 KB |
| lk3d 0.2.0                                                                                                                              | 166.0 KB | 64.9 KB |
| lk3d 0.1.0                                                                                                                              | 148.0 KB | 59.2 KB |
| three.js r187, the smallest page (renderer, camera, box, basic material)                                                                | 522 KB   | 131 KB  |
| three.js r187 with what lk3d does (PBR and glass, shadows, environment, orbit controls, picking, glTF, labels, bloom, shape generators) | 708 KB   | 181 KB  |

Measured with esbuild (minify, ES2020) and gzip level 9 (lk3d by `npm run size`, 24 November 2026: 72 996 bytes against a budget of 71.3 KB (73 011 bytes); the live add-on 3 016 bytes; three.js, 2 November 2026).

## Frames

Apple M3 Pro laptop, Chrome, 120 Hz screen (8.3 ms per frame), 2 November 2026. Frame = time between frames
(includes the GPU), script = lk3d's own work per frame, both median / 95th percentile in ms.

| Scene                                      | Backend   | Triangles | First picture | Frame      | Script    |
| ------------------------------------------ | --------- | --------- | ------------- | ---------- | --------- |
| Generator, drawn look, spinning            | WebGL 2   | 37 348    | 55            | 8.3 / 10.1 | 0.3 / 0.6 |
| Generator, studio look, lamp glowing       | WebGL 2   | 37 348    | 48            | 8.3 / 10.0 | 0.3 / 0.6 |
| Six generators, spinning                   | WebGL 2   | 224 088   | 80            | 8.3 / 10.2 | 0.5 / 0.6 |
| Generator on WebGL 1                       | WebGL 1   | 37 348    | 19            | 8.3 / 9.8  | 0.3 / 0.5 |
| Generator, 2D fallback                     | Canvas 2D | 14 106    | 23            | 8.3 / 9.6  | 5.3 / 6.6 |
| Jet engine on its stand (pen, cut open)    | WebGL 2   | 444 220   | 50            | 8.3 / 9.2  | 0.4 / 0.5 |
| Animal cell, studio look                   | WebGL 2   | 117 452   | 61            | 8.3 / 10.2 | 0.2 / 0.4 |
| Generator, pen look (with edges), spinning | WebGL 2   | 37 348    | 37            | 8.3 / 9.3  | 0.2 / 0.3 |
| Jet engine, 2000 flow streaks              | WebGL 2   | 444 220   | 53            | 8.3 / 8.9  | 0.8 / 1.0 |
| Jet engine, 2000 streaks, pen, dark        | WebGL 2   | 444 220   | 59            | 8.3 / 9.0  | 0.8 / 1.0 |

Every scene kept the screen's rate. The pen look's edges cost no script: they are found once, in idle time after the
first picture, and drawn by the GPU. The jet engine's rows were measured again after it was rebuilt on its test stand
(twice the triangles: the stand, flanges and bolts, casings in halves). Flow streaks were the one thing whose script
grew with what is drawn, each placed on the CPU every frame it moved (about 0.6 ms for 2000 here); on WebGL 2 the GPU
places them now (below). On this machine the GPU's cost hides under the 120 Hz frame, so the numbers that
matter most come from phones.

## On a phone-like device

No phone has been measured yet; these numbers stand in for one. Chromium with its CPU slowed 4 and 6 times (the usual
stand-ins for a mid-range and a low-end Android phone), a 390 px screen at 2.75 device pixels per CSS pixel, touch,
the laptop's own GPU (Apple M3 Pro, through Metal, not slowed), 7 November 2026, `node test/bench/phone.mjs`. Times
are ms from `LK3D.mount`; frame = time between frames while the figure turns a step each frame for 3 s, median / 95th
percentile, on a 60 Hz screen.

| Scene (reference) | Triangles | CPU | Setup | First picture | Picking ready | Crease shading done | Frame       |
| ----------------- | --------- | --- | ----- | ------------- | ------------- | ------------------- | ----------- |
| Generator         | 15 266    | 1×  | 40    | 45            | 91            | 255                 | 16.7 / 16.8 |
|                   |           | 6×  | 126   | 152           | 243           | 950                 | 16.7 / 16.8 |
| Animal cell       | 53 016    | 1×  | 36    | 40            | 114           | 832                 | 16.7 / 16.7 |
|                   |           | 6×  | 217   | 248           | 503           | 4 070               | 16.7 / 16.7 |
| Jet engine        | 215 974   | 1×  | 39    | 47            | 232           | 670                 | 16.7 / 16.7 |
|                   |           | 6×  | 235   | 309           | 590           | 2 217               | 16.7 / 16.7 |
| Solar System      | 11 332    | 6×  | 132   | 154           | 340           | 887                 | 16.7 / 16.7 |
| Molecules         | 26 856    | 6×  | 224   | 245           | 562           | 6 836               | 16.7 / 16.7 |

The first picture comes within a third of a second even at 6×. The crease shading was the slow part (up to 7 s of
CPU on the molecules at 6×), done on the page in idle slices of a few milliseconds that wait while the reader turns
the figure. Since 11 November 2026 it is worked out in a Web Worker made of lk3d's own script (the file a `<script src>`
loaded, or an inline script's text: nothing more to ship), off the page's main thread, and without the slices' pauses
it finishes sooner: at 1× (the CPU slowdown does not reach a worker, so only 1× compares fairly), shading done
in ms from mounting, `node test/bench/phone.mjs` with the engine before and after:

| Scene       | On the page, in idle slices | In the worker |
| ----------- | --------------------------- | ------------- |
| Animal cell | 970                         | 353           |
| Jet engine  | 536                         | 245           |
| Molecules   | 2 170                       | 572           |

Where no worker can be made (lk3d imported as a module, a page whose policy forbids workers) the figure shades on the
page in idle slices, as before; `fig.stats().aoWorker` says which. What this cannot show is a phone's GPU: frames held the
screen's rate here because the laptop's GPU did the drawing. A real low-end phone (and its browser) is still the
measurement that matters.

## Flow streaks

`node test/bench/flow.mjs`: the ducted fan of the image tests with n streaks between its two flows, moving, each frame
drawn with `drawNow()` and timed (lk3d's own work, median / 95th percentile in ms; the GPU's work is not in it).
Headless Chromium on the same laptop (Metal), 11 November 2026.

| Streaks | CPU | Placed on the CPU (before) | Placed on the GPU (WebGL 2) |
| ------- | --- | -------------------------- | --------------------------- |
| 2 000   | 1×  | 0.5 / 0.7                  | 0.0 / 0.1                   |
| 8 000   | 1×  | 2.0 / 2.3                  | 0.0 / 0.2                   |
| 2 000   | 6×  | 3.6 / 4.9                  | 0.1 / 1.3                   |
| 8 000   | 6×  | 13.7 / 16.6                | 0.1 / 1.3                   |

Each streak used to be placed on the CPU every frame it moved, and its geometry sent to the GPU again (over 2 MB a
frame at 8 000). On WebGL 2 each flow's paths go to the GPU once, as a float texture (a row a path: each point and its
distance along), and its streaks' fixed numbers as instance attributes; the vertex shader places each corner from the
time travelled, finding its place along the path by halving, so a frame sends one number a flow. WebGL 1 and the 2D
fallback still place them on the CPU. What this moves to the GPU (three lookups of up to 16 steps a corner) is still to
be measured on a phone's GPU.

## Surfaces a page reshapes

A surface (the live add-on's `fig.surface`) reshaped every frame: lk3d's own work for each frame, after the page has
written the heights and tones (the normals, the tones' colours, the refill and the drawing; not the page's writing, not
the GPU's work), median / 95th percentile, `node test/bench/surface.mjs`, Apple M3 Pro laptop, Chrome, resolution 1,
23 November 2026:

| Grid      | 1× CPU       | 4× CPU         | 6× CPU         |
| --------- | ------------ | -------------- | -------------- |
| 128 × 128 | 0.8 / 1.6 ms | 3.0 / 5.0 ms   | 4.7 / 6.5 ms   |
| 256 × 256 | 3.3 / 4.3 ms | 11.6 / 16.4 ms | 18.0 / 25.7 ms |

On the laptop a 256 × 256 surface leaves most of a 120 Hz frame for the page. On a phone, take 128 × 128 or less: a
6× slower CPU spends 18 ms a frame on 256 × 256, more than a 60 Hz frame has. The 2D fallback draws at most 64 × 64,
sampled from the heights.

## Sequences and the tour

`node test/bench/story.mjs`: the desk fan of the image tests with the story add-on loaded, each frame drawn with
`drawNow()` and timed while a sequence plays (stage by stage, holds included) and while the steps play by themselves,
against the same figure standing still; lk3d's own work per frame (not the GPU's), median / 95th percentile, Apple M3
Pro laptop, Chrome, 24 November 2026:

| CPU            | Still        | A sequence playing | The tour     |
| -------------- | ------------ | ------------------ | ------------ |
| as it is       | 0.0 / 0.2 ms | 0.0 / 0.2 ms       | 0.0 / 0.1 ms |
| slowed 6 times | 0.0 / 1.4 ms | 0.1 / 1.5 ms       | 0.0 / 1.5 ms |

The add-on adds nothing measurable to a frame: a sequence moves parts by the same tracks as any motion, and its holds
and the tour's dwells are waits on the clock, which draw nothing while nothing moves.

## Realism's detail add-on (lk3d 0.9.0)

The cost rule (lk3d-realism.md R5): with the core and `lk3d-detail.min.js`, the median frame (rAF to rAF) on the
phone bench grows by at most 10 % against lk3d 0.7.0's `dist/lk3d.min.js` (`BASE=`), at 1×, 4× and 6× CPU, on the
bench's scenes, the materials board in studio and a `gel` scene. Measured on 27 November 2026 (Apple M3 Pro, its own
GPU through ANGLE Metal; `BASE=…/0.7.0/dist/lk3d.min.js RATES=1,4,6 node test/bench/phone.mjs`):

| Scene                                        | Median frame, 0.7.0 → 0.9.0 with detail (1×, 4×, 6×) | GPU per frame, 0.7.0 → 0.9.0 (1×)        |
| -------------------------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| generator, cell, engine, solar, molecules    | 16.7 → 16.7 ms at each rate (0 %)                    | within noise (0.95 to 2.9 ms either way) |
| materials (studio)                           | 16.7 → 16.7 ms at each rate (0 %)                    | 1.55 → 3.14 ms                           |
| gel (studio, see-through bell, 12 lit beads) | 16.7 → 16.7 ms at each rate (0 %)                    | 1.06 → 2.15 ms                           |

So the rule holds: no frame came late at 6× CPU. What this cannot prove: the median here is held at the screen's
refresh (16.7 ms), so growth under a frame does not show; and the GPU is the laptop's, not a phone's. The GPU time,
reported where `EXT_disjoint_timer_query_webgl2` exists and never gated, is where the new shading shows: about twice
the time for the materials and gel scenes, about 1 to 1.6 ms a frame more, which a phone's GPU will feel more. The
phone bench proves CPU cost only; a real low-end phone is the measure still to take ("Devices still to measure").
Nothing new runs on the CPU per frame: the add-on's work is in the shaders and in building shapes once.

## Atoms as spheres: the gate (lk3d-realism, stage 19)

Before the atoms add-on is written, one question: can a phone's GPU draw a structure's atoms as impostor spheres
(a quad an atom, the sphere drawn in its fragment shader, as `BALL_FS` draws balls) within a frame? The prototype is
`test/bench/atoms.mjs`, not the add-on: 6J5I (ATP synthase, CC0) read by `lk3d atoms` into an `.lka` block, every
kept atom at its van der Waals radius (or a residue bead, radius 2.4 Å, at each Cα), on a phone's stage (390 CSS px at
2.75 device px per px, 1,073 px square), orthographic, the whole structure fitted to the width and turned a step each
frame. `gl_FragDepth` above 4 px of radius; below it a flat disc with an ink rim, which keeps early depth. Each frame
is drawn and waited for (a one-pixel read), so its time is the renderer's work, not the screen's rate. Median / 95th
percentile, 30 frames, 29 November 2026; the fragment count is every quad's disc, overlaps included (at most).

| Level, quads                    | Resolution  | Radius | Fragments | Software (SwiftShader, M3 Pro CPU) | Apple M3 Pro GPU (Metal) |
| ------------------------------- | ----------- | ------ | --------- | ---------------------------------- | ------------------------ |
| 38,139 atoms, instanced         | 1 (sphere)  | 7 px   | 5.8 M     | 383 / 387 ms                       | 1.4 / 2.5 ms             |
| 38,139 atoms, instanced         | 0.55 (disc) | 3.8 px | 1.75 M    | 380 / 402 ms                       | 0.9 / 1.0 ms             |
| 38,139 atoms, six vertices each | 1 (sphere)  | 7 px   | 5.8 M     | 11.7 / 12.1 ms                     | 1.0 / 1.1 ms             |
| 38,139 atoms, six vertices each | 0.55 (disc) | 3.8 px | 1.75 M    | 7.7 / 7.9 ms                       | 0.6 / 0.7 ms             |
| 5,213 residue beads, instanced  | 1 (sphere)  | 10 px  | 1.7 M     | 53 / 54 ms                         | 0.4 / 0.5 ms             |
| 5,213 residue beads, instanced  | 0.55        | 5.6 px | 0.5 M     | 52 / 53 ms                         | 0.3 / 0.4 ms             |

What it says:

- **The fragments fit in software.** 5.8 M fragments of spheres with their depth written take 11.7 ms a frame drawn in
  software, 7.7 ms as discs at the adaptive resolution's 0.55: within a 60 Hz frame (16.7 ms), with room for the rest
  of the figure. The review's estimate for 6J5I was 6 to 9 M fragments and 10 to 30 ms on a low-end Mali or Adreno;
  the count is 5.8 M here.
- **Instancing is what software cannot do.** SwiftShader spends about 10 µs an instance whatever its size (380 ms for
  the atoms at either resolution, 53 ms for 5,213 beads), so it is no stand-in for a GPU's instancing, and it is the
  renderer Chrome falls back to on a GPU it blocks. The same atoms expanded to six vertices each (2.3 MB on the GPU
  against 0.3 MB) take 11.7 ms. So the add-on should expand its quads where WebGL 2 runs in software (the renderer's
  name says SwiftShader or llvmpipe), as WebGL 1's point sprites already go without instancing.
- **What is still to measure: a real low-end phone.** Software on a laptop's twelve cores is not a Mali's fill rate.
  Open `test-results/bench-atoms.html` (written by the bench; one file, the structure inside it) on the phone, keep
  it in front, press Run, and add its rows here. The gate opens (stage 20, the add-on) only if the phone's atoms rows,
  at resolution 1 or at 0.55, hold a frame.

## Many parts

How far lk3d scales with the number of parts, measured with `node lessonkit/js/bench.cjs`: n small assemblies on a
grid (a plate, a post, a collar; every third with eight bolts; about 430 triangles each), all named, in the pen look.
Headless Chrome on the same laptop (Metal, 60 Hz), 2 November 2026; script is lk3d's work per frame, median / 95th
percentile in ms.

| Parts  | Triangles | Build (Node) | Geometry check (Node) | Frame (60 Hz) | Script      | Before parts alike were drawn together |
| ------ | --------- | ------------ | --------------------- | ------------- | ----------- | -------------------------------------- |
| 1 000  | 432 448   | 0.13 s       | 0.6 s                 | 16.7          | 2.0 / 2.7   | 2.4 / 2.6                              |
| 3 000  | 1 296 000 | 0.24 s       | 1.7 s                 | 16.7          | 4.9 / 5.5   | 18.3 / 22.0                            |
| 10 000 | 4 320 448 | 0.77 s       | 8.7 s                 | 16.7          | 16.7 / 21.4 | 62 / 70 (a frame took 66.6 ms)         |

What was fixed on the way (before: 1 000 parts cost 5.2 ms a frame; building 10 000 parts took 10 s, checking them 100 s):

- shapes alike are built once, and parts alike share one geometry (and its outlines, crease shading, edges and GPU
  buffers), placed by its matrix;
- every batch has a vertex array, so drawing it is one call, not a dozen;
- a part's uniforms are sent only when they differ from the last part's;
- the shadow map's key no longer searches for each part (a quadratic cost);
- labels are made only when first shown, and placed largest part first, never overlapping;
- the geometry check pairs parts through a spatial grid instead of testing every pair;
- parts alike are drawn together: the batches of one shape on solid parts of one material form a group, whose
  copies' matrices and their parts' state (colour and tint, glow, lit and cut) are one buffer, so each pass draws a
  group in one instanced call. A part drawn alone gets the same state as constant attributes, so both share one
  shader path.

**Only what changed, each frame** (8 November 2026). Until then every frame drawn, even one where only the camera
turned, worked out every part's matrix again (with a new array for each multiplication), wrote every copy of every
group of parts alike again and sent all of it to the GPU, and stringified the motions' values for each jointed part
and every liquid's and gas's shape. Now a part's matrix is worked out only when what places it changed, a group writes
and sends only the copies of parts that moved or changed, the joints are solved once for each change of a value, and
liquids and gases are shaped again only when a volume or a height changed (`changed.js`; see design.md). The same scene,
with a motion that lifts every fourth part, each frame drawn with `drawNow()` and timed (`node test/bench/parts.mjs`;
headless Chromium on the same laptop, Metal; median / 95th percentile in ms, the GPU's work not in it):

| Parts | Camera turning, before | after     | A motion playing, before | after     |
| ----- | ---------------------- | --------- | ------------------------ | --------- |
| 1 000 | 1.0 / 1.4              | 0.4 / 0.6 | 1.0 / 1.2                | 0.6 / 0.8 |
| 3 000 | 3.1 / 3.8              | 1.0 / 1.3 | 3.1 / 3.6                | 1.8 / 2.1 |

**What limits it now**: parts alike cost a few calls a pass however many there are; ten thousand of them keep 60
frames a second. What is left of lk3d's own JavaScript while the camera turns is a walk over every part in each pass
(whether it is drawn with its group, and the shadow's key) and the bounds of what is on screen; while parts move, the
groups they are in are sent whole (one buffer each). Parts that are each different are still drawn one by one (a model
of thousands of different parts would need its shapes merged into shared buffers). WebGPU would make that cheaper, so
it waits until a real scene needs it.

## Many figures on a page

Browsers keep only so many WebGL contexts (16 in Chrome) and lose the oldest past that, so a page of 20 figures used
to leave its first ones blank. Now the figures of a page hold at most 8: a figure far off screen makes its context
only when it comes near, and one coming near takes the context of the figure seen least recently, which keeps its
last picture on a 2D canvas until it comes back and draws again (design.md, "Many figures on a page"). The API test
mounts 24 figures and scrolls through them: each draws, at most 8 hold a context, none falls back to 2D or is blank,
and the first, scrolled back to, draws the same picture as before.

## Is a build slower?

`test/bench/ab.mjs` draws the bench scenes (`cell`, `engine`, `molecules`, `generator`) with the current build and with
the published `lk3d@latest` (fetched with `npm pack`, or `BASE=path`), in turn and in fresh pages, 10 rounds, with the
CPU at 1× and slowed 6×: the time to the first picture (from the page's call to `mount`) and the median frame while the
view turns. A metric is flagged only when the candidate is slower in a paired t-test (p < 0.05) and by more than 15 %;
one whose runs spread by more than 10 % is inconclusive and passes, and so is a run with no base. The `bench` workflow
runs it nightly in lk3d's repository and by hand, and never blocks a push. On Linux runners Chromium draws in software
(SwiftShader), so there the times only compare the two builds; they say nothing of a phone. A planted 150 ms in
`mount` is flagged (+435 %, p < 0.001); two copies of one build come out "no change" or inconclusive.

## Devices still to measure

- A recent iPhone (the adaptive resolution and the background shader compiling were tuned on one).
- A low-end Android phone (2 GB of memory, a Mali or Adreno 5xx GPU): the case lk3d's size and adaptive resolution
  are for. Open the published benchmark page on it and send the JSON the page gives. The same phone decides the atoms
  gate: `test-results/bench-atoms.html` ("Atoms as spheres", above).
