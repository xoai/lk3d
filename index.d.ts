// Types for lk3d: the options of mount(), the figure it returns, and the rest of the page API. The scene's own types
// (Scene, Part, Shape, Handle, Motion, Joint, …) are generated from schema/scene.schema.json into scene.d.ts and
// re-exported from here.

import type { Scene, Look, SceneTheme, Vec3, Color, JointFields, Step } from './scene.js';
export * from './scene.js';

/** the themes lk3d has by name (a scene may also say 'auto') */
export type ThemeName = Exclude<SceneTheme, 'auto'>;
/** a theme's colours ("#rrggbb"): add one to LK3D.themes to use it by name */
export interface Theme {
  /** the page behind the model ('transparent': none); the words (and text lines); the lines (outlines, leader
   * lines, label borders) */
  bg: Color | 'transparent';
  ink: Color;
  line: Color;
  /** label backgrounds; hints and credits; the "not to scale" note; a chosen label */
  paper: Color;
  muted: Color;
  warn: Color;
  highlight: Color;
  /** the pen look's solids and its ground shadow */
  solid: Color;
  shadow: Color;
  /** light is added (not inked) on a dark page */
  dark: boolean;
}

/** a value read off another: times ratio (1) plus offset (0), or off keys [the other's value, this one's] */
export type Scaled = Omit<NonNullable<JointFields['follow']>, 'joint'>;
/** a motion as the page drives it */
/** a sequence (fig.sequence): its value from 0 to its number of stages (2.5: halfway through stage 3), played paced,
 * each stage over its ms and then its hold; a build starts at its end, built, and its first play builds it from nothing */
export interface SequenceHandle {
  readonly value: number;
  readonly stages: number;
  /** the stage begun: 3 at 2.5 and at 3.0; 0 at 0 */
  readonly stage: number;
  readonly playing: boolean;
  /** at once */
  set(v: number): void;
  /** paced: to its end (a teardown at its end: back), or to `to`, or back to 0; resolves at its end, or when stopped */
  play(o?: { to?: number; back?: boolean; camera?: boolean }): Promise<void>;
  stop(): void;
}
/** the tour's options (fig.tour) */
export interface TourOptions {
  /** the step it starts at: its place or id (0) */
  from?: number | string;
  /** only these steps, in this order: ids or places */
  steps?: (number | string)[] | null;
  /** ms at every step; else each step's dwell, else its reading time */
  dwell?: number | null;
  loop?: boolean;
  /** a Play/Pause button in the steps panel (true) */
  button?: boolean;
}
/** the steps played by themselves: each step's glides and plays waited for, then its dwell */
export interface TourHandle {
  readonly playing: boolean;
  /** the step's place */
  readonly at: number;
  play(): void;
  pause(): void;
  next(): void;
  back(): void;
  /** paused and forgotten (the state's tour: null) */
  stop(): void;
}
/** what onStory hears */
export type StoryEvent =
  | { type: 'step'; index: number; step: Step }
  | { type: 'stage'; sequence: string; stage: number; of: number; title?: string }
  | { type: 'pause'; by: 'reader' | 'page' | 'hidden' }
  | { type: 'end' };

export interface MotionHandle {
  readonly value: number;
  readonly playing: boolean;
  set(v: number): void;
  play(): void;
  stop(): void;
}

