import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import test from 'node:test';
const built = await build({ entryPoints: ['src/lib/slideImport.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const imp = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

test('template imports all chapters, slides and settings without phantom starter slides', () => {
  const r = imp.parseSlideImport(imp.SLIDE_IMPORT_TEMPLATE);
  assert.deepEqual(r.errors, []);
  assert.equal(r.chapters.length, 2);
  assert.deepEqual(r.chapters.map(c => c.slides.length), [2, 2]);
  assert.equal(r.chapters[0].slides[1].body, 'Learn the basics\nPractise together\nReview the result');
  assert.equal(r.chapters[1].slides[1].hero, 'Layla');
  assert.equal(r.chapters[1].slides[1].duration, 12);
  assert.equal(r.settings.letterbox, 'auto');
});

test('settings, images, skin and multiline notes survive parsing', () => {
  const r = imp.parseSlideImport('\uFEFF[settings]\r\nloop: yes\r\n[chapter: Lesson]\r\ncard: no\r\n[slide: hero]\r\nhero: Layla\r\nskin: Blue Spectre.png\r\nimage: https://example.org/pic.png\r\nnotes: First\r\n| Second\r\nseconds: 30\r\nfit: contain\r\nside: right');
  assert.deepEqual(r.errors, []); assert.equal(r.settings.loop, true);
  assert.equal(r.chapters[0].card, false);
  const s = r.chapters[0].slides[0];
  assert.equal(s.heroSkin, 'Blue Spectre.png'); assert.equal(s.notes, 'First\nSecond');
  assert.equal(s.image, 'https://example.org/pic.png'); assert.equal(s.fit, 'contain'); assert.equal(s.side, 'right');
});

test('mistakes and unsafe links are reported rather than imported silently', () => {
  for (const text of [
    '[slide: title]\ntitle: No chapter',
    '[chapter: A]\n[slide: madeup]',
    '[chapter: A]\n[slide: title]\nimage: javascript:alert(1)',
    '[chapter: A]\n[slide: title]\nseconds: 500',
    '[chapter: A]\n[slide: title]\n| stray',
    '[chapter: A]\n[slide: title]\ntitle: ' + 'x'.repeat(201),
    '[chapter: A]\n[slide: bullets]\nbody:\n| ' + 'x'.repeat(3001),
  ]) assert.ok(imp.parseSlideImport(text).errors.length, text.slice(0, 60));
});

test('limits are checked before import', async () => {
  const many = Array.from({ length: 41 }, (_, i) => `[chapter: ${i}]\n[slide: title]`).join('\n');
  assert.ok(imp.parseSlideImport(many).errors.some(e => e.includes('40 chapters')));
  const page = await readFile('src/pages/Slideshows.tsx', 'utf8');
  assert.match(page, /existingChapters \+ chapters.length > 40/);
  assert.match(page, /existingSlides \+ count > 400/);
  assert.match(page, /mode === "replace"/);
  assert.match(page, /parsed.errors.length > 0/);
});
