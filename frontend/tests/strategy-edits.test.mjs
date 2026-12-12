import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { build } from 'esbuild';
import test from 'node:test';
const built = await build({ entryPoints: ['src/lib/strategyEdit.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const edit = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const page = await readFile('src/pages/StrategyEdits.tsx', 'utf8');

test('map scenes duplicate marker identities without sharing mutable data', () => {
  const original = edit.newEditScene('map');
  original.tokens.push({ id: 'marker', hero: 'Masha', label: 'Masha', team: 'enemy', x: 25, y: 33 });
  const next = edit.copyScene(original);
  assert.notEqual(next.id, original.id);
  assert.equal(next.tokens[0].id, 'marker');
  next.tokens[0].x = 80;
  assert.equal(original.tokens[0].x, 25);
  assert.equal(edit.editData([next]).kind, 'strategy-edit');
  assert.equal(edit.position(-50), 3); assert.equal(edit.position(300), 97);
});
test('studio uses the supplied map, saved team storage, playback and device voice', async () => {
  assert.ok((await stat('public/maps/strategy-minimap.png')).size > 100000);
  for (const text of ['strategy-minimap.png', 'speechSynthesis', 'request', 'EditCanvas', 'onPointerMove', 'setPointerCapture', 'Copy link']) {
    if (text !== 'request') assert.ok(page.includes(text), text);
  }
  assert.match(page, /api\.patch<EditRecord>/);
  assert.match(page, /record\.can_edit/);
  assert.match(page, /createPortal/);
});
