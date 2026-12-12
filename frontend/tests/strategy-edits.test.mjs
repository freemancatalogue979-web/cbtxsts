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

test('roadmap points support straight and curved paths and remain compatible with older scenes', () => {
  const old = edit.newEditScene('roadmap');
  delete old.roadNodes;
  const nodes = edit.roadmapNodes(old);
  assert.equal(nodes.length, 4);
  assert.match(edit.roadPath(nodes[0], nodes[1]), / L /);
  nodes[1].curve = 'up';
  assert.match(edit.roadPath(nodes[0], nodes[1]), / Q /);
  old.roadNodes = nodes;
  const copied = edit.copyScene(old);
  copied.roadNodes[0].x = 90;
  assert.notEqual(copied.roadNodes[0].x, old.roadNodes[0].x);
});

test('draft actions and step assignments persist through duplication and storage', () => {
  const scene = edit.newEditScene('draft');
  scene.stepGroup = 'Draft';
  scene.draft.push({ id: 'ban-1', hero: 'Masha', action: 'ban', side: 'enemy' });
  const copied = edit.copyScene(scene);
  assert.equal(edit.editData([copied]).scenes[0].stepGroup, 'Draft');
  assert.equal(copied.draft[0].hero, 'Masha');
  copied.draft[0].hero = 'Layla';
  assert.equal(scene.draft[0].hero, 'Masha');
  assert.match(page, /Add draft action/);
  assert.match(page, /Add next step scene/);
  assert.match(page, /roadPath\(nodes\[i\], n\)/);
  assert.doesNotMatch(page, /slideshowSplash/);
});

test('position keyframes interpolate, seek and remain immutable', () => {
  const initial = { id: 'one', hero: 'Masha', label: 'Masha', team: 'ours', x: 10, y: 20 };
  const animated = edit.setTokenKeyframe(initial, 4, 90, 60);
  assert.equal(initial.keyframes, undefined);
  assert.deepEqual([edit.tokenAt(animated, 0).x, edit.tokenAt(animated, 0).y], [10, 20]);
  assert.deepEqual([edit.tokenAt(animated, 2).x, edit.tokenAt(animated, 2).y], [50, 40]);
  assert.deepEqual([edit.tokenAt(animated, 12).x, edit.tokenAt(animated, 12).y], [90, 60]);
  const changed = edit.setTokenKeyframe(animated, 4, 30, 40);
  assert.equal(changed.keyframes.length, 1);
  assert.equal(animated.keyframes[0].x, 90);
  assert.equal(edit.removeTokenKeyframe(changed, 4).keyframes.length, 0);
  const start = edit.setTokenKeyframe(animated, 0, 15, 25);
  assert.deepEqual([start.x, start.y], [15, 25]);
  assert.equal(start.keyframes.length, 1);
});

test('map arrows support straight and curved paths and persist', () => {
  const a = { id: 'arrow', x1: 10, y1: 30, x2: 80, y2: 50, curve: 'straight' };
  assert.match(edit.arrowPath(a), / L /);
  assert.match(edit.arrowPath({ ...a, curve: 'up' }), / Q /);
  const scene = edit.newEditScene('map');
  scene.arrows = [a];
  const copy = edit.copyScene(scene);
  copy.arrows[0].x1 = 50;
  assert.equal(scene.arrows[0].x1, 10);
  assert.match(page, /Draw arrow/);
  assert.match(page, /onAddArrow/);
});

test('project files round-trip, keep marker identity and reject malformed data', () => {
  const map = edit.newEditScene('map');
  map.tokens = [{ id: 'hero-1', hero: 'Masha', label: 'Masha', team: 'enemy', x: 40, y: 50, keyframes: [{ time: 3, x: 70, y: 80 }] }];
  map.arrows = [{ id: 'arrow-1', x1: 20, y1: 30, x2: 50, y2: 60, curve: 'up' }];
  const project = edit.exportProject('My lesson', [map, edit.copyScene(map)]);
  const loaded = edit.readProject(JSON.parse(JSON.stringify(project)));
  assert.equal(loaded.scenes[1].tokens[0].id, 'hero-1');
  assert.equal(loaded.scenes[0].tokens[0].keyframes[0].time, 3);
  assert.throws(() => edit.readProject({ ...project, version: 999 }));
  assert.throws(() => edit.readProject({ ...project, scenes: [{ ...map, type: 'unknown' }] }));
  assert.throws(() => edit.readProject({ ...project, scenes: [{ ...map, tokens: [{ ...map.tokens[0], x: 999 }] }] }));
  assert.throws(() => edit.readProject({ ...project, scenes: [map, map] }));
});