export interface Strings {
  model: string;
  hintTouch: string;
  hintMouse: string;
  /** what the keys do, for screen readers (the figure's description) */
  keys: string;
  /** the name of the list of parts, for screen readers */
  parts: string;
  /** the name of the card's × button */
  close: string;
  credit: string;
  ai: string;
  creditTexture: string;
  creditAtoms: string;
  modified: string;
  photo: string;
  made: string;
  apart: string;
  apartLabel: string;
  takeApart: string;
  putTogether: string;
  takeApartTitle: string;
  cut: string;
  cutTitle: string;
  xray: string;
  xrayTitle: string;
  labels: string;
  labelsTitle: string;
  studio: string;
  ink: string;
  pen: string;
  styleTitle: string;
  front: string;
  side: string;
  top: string;
  home: string;
  play: string;
  pause: string;
  /** the slider that moves the cut, while it is on, and what a screen reader calls it */
  cutAt: string;
  cutAtLabel: string;
  /** what screen readers call the list of the figure's dimensions */
  dimensions: string;
  /** the guided steps' panel, its buttons, and where the reader is ("{n}" and "{count}" are filled in) */
  steps: string;
  back: string;
  next: string;
  stepOf: string;
  /** the decimal mark in numbers read out (handles) */
  decimal: string;
  /** between a pair's two numbers (a plane handle's value): ', ' in English, '; ' in Vietnamese */
  coordinates: string;
  /** a plane handle's input, named by the handle's label and its axis: '{label}, {axis}' */
  planeAxis: string;
  /** a plane handle's axis along x, y or z, or else its first and second */
  alongX: string;
  alongY: string;
  alongZ: string;
  firstAxis: string;
  secondAxis: string;
  /** a control the page has locked against the reader: its title */
  locked: string;
  /** the figure in words (describe(), D): taken apart, put together, cut open across {axis}, at a slant, a quarter
   * cut away, see-through; and the Describe button */
  saidApart: string;
  saidTogether: string;
  saidCut: string;
  saidSlant: string;
  saidQuarter: string;
  saidXray: string;
  describe: string;
  describeTitle: string;
}

/** a handle's value: a number (degrees, scene units, or a share of a path), or for a plane handle [u, v], scene units
 * along its two axes from where the part is drawn (narrow it with typeof) */
export type HandleValue = number | [number, number];

/** the ray from the eye through a point of the stage: origin on the near plane, direction of length 1 */
export interface Ray {
  origin: Vec3;
  direction: Vec3;
}
/** what fig.hit() finds: the part's id (a surface's id; null for a page's plane), the point and the face's direction
 * there (facing the eye), how far along the ray from its origin, and whether what is seen is a cut face */
export interface Hit {
  id: string | null;
  point: Vec3;
  normal: Vec3;
  distance: number;
  cut: boolean;
}
export interface HitOptions {
  /** where the ray meets this plane instead (id null); null when parallel or behind */
  plane?: { point: Vec3; normal: Vec3 };
  /** false: parts only */
  surfaces?: boolean;
  /** parts fainter than this let the ray through (0.3) */
  minAlpha?: number;
}
/** a page's turn of a part: degrees about axis, through center (a point of the part at rest; the origin by default) */
export interface Turn {
  axis: Vec3;
  angle: number;
  center?: Vec3;
}
/** a page's move of a part: a shift, or a shift (in the scene's axes, after the turn) and a turn */
export type Move = Vec3 | { by?: Vec3; turn?: Turn };
/** a colour ramp: 2 to 4 stops, or a ramp's name ('cool', 'heat') */
export type Ramp = Color[] | string;

