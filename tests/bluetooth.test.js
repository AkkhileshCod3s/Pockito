import test from 'node:test';
import assert from 'node:assert/strict';
import { createBluetooth } from '../electron/notch/bluetooth.js';
import { BT_SCRIPT } from '../electron/notch/bt-script.js';
import { PS_SCRIPT } from '../electron/notch/ps-script.js';

const fakeWorker = (handler) => ({
  stopped: false, child: {}, started: null,
  start(script) { this.started = script; },
  stop() { this.stopped = true; this.child = null; },
  request: (cmd, extra, timeout, retries) => handler(cmd, extra, timeout, retries),
});

test('bluetooth runs in its own worker and never retries', async () => {
  let seen;
  const w = fakeWorker((cmd, extra, timeout, retries) => { seen = { cmd, retries }; return { ok: true, data: { devices: [] } }; });
  const bt = createBluetooth({ child: {}, stopped: false }, () => w);
  assert.equal((await bt.list(false)).ok, true);
  assert.equal(w.started, BT_SCRIPT);
  assert.deepEqual(seen, { cmd: 'bt:list', retries: 0 });
  bt.stop();
});

test('a timed-out bluetooth call drops the worker and the next call starts a fresh one', async () => {
  let made = 0;
  const bt = createBluetooth({ child: {}, stopped: false }, () => {
    made++;
    return fakeWorker(() => (made === 1 ? { ok: false, error: 'System bridge timed out' } : { ok: true, data: {} }));
  });
  const first = await bt.list(true);
  assert.equal(first.ok, false);
  assert.match(first.error, /too long/);
  assert.equal((await bt.list(false)).ok, true);
  assert.equal(made, 2);
  bt.stop();
});

test('main bridge no longer carries bluetooth discovery', () => {
  assert.doesNotMatch(PS_SCRIPT, /bt:list|AssociationEndpoint/);
  assert.match(BT_SCRIPT, /bt:list/);
  // Discovery must use time-boxed watchers, never an unbounded FindAllAsync over AssociationEndpoint.
  assert.match(BT_SCRIPT, /CreateWatcher/);
  assert.doesNotMatch(BT_SCRIPT, /FindAllAsync\([^)]*aep/i);
});