test('studio exposes undo and redo for scene changes with bounded history', () => {
  assert.match(page, /historyStep\("undo"\)/);
  assert.match(page, /historyStep\("redo"\)/);
  assert.match(page, /h\.past\.length > 40/);
  assert.match(page, /sceneRef\.current = state\.scenes/);
  assert.match(page, /h\.future = \[\]/);
});

test('recording uses bounded time samples and autosave waits for playback', () => {
  assert.match(page, /Record movement/);
  assert.match(page, /Math\.round\(editTime \* 2\) \/ 2/);
  assert.match(page, /lastRecorded\.current\.time === t/);
  assert.match(page, /saveError \|\| previewPlay/);
});

test('camera keyframes interpolate, clamp, seek and survive project backup', () => {
  const scene = edit.newEditScene('map');
  scene.cameraFrames = edit.setCameraKeyframe(scene, 4, { x: -30, y: 20, zoom: 2 });
  assert.deepEqual(edit.cameraAt(scene, 0), { time: 0, x: 0, y: 0, zoom: 1 });
  assert.deepEqual(edit.cameraAt(scene, 2), { time: 2, x: -15, y: 10, zoom: 1.5 });
  assert.equal(edit.cameraAt(scene, 7).zoom, 2);
  scene.cameraFrames = edit.setCameraKeyframe(scene, 4, { x: -100, y: 100, zoom: 10 });
  assert.deepEqual(scene.cameraFrames[0], { time: 4, x: -50, y: 50, zoom: 3 });
  const saved = edit.readProject(JSON.parse(JSON.stringify(edit.exportProject('Camera', [scene]))));
  assert.equal(saved.scenes[0].cameraFrames[0].zoom, 3);
  const bad = structuredClone(scene); bad.cameraFrames[0].zoom = 4;
  assert.throws(() => edit.readProject(edit.exportProject('Camera', [bad])));
});

test('timed captions switch deterministically and survive project backups', () => {
  const scene = edit.newEditScene('map');
  scene.narration = 'Always shown without captions';
  assert.equal(edit.captionsAt(scene, 1), scene.narration);
  scene.captions = [{ id: 'c1', start: 1, end: 3, text: 'Watch the river' }, { id: 'c2', start: 2, end: 4, text: 'Masha rotates' }];
  assert.equal(edit.captionsAt(scene, .5), '');
  assert.equal(edit.captionsAt(scene, 1.5), 'Watch the river');
  assert.equal(edit.captionsAt(scene, 2.5), 'Watch the river\nMasha rotates');
  assert.equal(edit.captionsAt(scene, 3), 'Masha rotates');
  assert.equal(edit.readProject(edit.exportProject('Captioned lesson', [scene])).scenes[0].captions[0].text, 'Watch the river');
  const bad = structuredClone(scene); bad.captions[0].end = 0;
  assert.throws(() => edit.readProject(edit.exportProject('Bad', [bad])));
  assert.equal(edit.draftRevealTime(0, 4, 8), .3);
  assert.ok(edit.draftRevealTime(2, 4, 8) > edit.draftRevealTime(1, 4, 8));
});

test('tactical zones are portable, bounded and safely independent in copied scenes', () => {
  const scene = edit.newEditScene('map');
  scene.zones = [{ id: 'zone1', kind: 'vision', x: 40, y: 45, radius: 10, label: 'River vision' }];
  const restored = edit.readProject(edit.exportProject('Zone lesson', [scene]));
  assert.equal(restored.scenes[0].zones[0].kind, 'vision');
  const duplicate = edit.copyScene(scene); duplicate.zones[0].x = 60;
  assert.equal(scene.zones[0].x, 40);
  const bad = structuredClone(scene); bad.zones[0].radius = 500;
  assert.throws(() => edit.readProject(edit.exportProject('Bad', [bad])));
  assert.match(page, /Tactical zones/);
  assert.match(page, /onMoveZone/);
});

test('new edits default to private and publication is an explicit confirmed update', () => {
  assert.match(page, /useState\("private"\)/);
  assert.match(page, /confirm\(message\)/);
  assert.match(page, /visibility: publish \? "team" : "private"/);
  assert.match(page, /Only its creator will be able to see it/);
});

