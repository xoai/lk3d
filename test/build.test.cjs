// The build (build.mjs): each file of dist/ is put in place whole, never written over where it is, so a page or a server
// reading dist/ while a build runs (a project's tests run several builds at once) never gets half a file.          npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..'),
  DIST = path.join(ROOT, 'dist'),
  build = () =>
    spawnSync(process.execPath, [path.join(ROOT, 'build.mjs')], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });

test('a build replaces each dist/ file whole: a reader holding the old one keeps reading all of it', () => {
  let r = build(); // (dist/ there to be replaced)
  assert.equal(r.status, 0, r.stderr);
  const files = fs.readdirSync(DIST).filter((f) => /\.m?js$/.test(f));
  assert.ok(files.includes('lk3d.min.js') && files.length >= 8, `dist/: ${files.join(', ')}`);
  // (each file opened before the build, as a server streaming it to a page has it open; a file written over in place
  // would be the same file, emptied and written again under the reader)
  const held = files.map((f) => {
    const file = path.join(DIST, f);
    return { f, file, fd: fs.openSync(file, 'r'), text: fs.readFileSync(file, 'utf8'), ino: fs.statSync(file).ino };
  });
  try {
    r = build();
    assert.equal(r.status, 0, r.stderr);
    for (const { f, file, fd, text, ino } of held) {
      assert.notEqual(fs.statSync(file).ino, ino, `dist/${f} was written over in place, not replaced`);
      assert.equal(fs.readFileSync(fd, 'utf8'), text, `dist/${f}: the reader that held it read it whole`);
      assert.ok(fs.readFileSync(file, 'utf8').startsWith('/*! lk3d '), `dist/${f} after the build`);
    }
  } finally {
    held.forEach(({ fd }) => fs.closeSync(fd));
  }
  assert.deepEqual(
    fs.readdirSync(DIST).filter((f) => !files.includes(f)),
    [],
    'nothing left beside the files (a part written but not put in place)',
  );
});
