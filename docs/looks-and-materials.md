# Looks and materials

## Three looks

| Look                   | WebGL 2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | WebGL 1                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `pen` (default): plain | light solids lit by the scene's sun (fixed in the scene as the reader turns it): a flat face takes one tone, up to a fifth darker facing away, and a curved one shades smoothly; faces turned up a step lighter; a one-pixel outline and thinner edges, lighter where they face the light; a soft shadow shaped like the object under it (WebGL 2; a halo on WebGL 1); accent, glowing and chosen parts in full colour, the rest in a soft wash of theirs (grey machine parts stay nearly white; organelles, layers and atoms still read by colour) | the same                                                   |
| `studio`: realistic    | physically based materials (the lighting model of Google's Filament: GGX, correlated Smith visibility, Schlick Fresnel) lit by a studio environment the engine generates and prefilters on the GPU (no image to download), soft cast shadows, ambient occlusion, a glow around glowing parts, Khronos PBR Neutral tone mapping                                                                                                                                                                                                                      | the same materials with an analytic sky                    |
| `ink`: drawn           | three bands of coloured-pencil shading, hatching in the shade, cross-hatching in creases (ambient occlusion), a hatched shadow on the paper, ink outlines, paper grain                                                                                                                                                                                                                                                                                                                                                                              | the same, with a soft contact shadow instead of a cast one |

The three looks share one sun: it shades the parts and casts the shadow, fixed in the scene, so turning the model
moves the light across it as it would in a room, and a look only changes how the light and its shadow are drawn
(hatched in ink, soft in studio and pen). The sun is high, from the right and in front of the usual first view, so it also
lights what a cut opens.

**Edges.** The pen look draws a thin line wherever a part's faces meet at more than 40°: a box's corners, a step in a
lathe's profile, a fin's rim, an open tube's end. Curved surfaces have none, and soft shapes (models, blobs, trees,
terrain, scatter, molecules, DNA) get none unless their part says `edges: true`; `edges: false` on a part leaves its
edges out, and on the scene leaves out all of them. A scene's `edges: true` draws them in the other looks too. They are
found in idle time after the first picture, only once a look needs them.

**Projection.** `view: { projection: 'ortho' }` (or `set({ projection })`) draws with an orthographic camera:
parallel lines stay parallel, as in a technical illustration. With the pen look and its edges, it is the look of an
exploded-view drawing. The default is perspective.

![The generator in the pen look, with an orthographic camera](pen-ortho.png)

The Canvas 2D fallback draws flat shading in the same bands, with coarser shapes and no edges; labels, picking and
handles still work. The reader goes round the looks with the built-in button (pen, studio, ink); `style` sets the first, and a look
lk3d does not know is drawn as `pen`. The studio environment and the glow are made only
when first needed, and their shaders compile in the background where the browser can.

## Themes

A theme sets the page behind the model, the lines, the words on the stage and the pen look's solids, in any look:
`theme: 'light'`, `'dark'`, `'blueprint'` (pale lines on blue) or `'sepia'` in the scene, the `theme` mount option or
`set({ theme })`; `'auto'` follows the reader's system (light or dark). With no theme, `ink` and `studio` keep their
own colours (the drawn look on the page's paper, the studio look before its environment) and `pen` takes `light`.

![The generator in the pen look, dark theme](pen-dark.png) ![The same, blueprint theme](pen-blueprint.png)

A theme draws its page colour into the canvas, and sets the figure's `--lk3d-*` variables on the stage itself, so the
labels, leader lines and notes follow it. Add a theme of your own to `LK3D.themes` and use it by name:

```js
LK3D.themes.slate = { ...LK3D.themes.dark, bg: '#20262e', solid: '#b8c2cc' };
```

Its colours: `bg` (the page), `ink` (the words), `line` (outlines, leader lines, label borders), `paper` (label
backgrounds), `muted` (hints), `warn` (the "not to scale" note), `highlight` (a chosen label), `solid` and `shadow`
(the pen look's solids and ground), and `dark` (true when the page is dark: light is then added, as glows and
streaks, rather than inked).

### A transparent page

`bg: 'transparent'` in a theme, or the mount option `transparent: true` (also `set({ transparent })`), paints nothing
behind the model, in any look: the canvas is cleared to nothing and the stage has no background, so whatever is behind
the figure (a page's own picture, a video's frame) shows through. Everything else still applies: the theme's lines,
solids, shadows on the ground and words, and its `dark`, which says how glows and streaks are blended (added on a dark
page, inked on a light one): choose the theme for the picture the figure will sit on. With `transparent: true` and no
theme, the pen look still takes `light`'s colours; the drawn look is transparent already (its pencil and grain are in
the solids, not in the page). A theme with a transparent `bg` takes its `paper` for the drawn look's paper.

```js
LK3D.themes.film = { ...LK3D.themes.dark, bg: 'transparent' };
LK3D.mount(el, scene, { theme: 'film', style: 'pen' }); // or { theme: 'dark', transparent: true }
```

## Materials

