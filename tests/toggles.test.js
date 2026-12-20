import test from 'node:test';
import assert from 'node:assert/strict';
import { createToggles } from '../electron/notch/toggles.js';

test('a slow scan does not block radio writes, and duplicate clicks cannot repeat a write', async () => {
  const bridge = { child: {}, request: () => assert.fail('Radio queued behind scanner') };
  let release;
  const worker = {
    ready: true,
    start() {},
    stop() { this.stopped = true; },
    request(cmd, { kind }, timeout, retries) {
      assert.equal(cmd, 'toggle:set');
      assert.equal(retries, 0);
      if (kind === 'wifi') return new Promise(resolve => { release = resolve; });
      return { ok: false, error: 'Denied' };
    },
  };
  const toggles = createToggles(bridge, () => worker);
  toggles.setVisible(true);
  const first = toggles.set('wifi', true);
  assert.equal((await toggles.set('wifi', true)).ok, false);
  assert.equal((await toggles.set('bluetooth', true)).error, 'Denied');
  release({ ok: true, data: { on: true } });
  assert.ok((await first).ok);
  toggles.stop();
  assert.ok(worker.stopped);
});

test('fallback rejects unconfirmed changes and permits retry', async () => {
  let attempts = 0;
  const bridge = { child: {}, request: async () => ({ ok: true, data: { on: ++attempts > 1 } }) };
  const toggles = createToggles(bridge, () => { throw Error('worker unavailable'); });
  toggles.setVisible(true);
  assert.equal((await toggles.set('wifi', true)).ok, false);
  assert.equal((await toggles.set('wifi', true)).ok, true);
  assert.equal((await toggles.set('unknown', true)).ok, false);
  assert.equal(attempts, 2);
  toggles.stop();
});