test('hero appearance frames animate independently and round-trip', () => {
  const scene = edit.newEditScene('map');
  const base = { id: 'h1', hero: 'Masha', label: 'Masha', team: 'enemy', x: 30, y: 40 };
  const styled = edit.setTokenStyleKeyframe(base, 4, { scale: 2, rotation: 90, opacity: 0 });
  assert.equal(base.styleFrames, undefined);
  assert.deepEqual(edit.tokenStyleAt(styled, 2), { time: 2, scale: 1.5, rotation: 45, opacity: .5 });
  assert.equal(edit.tokenAt(styled, 2).x, 30);
  scene.tokens = [styled];
  assert.equal(edit.readProject(edit.exportProject('Look', [scene])).scenes[0].tokens[0].styleFrames[0].scale, 2);
  const bad = structuredClone(scene); bad.tokens[0].styleFrames[0].opacity = 2;
  assert.throws(() => edit.readProject(edit.exportProject('Bad look', [bad])));
});

test('appearance presets produce editable frames and preserve positions and outside frames', () => {
  const original = { id: 'masha', hero: 'Masha', label: 'Masha', team: 'enemy', x: 30, y: 40, keyframes: [{ time: 2, x: 50, y: 60 }], styleFrames: [{ time: .5, scale: 1, rotation: 0, opacity: 1 }, { time: 2, scale: 2, rotation: 0, opacity: 1 }, { time: 6, scale: 1, rotation: 0, opacity: 1 }] };
  const result = edit.appearancePreset(original, 'pulse', 1, 8);
  assert.deepEqual(result.keyframes, original.keyframes);
  assert.deepEqual(result.styleFrames.map((f) => f.time), [.5, 1, 1.8, 2.6, 6]);
  assert.ok(result.styleFrames[2].scale > result.styleFrames[1].scale);
  assert.equal(original.styleFrames.length, 3);
  assert.equal(edit.appearancePreset(original, 'fade-in', 7.9, 8), original);
  assert.equal(edit.appearancePreset(original, 'fade-in', 7.8, 8).styleFrames.at(-1).time, 8);
  assert.match(page, /Replace appearance keyframes/);
});

test('text scenes and templates stay editable and survive portable backups', () => {
  const scene = edit.newEditScene('text');
  scene.body = 'Position first'; scene.textEffect = 'typewriter';
  assert.equal(edit.revealedText('abcd', 1, 2), 'ab');
  assert.equal(edit.revealedText('👋a', 1, 2), '👋');
  assert.equal(edit.readProject(edit.exportProject('Lesson', [scene])).scenes[0].body, 'Position first');
  const bad = structuredClone(scene); bad.textEffect = 'unknown';
  assert.throws(() => edit.readProject(edit.exportProject('Bad', [bad])));
  for (const kind of ['roadmap', 'rotation', 'draft']) {
    const scenes = edit.templateScenes(kind);
    assert.ok(scenes.length > 0);
    assert.equal(edit.readProject(edit.exportProject('Example', scenes)).scenes.length, scenes.length);
    assert.equal(new Set(scenes.map((s) => s.id)).size, scenes.length);
  }
  const rotation = edit.templateScenes('rotation');
  assert.ok(rotation.some((s) => s.type === 'map' && s.tokens.some((t) => t.keyframes?.length)));
});

test('device voice controls expose a selection and pause or resume rather than silently restarting', () => {
  assert.match(page, /voiceschanged/);
  assert.match(page, /utterance\.voice = selected/);
  assert.match(page, /utterance\.rate = voiceRate/);
  assert.match(page, /synth\.pause\(\)/);
  assert.match(page, /synth\.resume\(\)/);
  assert.match(page, /synth\.cancel\(\)/);
});

test('discussion scenes keep their question and answer in private project backups', () => {
  const q = edit.newEditScene('question');
  q.body = 'Where should we rotate?'; q.answer = 'Cover the river first.';
  const restored = edit.readProject(edit.exportProject('Discussion', [q]));
  assert.equal(restored.scenes[0].answer, 'Cover the river first.');
  const bad = structuredClone(q); bad.answer = 'x'.repeat(2001);
  assert.throws(() => edit.readProject(edit.exportProject('Bad', [bad])));
  assert.match(page, /if \(scene\?\.type === "question"\) setRunning\(false\)/);
  assert.match(page, /Reveal answer/);
});