`metal`, `steel`, `copper`, `gold`, `plastic`, `rubber`, `paint` (the default), `glass`, `magnet`, `matte`, `wood`,
and for the sciences `tissue`, `membrane`, `skin`, `bone`, `rock`, `soil`, `ice`, `water`, `gas`. Soft ones (tissue,
membrane, skin, gas, a little bone and ice) let light wrap round into the shade and glow faintly at the rim, as light
passing into soft matter does. `color` is the drawn and pen looks' colour, `studioColor` the studio look's; `opacity` makes a
part see-through; `xray: true` makes it see-through with the "See through" control.

### Realism's materials (lk3d 0.9.0, the detail add-on)

With `dist/lk3d-detail.min.js` loaded (the ES module carries it):

| Material        | Studio (WebGL 2)                                                                                    | Pen                                  | Ink                      | Without the add-on        |
| --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------ | ------------------------- |
| `brushed-metal` | metal whose highlight streaks across the shape's `axis` (`x`, `y` or `z` on the part; x by default) | a light solid, as metal              | bands, as metal          | `metal`                   |
| `polished`      | metal so smooth the softboxes read as crisp reflections                                             | a light solid, one tone cooler       | bands                    | `metal`                   |
| `coated`        | the colour under a clear lacquer (`coat`, 0 to 1)                                                   | its colour at the part's wash        | bands                    | `paint`                   |
| `gel`           | see-through, more opaque at its rim; light from behind passes through, tinted by `subsurface`       | a see-through wash, its outline kept | see-through, no hatching | `membrane` at opacity 0.5 |
| `clear`         | `glass` refracting 0.6 unless the part gives `refract`                                              | see-through, one highlight stroke    | the same, inked          | `glass`                   |

`subsurface: '#rrggbb'` on `skin`, `tissue`, `membrane` or `gel` colours the light that wraps round into the part and
shows through its thin edges (studio only). `refract` is allowed on `glass`, `clear` and `gel`; on `gel` it costs the
picture's copy, as glass's does. `gel` and `clear` need an `opacity` below 1 (lk3d check says so); under the reader's
high contrast they are drawn opaque with their outline.

### Light a part gives: `emit` and `glow`

`emit` (0 to 4) is light a part gives all the time, in its `glow` colour (`#ffcf6a` by default): a lamp, a spark, a
firing segment drawn lit from the start. The page's `set({ glow: { id: s } })` raises a part above its `emit`, never
below it: `glow: { id: 0 }` returns it to its `emit`, not to dark. So a part the page must switch fully off has no
`emit` and is lit by `glow` alone; an `emit` part goes dark only by `hide`. In the pen look an `emit` part keeps its
soft wash (only the page's `glow` gives a part its full colour) and shows a halo only on a dark page. A glTF model's
`emissiveFactor` gives its part an `emit`, and `KHR_materials_clearcoat` makes it `coated`, unless the scene says.

## The studio look's detail (WebGL 2)

- **Surface detail**, at no cost in data: `surface: { kind, scale, strength }`, with `kind` one of `brushed` (streaks
  along x), `knurl` (a diamond grip round x), `ribs` (grooves round x), `grain` (rock, wood), `skin` (cells,
  membranes), `cast` (sandy cast metal); `scale` is bumps per unit, `strength` 0.3 to 1. A height in the part's own
  coordinates bends the normals through its screen derivatives; parts without a surface pay nothing.
- **Glass that bends the light**: `refract: 1` on a `material: 'glass'` part (0 to 2; a lens 1, a bulb 0.6). The
  picture behind the glass is copied once per frame and sampled where the surface sends it.
- **Environments**: `env: 'studio'` (default), `'warm'` or `'night'` (a dim, cool sky), and with the detail add-on
  `'bright'` (a pale cyclorama for light pages; without the add-on, `studio`).
- **With the detail add-on** (lessonkit's pages load it on every 3D page) the studio look also has rectangular
  softboxes with sharper edges (so polished and clear parts show window-like highlights), a rim light from behind and
  above (specular and wrap only, no shadow), and a floor under the dark tones (a minimum of ambient light, so a lit part
  does not sink into the dark). None of these adds a full-screen pass.
- **Seams, shading and textures on a shape** (the detail add-on; [shapes](shapes.md), [models](models.md)): `seams`
  are panel gaps drawn as grooves in studio (rings, meridians, planes, at most 16 a shape), and as thin lines in pen and
  ink only when the seam says `pen: true` and the shape is drawn solid; `shade` runs colour along one of the shape's
  axes (in pen at the part's wash); a `texture` lays a small WebP picture on the shape in its own frame, in studio only
  once decoded, every other look showing the part's `color`. Without the add-on a shape draws with none of them.
- **`exposure`** (0.5 to 2, 1 by default): the studio picture brighter or darker, with or without the add-on.
- **A dark muddle is said**: `lk3d render` warns when more than 35 % of a studio picture's model pixels are near black
  (L6), in its output and in `render.json`; lessonkit's review sheet shows it beside the picture.

The drawn look, WebGL 1 and the 2D fallback draw without these.

## Honest scale

A scene drawn to scale can show a bar that keeps its true length as the reader zooms, `scale: { bar: { length: 0.5,
label: '5 µm' } }`; a scene that is not to scale can say so on the stage, `scale: { note: 'Not to scale' }`; or both.