export interface MountOptions {
  /** an element for the name and note of the part pointed at, and what it says when none is */
  info?: HTMLElement;
  infoIdle?: string;
  /** true: a card over the stage (on the right; a sheet at the bottom on a narrow screen) for the part the reader
   * chooses: its eyebrow, name, note and source (the scene's part.card), and what the page adds with fig.card. Its ×
   * and Escape let the part go */
  card?: boolean;
  /** false: no built-in buttons (nor the steps' panel, unless `steps` says otherwise) */
  controls?: boolean;
  /** false: no panel for the scene's steps under the figure (the page goes through them with fig.step) */
  steps?: boolean;
  /** the step the figure starts at, by its place (from 0) or id (the first); -1: before the first, the figure at its
   * own start (Next goes to the first) */
  step?: number | string;
  /** the reader went to another step with the panel's Back or Next (not the page's own fig.step) */
  onStep?: (index: number, step: Step, by: 'reader' | 'page' | 'tour') => void;
  /** a stage of a sequence begun as it plays (the story add-on): the page's own caption for it; the tour's events too */
  onStory?: (event: StoryEvent) => void | Promise<unknown>;
  style?: Look;
  theme?: string;
  labels?: Labels;
  /** nothing painted behind the model, in any look (the theme's lines, solids and words still apply) */
  transparent?: boolean;
  /** a part chosen by the reader (a tap, a click, a handle reached by Tab), or null when they let it go */
  onPick?: (part: BuiltPart | null) => void;
  /** the part under the pointer, as it moves onto one or off it (null) */
  onHover?: (part: BuiltPart | null) => void;
  /** a handle moved by the reader (not by the page's own set()) */
  onHandle?: (id: string, value: HandleValue) => void;
  /** the cut moved by the reader, by its face or its slider (not by the page's own set()) */
  onSection?: (section: { normal: Vec3; offset: number }) => void;
  /** what a screen reader says for a handle's value; axis: 0 or 1 for a plane handle's two inputs */
  handleText?: (id: string, value: HandleValue, axis?: 0 | 1) => string | undefined;
  /** a press over the figure (the mouse's main button, a touch, a pen), before handles, the cut face and the camera:
   * return true to take the gesture (the view does not turn, a touch does not scroll the page) */
  onPress?: (hit: Hit | null, event: PointerEvent) => boolean | void;
  /** each move of a gesture onPress took */
  onDrag?: (hit: Hit | null, event: PointerEvent) => void;
  /** the end of a gesture onPress took (released or cancelled) */
  onRelease?: (hit: Hit | null, event: PointerEvent) => void;
  /** the figure changed, and who changed it: at most once a frame; while the reader drags, every 250 ms and once
   * more when the view stops; a playing motion at most every 250 ms. A set() inside it does not call it again */
  onChange?: (state: FigureState, cause: ChangeCause) => void;
  /** what the reader may not change (the page's set, step and handle().set still may); fig.lock() changes it */
  lock?: Lockable[];
  /** 'en' (default), 'vi', or any key of LK3D.locales */
  locale?: string;
  strings?: Partial<Strings>;
  /** the page's own class for the built-in buttons */
  buttonClass?: string;
  /** shape detail (1; 0.6 on small screens) */
  quality?: number;
  /** the most triangles the scene may have here (1 million where memory is small: a screen under 700 px a side, or
   * navigator.deviceMemory under 4 GB; else 10 million, 2 million a part): over it, the scene is built coarser (down to
   * a quarter of `quality`), else refused with an Error */
  maxTriangles?: number;
  /** the full rules to check the scene by before it is built (`validate` from 'lk3d/validate'): its first problem is
   * thrown as an Error naming the place. Without it, the engine's own guard checks what building needs */
  validate?: (scene: unknown) => { path: string; message: string }[];
  maxDpr?: number;
  adaptive?: boolean;
  ao?: boolean;
  /** for testing: the 2D fallback, or WebGL 1 */
  force2d?: boolean;
  webgl1?: boolean;
}

/** what the card over the stage shows (fig.card): each field over the chosen part's own (title: its name; body: its
 * note; eyebrow and source: its scene card). Text may hold the simple HTML a note may; rows are [label, value] pairs,
 * a number's decimal mark the locale's */
export interface CardContent {
  eyebrow?: string;
  title?: string;
  body?: string;
  rows?: [string, string | number][];
  source?: string;
}

/** a part as the engine built it */
export interface BuiltPart {
  id: string;
  name: string;
  note: string;
  /** the scene's card fields for it (eyebrow, source), or null */
  card: { eyebrow?: string; source?: string } | null;
  group: string;
  min: Vec3;
  max: Vec3;
  center: Vec3;
  triangleCount: number;
  [k: string]: unknown;
}

/** points along a path; setting speed, offset or visible draws again */
export interface Particles {
  /** scene units a second */
  speed: number;
  /** how far along the path they are, as a share of it */
  offset: number;
  visible: boolean;
  remove(): void;
}
/** balls the page places (x, y, z and a place on the colour ramp, 0 to 1, in positionsAndColors); add one to version
 * after moving them */
export interface Balls {
  positionsAndColors: Float32Array;
  count: number;
  radius: number;
  version: number;
  visible: boolean;
  resize(n: number): void;
  remove(): void;
}
/** streaks along paths; setting speed, amount or visible draws again */
export interface Flow {
  /** scene units a second */
  speed: number;
  /** the share of the streaks drawn, 0 to 1 */
  amount: number;
  visible: boolean;
  set(
    o: Partial<Pick<FlowOptions, 'speed' | 'amount' | 'length' | 'width' | 'spread' | 'opacity' | 'ramp'>> & {
      visible?: boolean;
    },
  ): void;
  remove(): void;
}
export interface FlowOptions {
  /** one path, or several (the streaks are shared out among them) */
  path?: Vec3[];
  paths?: Vec3[][];
  closed?: boolean;
  /** streaks (300; at most 8000) */
  count?: number;
  speed?: number;
  amount?: number;
  /** a streak's length, as a share of its path (0.12) */
  length?: number;
  /** its width in CSS pixels (1.6; at least 1.25) */
  width?: number;
  /** how far streaks wander from the path, in scene units (0) */
  spread?: number;
  opacity?: number;
  /** colours along the path: 'cool', 'heat', one colour, or up to four */
  ramp?: 'cool' | 'heat' | Color | Color[];
  /** a part whose movement the streaks follow */
  part?: string;
}

