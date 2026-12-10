# Models made elsewhere (glTF)

For forms that generated shapes cannot draw faithfully (a heart, a skull, a scanned fossil), a scene can bring glTF 2.0
binary models (`.glb`), given as base64 so they are read at once, with no network and no decoder to wait for:

```js
scene.models = {
  skull: {
    data: base64OfTheGlb,
    title: 'Homo erectus: cranium (KNM-ER 3733)',
    author: 'Smithsonian Institution',
    license: 'CC0',
    source: 'scan',
    url: 'https://3d.si.edu/…',
  },
};
scene.parts = [{ id: 'skull', name: 'Skull', shapes: [{ model: 'skull' }] }]; // or { model, node: 'Jaw' }: one node
```

The reader is an add-on: a page that loads the global script loads it after it, and only a page that shows a model
needs it (a page importing lk3d as a module, `lk3d check` and `lk3d render` have it already):

```html
<script src="https://unpkg.com/lk3d@0.10.0/dist/lk3d.min.js"></script>
<script src="https://unpkg.com/lk3d@0.10.0/dist/lk3d-models.min.js"></script>
```

Without it, a scene with a model is refused by name (`this scene draws glTF models (skull): load
dist/lk3d-models.min.js after dist/lk3d.min.js`), and an `<lk3d-figure>` refused so is drawn once the add-on comes.

Each model is credited under the figure: its title (linked to `url`), author and licence, after the figure's own
credit when the scene has an `author` or `license` ("© author, licence. 3D model: …").

## What is read

Triangle meshes; node transforms (TRS or matrix); positions and normals in any component type (quantized, normalized or
float: KHR_mesh_quantization); indices; vertex colours; materials' base colours; and the textures of one material per
model shape: texture coordinates (KHR_texture_transform applied), base colour, normal and metallic-roughness maps, as
embedded WebP, PNG or JPEG. Textures are decoded off the main thread (half size on phones) and drawn by the studio look
on WebGL 2 once ready; until then, and in the drawn look and the fallbacks, the part's `color` shows, so give it the
texture's main colour. Picking, labels, the cut, taking apart and see-through work as for any part. Pointed at or
chosen, a textured part lights at its rim and only faintly over its face, so its own colours still read.

- **Cut-outs** (feathers, leaves, hair or fins as cards): `alphaMode: MASK` drops the texels below `alphaCutoff`, in
  every look on WebGL 2 and in the shadow too; `BLEND` is drawn the same way at half (true blending would mean sorting
  every card). A `doubleSided` material shows from behind as well. In the Canvas 2D fallback, and until the map has
  loaded, a card shows whole.
- **Glass** (`KHR_materials_transmission`, a glass eye, a lens): its base colour map is left out (in a scan it is
  usually a white film) and it is painted its tint (`KHR_materials_volume`'s attenuation colour, else its base colour).
  A part made only of a model's glass is see-through glass (`opacity` 0.35, `material: glass`) unless it says
  otherwise; take the glass node apart for that: `{model: eye, node: Glass}`.
- **A colour of your own**: a model shape's `color` replaces its base colour map (its normal and metal-roughness maps
  are kept), for a map that misleads.

Not read: skins and animations, morph targets, sparse accessors, KTX2/Basis textures, and Draco or meshopt
compression (refused with a message, since they would need a decoder); a material's other extensions (sheen,
clearcoat, iridescence, emission maps) are left out.

## A file from someone else

