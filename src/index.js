// @ts-check
// lk3d as an ES module (import … from 'lk3d'): the engine (core.js) with its glTF reader (models.js). The global script,
// dist/lk3d.min.js, is built from script.js and leaves the reader to dist/lk3d-models.min.js, which only a page that
// shows a model loads.
import './models.js';
import './detailed.js'; // (the detail add-on built in, as models are)
import LK3D from './core.js';
import { surface, arrows } from './live.js';
import { card } from './card.js';
import { story, NEEDS, WORDS } from './story.js';
import { posePart } from './bend.js';

LK3D.live = { surface, arrows, card }; // (surfaces, arrows and the card built in, as the live add-on gives a page that loads scripts)
for (const locale of Object.keys(WORDS)) Object.assign(LK3D.locales[locale], WORDS[locale]);
LK3D.use('story', Object.assign(story, { core: LK3D }), NEEDS); // (sequences and the tour built in, as the story add-on gives such a page)
LK3D.use('bend', { pose: posePart }, ['refill']); // (bending parts built in, as the bend add-on gives such a page)

export * from './core.js';
export { default } from './core.js';