export interface Stream {
  /** how fast it moves, scene units a second */
  speed: number;
  /** how thick it is, 0 to 1 and beyond */
  density: number;
  visible: boolean;
  set(
    o: Partial<Pick<StreamOptions, 'speed' | 'density' | 'turbulence' | 'swirl' | 'ramp'>> & { visible?: boolean },
  ): void;
  remove(): void;
}
export interface StreamOptions {
  /** the path along its middle (2 to 16 points) */
  path: Vec3[];
  /** its radius: one number, or stops along the path [f, rOut] or [f, rIn, rOut] (f from 0 to 1) */
  radius?: number | ([number, number] | [number, number, number])[];
  /** scene units a second, where its relative speed is 1 (by continuity: at its start) */
  speed?: number;
  /** its speed along the path as stops [f, fraction of speed]; without them, from continuity (faster where narrower) */
  speeds?: [number, number][];
  /** where along the path (0 to 1) it starts to fade out (0.7) */
  fade?: number;
  density?: number;
  /** how much the filaments are stirred (0.5), and how much more towards the edge as it goes (0.5) */
  turbulence?: number;
  swirl?: number;
  /** colours along the path: 'cool', 'heat', one colour, or up to four */
  ramp?: 'cool' | 'heat' | Color | Color[];
}

/** a surface the page shapes: heights for each point of a grid (index i + nx * j, i along x, j along z), drawn as one
 * smooth mesh (the live add-on, dist/lk3d-live.min.js, or the ES module) */
export interface SurfaceOptions {
  /** what hit() returns for it ('surface-1', … by default) */
  id?: string;
  /** across x and z, in scene units */
  size: [number, number];
  /** points along x and z, 2 to 512 each */
  res: [number, number];
  /** the grid's centre */
  at?: Vec3;
  /** degrees about x, y, z */
  rot?: Vec3;
  material?: string;
  color?: Color;
  studioColor?: Color;
  /** a ramp for its tones */
  colors?: Ramp;
  smooth?: boolean;
}
export interface Surface {
  readonly id: string;
  /** scene units above `at`, written by the page */
  heights: Float32Array;
  /** 0 to 1 along the ramp, when colors was given */
  tones: Float32Array | null;
  /** after writing heights or tones: drawn in the next frame */
  update(): void;
  /** the height at a point of the surface's own frame (bilinear); NaN outside it */
  heightAt(x: number, z: number): number;
  visible: boolean;
  remove(): void;
}
/** arrows: lines with a cone at each tip (the live add-on, or the ES module) */
export interface ArrowsOptions {
  count?: number;
  radius?: number;
  /** the cone at the tip: by default 4 times the radius long and 2.2 times as wide, at most 40 % of the arrow */
  head?: { length?: number; radius?: number };
  color?: Color;
  studioColor?: Color;
  glow?: Color;
}
export interface Arrows {
  /** arrow k from `from` to its tip at `to` (its own radius if given); set(k, null) hides it */
  set(k: number, from: Vec3 | null, to?: Vec3, radius?: number): void;
  clear(): void;
  glow(v: number): void;
  remove(): void;
  visible: boolean;
}

export interface Lines {
  set(k: number, a: Vec3 | null, b?: Vec3): void;
  clear(): void;
  glow(v: number): void;
  remove(): void;
  visible: boolean;
  radius: number;
}

