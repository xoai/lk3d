// @ts-check
// The detail add-on given to the engine: imported by the ES module (index.js), the check (lint.js), place.js, measure.js
// and the CLI, so each builds what a page with the add-on draws (a hull among them); the global script leaves it to
// dist/lk3d-detail.min.js.
import { useDetail } from './geometry.js';
import { make } from './detail.js';

useDetail(make);