A model may come from anyone, and lk3d reads it as such: before it uses what the file says, it checks it. Every index
into the file's lists must point at an item there; every buffer view and accessor must lie inside the file's binary
chunk, so a count can be no larger than the bytes behind it (a count of two billion over a few bytes is refused before
anything is allocated); indices must name the primitive's vertices, three to a triangle; float values must be finite;
the nodes must form trees (a node reached twice, by a loop or a second parent, is refused, and a chain of nodes however
deep is walked without recursion); a primitive's triangles are counted against the figure's triangle limit
([`maxTriangles`](api.md#mountel-scene-options--figure)) before its values are read; and an embedded image must be PNG,
JPEG or WebP, no larger than 8192 pixels a side by its header. Whatever fails is refused with a sentence, such as
`lk3d: parts[0].shapes[0]: model: accessors[3] reads past its data`. Nothing is fetched: a buffer or an image in
another file, or behind a `uri` (a web address or a `data:` URI), is refused. The images are decoded by the browser;
one it cannot decode leaves the part its colour.

## Preparing a model

Simplify and quantize it, and write it without compression, with [gltfpack](https://meshoptimizer.org/gltf/):

```sh
gltfpack -i scan.glb -o model.glb -si 0.3 -kn -km -tw     # 30 % of the triangles, named nodes kept, textures as WebP
```

A Draco-compressed file (scans often are) is first decompressed, e.g. with
[glTF-Transform](https://gltf-transform.dev/). A rigged model (an artist's animal or body usually is) is first posed:
each skinned vertex moved by its joints and the skin dropped, since lk3d draws a skinned mesh in its bind pose, often at
the wrong size or turned away. lessonkit's `./lk model add` does all three.

## Small textures on generated shapes (lk3d 0.9.0, the detail add-on)

A scene's `textures` are small pictures by name, credited as models are: `{ data | file, title, author, license, url,
source, modified }`, with `source` one of `photo`, `scan`, `made` (drawn, or made by the author's own code) or `ai`.
Each is a WebP of at most 512 pixels a side and 64 KB (`lk3d check` refuses larger, and anything not a WebP). A shape
takes one with `texture: { name, project, axis, scale, strength }`, laid on in the shape's own frame: `project` is
`plane` (along `axis`), `cylinder` (round `axis`) or `box` (each face by its own direction); `scale` is how often it
repeats over one scene unit, `strength` how much of it shows over the part's colour. Only the studio look draws it, once
it is decoded (off the main thread, as a model's maps are; `fig.ready` waits for it): every other look, and studio
before then or when the picture cannot be read, shows the part's `color`, which such a part must have (`lk3d check`,
L1).

## Structures from the PDB: `lk3d atoms` (lk3d 0.9.0)

```
npx lk3d atoms 6J5I.cif --groups groups.json --as surface --up gamma:alpha --scale 0.1
```

reads an mmCIF file (or a PDB-format one) and writes, beside it unless `--out` says, either a **surface** (`.glb`: one
closed mesh a group, the isosurface of a Gaussian density over its heavy atoms on a 2 Å grid, unsimplified: lessonkit's
`./lk model add` simplifies it) or **atoms** or **residue beads** (`--as atoms|residues`: an `.lka` block; a bead sits at
a residue's C-alpha, or a nucleotide's P, else its C4′). `groups.json` maps each part to chains and residue ranges
(`{"gamma-truc": ["G:1-48", "G:209-272"], "alpha-1": ["A"]}`); an atom in no group, a group that matches no atom, and
more than 32 groups are refused. Hydrogens, waters and lone ions are dropped; a residue stored as HETATM in a polymer
chain (a modified residue) is kept, and ligands are kept and listed. It prints each group's atoms, and the deposited
(in the file) and kept counts. `--up A:B` turns the axis from group A's centre to group B's onto +y; `--scale 0.1` turns
Å into nm. A computed model (ModelCIF, an AlphaFold DB entry) is refused without `--license` (AlphaFold DB's models
are CC BY 4.0, not CC0). The surface's header (`asset.extras.lk3d`) keeps the counts, and `measure` reads them:
`{atoms: PART}` is how many atoms the structure holds for that part, never what the screen shows. wwPDB's data files are
CC0 1.0: credit the entry, its authors, RCSB PDB and the primary citation, as `source: dataset`.

## Where a model comes from

`source` says how faithful it is: `scan` (a scan of a real specimen), `dataset` (a scientific dataset), `artist` (an
artist's model) or `ai` (made by an AI, which the credit line then calls an illustration, not a real specimen). For
teaching, prefer the first two: BodyParts3D (anatomy, CC BY-SA), the Smithsonian's 3D collection (many CC0; read each
object's terms), NIH 3D. [The fossil skull example](../examples/skull.html) uses the Smithsonian's scan of KNM-ER 3733.