export type ViewName = 'front' | 'side' | 'top' | 'iso' | 'home';
/** which labels show: on hover and when taken apart, all, none, or exactly those of these parts (ids or groups) */
export type Labels = 'auto' | 'all' | 'none' | string[];
/** a camera: degrees, scene units; zoom instead of dist: how close (2: twice as close as the whole model) */
export interface CameraView {
  yaw?: number;
  pitch?: number;
  dist?: number;
  zoom?: number;
  target?: Vec3;
}

/** what the page can lock against the reader: the camera (orbit, pan, zoom, the view buttons), taking apart, the
 * cut, see-through, the steps' Back and Next, the handles, and playing or pausing motions */
export type Lockable = 'camera' | 'explode' | 'cut' | 'xray' | 'steps' | 'handles' | 'motions';
/** who changed the figure: the reader (gestures, the built-in controls, the steps' panel, the handles' inputs), the
 * page (its own calls, fig.step too) or a playing motion */
export type ChangeCause = 'reader' | 'page' | 'tour' | 'motion';
/** what the reader can change, as one plain object (JSON): fig.state() gives it, fig.set() takes it (or any part of
 * it), LK3D.encodeState() makes it a link. While something moves (a step, the camera, taking apart, the cut) it holds
 * where that is going */
export interface FigureState {
  v: 1;
  /** the step shown: its id, else its place from 0; -1 before the first (or none) */
  step: string | number;
  explode: number;
  /** 0: whole; 1: cut at the section; between: the cut sweeping in */
  cut: number;
  section: { normal: Vec3; offset: number; second: { normal: Vec3; offset: number } | null };
  xray: boolean;
  labels: Labels;
  style: Look;
  /** null: none set */
  theme: string | null;
  camera: { yaw: number; pitch: number; dist: number; target: Vec3 };
  /** motions' values, by id */
  motion: Record<string, number>;
  /** the motions playing, by id */
  playing: string[];
  /** the tour (the story add-on): null, or whether it plays; set() makes it at the state's step, paused */
  tour?: { playing: boolean } | null;
  /** handles' values, by their part's id */
  handles: Record<string, HandleValue>;
  joints: Record<string, number>;
  selected: string | null;
  /** the parts and groups hidden by the page */
  hide: string[];
  /** liquids' volumes, by their part's id */
  liquids: Record<string, number>;
  /** how open each vessel is, 0 to 1 (a vessel whose valve is a motion: not here, its motion says) */
  vessels: Record<string, { open: number }>;
  /** gases' moles and temperature (K), by their part's id; p and mass when the page set them */
  gases: Record<string, { n: number; T: number; p?: number; mass?: number }>;
}

