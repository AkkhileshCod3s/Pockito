import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { accentTokens, contrast, hexToRgb, rgbToHex, hsvToRgb, rgbToHsv } from '../src/notch/colors.js';
import { tabPoll } from '../src/notch/util.js';
import { BlueFishFace } from '../src/bluefish/BlueFishFace.js';
import { disposeMob } from '../src/mobs/index.js';

test('accent and hover keep readable labels and preserve the selected color', () => {
  for (let i = 0; i < 4096; i++) {
    const hex = '#' + i.toString(16).padStart(3, '0').replace(/./g, '$&$&');
    const tokens = accentTokens(hex);
    const ink = hexToRgb(tokens['--on-accent']);
    assert.equal(tokens['--accent-fill'], hex);
    assert.ok(contrast(ink, hexToRgb(hex)) >= 4.5, hex);
    assert.ok(contrast(ink, hexToRgb(tokens['--accent-hover'])) >= 4.5, hex);
    assert.ok(contrast(hexToRgb(tokens['--accent-ink']), [72, 72, 78]) >= 4.5, hex);
    const { h, s, v } = rgbToHsv(...hexToRgb(hex));
    assert.equal(rgbToHex(...hsvToRgb(h, s, v)), hex);
  }
  assert.equal(accentTokens('12zz00'), null);
  assert.equal(accentTokens('FFFFFF')['--on-accent'], '#000000');
  assert.equal(accentTokens('#000000')['--on-accent'], '#ffffff');
});

test('collapse and resume start only one refresh per transition', (t) => {
  const live = new Set();
  t.mock.method(globalThis, 'setInterval', () => {
    const id = {};
    live.add(id);
    return id;
  });
  t.mock.method(globalThis, 'clearInterval', (id) => live.delete(id));
  let calls = 0;
  const poll = tabPoll(() => calls++, 1000);
  assert.equal(live.size, 1);
  poll.setVisible(false);
  poll.setVisible(false);
  assert.equal(live.size, 0);
  poll.setVisible(true);
  poll.setVisible(true);
  assert.equal(calls, 1);
  assert.equal(live.size, 1);
  poll.destroy();
  assert.equal(live.size, 0);
});

test('fish only invalidates the texture whose drawing changed', (t) => {
  const ctx = new Proxy({}, { get: () => () => {} });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.document; });
  const fish = new BlueFishFace(new Group());
  const input = { current: { eyeOpen: [1], mouthOpen: 0 }, blinkFactor: 1, look: { x: 0, y: 0 } };
  fish.apply(input);
  const eye = fish.tex.version, mouth = fish.mouthTex.version;
  input.current.mouthOpen = 0.1;
  fish.apply(input);
  assert.deepEqual([fish.tex.version, fish.mouthTex.version], [eye, mouth]);
  input.blinkFactor = 0;
  fish.apply(input);
  assert.deepEqual([fish.tex.version, fish.mouthTex.version], [eye + 1, mouth]);
  input.current.mouthOpen = 0.8;
  fish.apply(input);
  assert.deepEqual([fish.tex.version, fish.mouthTex.version], [eye + 1, mouth + 1]);
});

test('switching pets mid-load releases the completed rig', async () => {
  let finish, releases = 0;
  const ready = new Promise(resolve => { finish = resolve; });
  disposeMob({ parts: { ready, loaded: false }, root: { traverse: () => releases++ } });
  assert.equal(releases, 0);
  finish();
  await ready;
  assert.equal(releases, 1);
});