export interface Figure {
  /** '' while the figure waits for a WebGL context (far off screen on a page holding many figures) */
  readonly renderer: 'webgl2' | 'webgl1' | '2d' | '';
  readonly hifi: boolean;
  readonly parts: BuiltPart[];
  /** resolves once the figure is complete: its first picture, the crease shading, every texture */
  readonly ready: Promise<Figure>;
  /** change the figure: any of these, or a whole state (fig.state()), whose step is applied first and the rest over
   * it (onChange is called, with 'page'; onHandle is not) */
  set(o: {
    /** a state's version (FigureState) */
    v?: 1;
    /** go to a step at once, by its place (from 0) or id; -1: before the first */
    step?: number | string;
    /** handles' values, by their part's id */
    handles?: Record<string, HandleValue>;
    /** choose a part (or null) */
    selected?: string | null;
    /** the motions playing, by id (the others are paused) */
    playing?: string[];
    liquids?: Record<string, number>;
    vessels?: Record<string, { open: number }>;
    gases?: Record<string, { n?: number; T?: number }>;
    /** the spin angle, degrees, of parts with `spin` */
    spin?: number;
    explode?: number;
    /** the cut: on, off, or how far its plane has swept in (0: just outside the model, nothing cut; 1: at the section) */
    cut?: boolean | number;
    /** the cut's plane: what lies on the side the normal points to, beyond offset along it, is cut away */
    section?: {
      normal?: Vec3;
      offset?: number;
      /** a quarter cut's second plane, or null for none */
      second?: { normal?: Vec3; offset?: number } | null;
    };
    xray?: boolean;
    labels?: Labels;
    style?: Look;
    theme?: string | null;
    /** nothing painted behind the model */
    transparent?: boolean;
    /** the camera, placed at once (a gliding view stops) */
    camera?: CameraView;
    /** how fast particles and flows move (1; 0.2 for slow motion) */
    timeScale?: number;
    /** the camera: perspective, or ortho (parallel lines stay parallel) */
    projection?: 'perspective' | 'ortho';
    glow?: Record<string, number>;
    hide?: string[];
    /** a shift, or { by, turn }: T(explode + by) · R(center, axis, angle), before motions, joints and handles */
    move?: Record<string, Move>;
    /** motions' values, by id */
    motion?: Record<string, number>;
    /** joints' values, by id, over their drives (a joint held by a rod or an aim keeps to it); each call replaces the last */
    joints?: Record<string, number>;
    /** the dimensions shown, by id ([]: none), or null: the scene's own (those not hidden) */
    dimensions?: string[] | null;
  }): void;
  /** what the reader can change, now (or where it is going, while it moves): set(state()) leaves the picture as it is */
  state(): FigureState;
  /** what the reader may not change from now on ([]: nothing); the page's own calls still may */
  lock(list: Lockable[]): void;
  /** the figure in words, as a screen reader hears it (the D key): the title, taken apart or not, the cut,
   * see-through, the step, and the scene's own sentences (scene.describe) */
  describe(): string;
  /** a PNG of the figure as drawn now (no HTML labels), as a data URL; it draws first, waiting while shaders
   * compile, in WebGL or 2D, on screen or not. It rejects for a figure the page hides (display: none) */
  picture(): Promise<string>;
  /** a motion of the scene, to set or play */
  /** the figure as glTF 2.0 binary (.glb), posed as it is now; animate: each motion as an animation; each guided step
   * an animation of its own (its pose and which parts show, at time 0). Needs the
   * exporter: import lk3d/export, or load dist/lk3d-export.min.js after dist/lk3d.min.js (it throws without) */
  exportGLB(o?: { animate?: boolean; samples?: number }): Uint8Array;
  motion(id: string): MotionHandle | undefined;
  /** a sequence (the story add-on, dist/lk3d-story.min.js): a teardown or a build played stage by stage */
  sequence(id: string): SequenceHandle | undefined;
  /** the steps played by themselves (the story add-on): made on the first call, its options then; false: pause it */
  tour(options?: TourOptions | false): TourHandle | undefined;
  /** fn run as lk3d's own callbacks are: what it changes on the figure is not page input (a tour does not pause) */
  quietly(fn: () => void): void;
  /** a liquid by its part: its volume, its surface's height in the scene; set its volume */
  liquid(
    id: string,
  ): { readonly volume: number; readonly level: number | null; set(o: { volume?: number }): void } | undefined;
  /** a vessel: how open its outlet is (0 to 1), what pours out a second; open it (when no motion does) */
  vessel(id: string): { readonly open: number; readonly flow: number; set(o: { open?: number }): void } | undefined;
  /** a gas by its part: its height (where its piston rests), its moles and temperature; heat it, add to it */
  gas(id: string):
    | {
        readonly height: number;
        readonly n: number;
        readonly T: number;
        set(o: { n?: number; T?: number; p?: number; mass?: number }): void;
      }
    | undefined;
  /** a buoyant plume of air or gas rising from `at`: widening and slowing as one does (a stream) */
  plume(o: { at: Vec3; height: number; radius?: number } & Partial<StreamOptions>): Stream;
  /** glide the camera there, over ms milliseconds (0: at once); else worked out from the move, 500 ms to 1.6 s (its turn,
   * its zoom, how far it goes), the distance gliding in log, a far move pulling back a little on the way */
  view(v: ViewName | [number, number] | CameraView, o?: { ms?: number }): void;
  /** zoom by a factor (2: twice as close), towards a point of the stage (CSS pixels) if given */
  zoom(factor: number, x?: number, y?: number): void;
  /** how close the view is: 1 fits the whole model */
  readonly zoomLevel: number;
  explode(v: number): void;
  focus(ids: string[], o?: { yaw?: number; pitch?: number; ms?: number }): void;
  /** the scene's guided steps */
  readonly steps: Step[];
  /** go to a step by its place (from 0) or id: its state glided to (ms: 0, at once); onStep is called with by 'page'
   * (not for settled: true, a step as a picture) */
  step(which: number | string, o?: { ms?: number; settled?: boolean }): void;
  /** the step shown, from 0 (-1: the scene has none) */
  readonly currentStep: number;
  camera(): { yaw: number; pitch: number; dist: number; target: Vec3 };
  readonly selected: string | null;
  /** choose a part (or null) without calling onPick */
  select(id: string | null): void;
  /** the card over the stage (mount's card: true): what the page shows over the chosen part's own, merged with what
   * it gave before; dropped when another part is chosen; null: the part's own only (no card when none is chosen) */
  card(content: CardContent | null): void;
  /** a label's second line, under the part's name (a live value: set it as often as it changes); '' or null: none */
  tagText(id: string, text: string | number | null): void;
  readonly labels: Labels;
  /** the cut's plane now: the scene's, a step's, the page's or where the reader moved it; second: a quarter cut's
   * second plane, or null */
  readonly section: { normal: Vec3; offset: number; second: { normal: Vec3; offset: number } | null };
  readonly style: Look;
  readonly theme: string | null;
  readonly timeScale: number;
  particles(o: {
    path: Vec3[];
    count?: number;
    color?: Color;
    size?: number;
    part?: string;
    closed?: boolean;
  }): Particles;
  /** balls the page places, coloured along a ramp: banded (three stops: at 0.35 and 0.65; else equal bands), or smooth */
  particles(o: { count: number; radius: number; colors?: Ramp; smooth?: boolean }): Balls;
  /** a surface the page shapes (needs the live add-on with dist/lk3d.min.js) */
  surface(o: SurfaceOptions): Surface;
  /** arrows (needs the live add-on with dist/lk3d.min.js) */
  arrows(o?: ArrowsOptions): Arrows;
  /** the ray through a point of the stage (CSS pixels from its top left) */
  ray(x: number, y: number): Ray;
  /** what is under a point of the stage, or under a pointer event: a part, a surface, or the point on a page's plane */
  hit(x: number, y: number, o?: HitOptions): Hit | null;
  hit(event: MouseEvent, o?: HitOptions): Hit | null;
  flow(o: FlowOptions): Flow;
  /** air, gas or liquid as a moving volume along a path: a jet, an intake, a plume (WebGL; streaks in 2D) */
  stream(o: StreamOptions): Stream;
  lines(o?: { count?: number; radius?: number; color?: Color; studioColor?: Color; glow?: Color }): Lines;
  /** a handle's value, read or set by the page (setting it does not call onHandle) */
  handle(id: string): { readonly value: HandleValue; set(v: HandleValue): void } | undefined;
  /** call fn every frame while it returns true; returns a function that removes it */
  tick(fn: (now: number) => boolean): () => void;
  pick(x: number, y: number): string | null;
  redraw(): void;
  /** draw the state as it is now, before returning; false while the shaders are still compiling */
  drawNow(): boolean;
  /** a point of the scene (or of a part, as placed now) on the stage, in CSS pixels; null behind the eye */
  project(p: Vec3, id?: string): [number, number] | null;
  readonly refreshMs: number;
  /** what it costs here (setup, trees, crease shading, the resolution it settled on), and `missing`: the add-ons the scene
   * uses that the page did not load (['detail'] while the detail add-on's fallbacks are drawn) */
  stats(): Record<string, unknown> & { missing: string[] };
  destroy(): void;
}

export interface Defaults {
  locale: string;
  strings: Partial<Strings>;
  buttonClass: string;
}

export function mount(el: HTMLElement, scene: Scene, opts?: MountOptions): Figure;
/** the geometry a scene makes, without a page (for tests and tools); maxTriangles: 10 million by default */
export function build(scene: Scene, quality?: number, maxTriangles?: number): { parts: BuiltPart[] };
export const locales: Record<string, Strings>;
export const themes: Record<string, Theme>;
export const defaults: Defaults;
/** whether the reader asked for less motion (read once, when lk3d loads) */
export const reduce: boolean;
/** the page API's version: it goes up when a page's own code must change */
export const version: number;
/** the version of the scene format this engine reads (a scene says its own in `lk3d`) */
export const format: number;
/** One clock for every figure's animation: slow it, stop it (speed 0), step it or set it, for tests, tools and
 * timelines (stopped, flows, streams and particles along paths are placed for its time) */
export interface Clock {
  speed: number;
  /** its time, in milliseconds */
  now(): number;
  step(ms: number): void;
  /** set its time (backwards too) */
  set(ms: number): void;
}
export const clock: Clock;
/** a part's words as HTML: plain text, keeping only bare b, i, em, strong, sub, sup and br */
export function safeHTML(s: string): string;
/** a state as text for a link (location.hash): compressed where the browser can (CompressionStream) */
export function encodeState(state: Partial<FigureState>): Promise<string>;
/** a state from encodeState's text, or from a Share link the playground made before 0.4.0 */
export function decodeState(text: string): Promise<Partial<FigureState>>;

declare const LK3D: {
  mount: typeof mount;
  build: typeof build;
  locales: typeof locales;
  themes: typeof themes;
  defaults: Defaults;
  reduce: boolean;
  version: number;
  clock: Clock;
  /** the version of the scene format this engine reads */
  format: number;
  safeHTML: typeof safeHTML;
  encodeState: typeof encodeState;
  decodeState: typeof decodeState;
  /** the glTF writer, set by the exporter (lk3d/export, dist/lk3d-export.min.js): what exportGLB() calls */
  toGLB?: (scene: unknown, o?: object) => Uint8Array;
  /** gives the engine its glTF reader: called by dist/lk3d-models.min.js (a page that loads lk3d as a script and shows
   * models), and by the ES module itself; a scene with a model shape is refused until it has been */
  useModels: (reader: ModelReader | null) => void;
  /** the version of what the core lends the live add-on (internal): an add-on made for another refuses to run */
  hostVersion: number;
  /** every name a figure lends its add-ons (internal): what LK3D.use checks an add-on's needs against */
  hostNames: string[];
  /** an add-on joins (internal; each add-on script calls it as it loads): refused, naming the host's names it needs and
   * this core lacks, else set as LK3D[name], and the <lk3d-figure> elements refused for want of it are drawn */
  use: (name: string, api: object, needs?: string[]) => void;
  /** surfaces and arrows, set by the live add-on (dist/lk3d-live.min.js) or the ES module (internal) */
  live?: {
    surface: (host: unknown, o: SurfaceOptions) => Surface;
    arrows: (host: unknown, o?: ArrowsOptions) => Arrows;
  };
  /** bending parts (a scene's bend joints), set by the bend add-on (dist/lk3d-bend.min.js) or the ES module
   * (internal); a scene with a bend joint is refused until it has been */
  bend?: {
    pose: (part: unknown, ...more: unknown[]) => void;
  };
};
/** the glTF reader the models add-on brings (the reader's own types are internal) */
export interface ModelReader {
  load: (...args: unknown[]) => unknown;
  parseGLB: (bytes: Uint8Array) => unknown;
  bytes: (data: string) => Uint8Array;
}
export default LK3D;

/** <lk3d-figure>: a figure as an HTML element (src="scene.json", or a JSON script inside; attributes look, theme,
 * labels, step, locale, controls="false", steps="false", info="false", transparent; state: encodeState's text,
 * applied after step, and again after each remount; lock="handles camera": what the reader may not change), defined
 * when lk3d loads */
export interface Lk3dFigureElement extends HTMLElement {
  /** the figure's API, once mounted (a new one each time the element mounts it again) */
  readonly figure: Figure | null;
  /** resolves with the first figure, once complete */
  readonly ready: Promise<Figure>;
}
/** what the element's events carry (they bubble) */
export interface Lk3dFigureEvents {
  'lk3d-pick': CustomEvent<{ id: string | null }>;
  'lk3d-handle': CustomEvent<{ id: string; value: HandleValue }>;
  'lk3d-step': CustomEvent<{ index: number; step: Step; by: 'reader' | 'page' | 'tour' }>;
  'lk3d-story': CustomEvent<StoryEvent>;
  'lk3d-section': CustomEvent<{ normal: Vec3; offset: number }>;
  'lk3d-error': CustomEvent<{ message: string }>;
  'lk3d-change': CustomEvent<{ state: FigureState; cause: ChangeCause }>;
}
declare global {
  interface HTMLElementTagNameMap {
    'lk3d-figure': Lk3dFigureElement;
  }
}
