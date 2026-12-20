import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DOCK_PS_SCRIPT } from './dock-ps-script.js';

// Owns one persistent PowerShell child process for the dock, speaking JSON-lines
// request/reply with ids plus arbitrary push events. Kept separate from the
// notch bridge so dock-only events (shell notifications, live window lists) are
// routed to the dock without touching anything under electron/notch/.
const DEFAULT_TIMEOUT_MS = 15000;
const READY_TIMEOUT_MS = 30000;

export class DockBridge {
  constructor() {
    this.child = null;
    this.scriptPath = null;
    this.pending = new Map();
    this.queue = [];
    this.inFlight = null;
    this.nextId = 1;
    this.ready = null;
    this.readyPromise = null;
    this.resolveReady = null;
    this.onEvent = null;
    this.onReady = null;
    this.onDown = null;
    this.buffer = '';
    this.stopped = false;
    this.loggedError = false;
  }

  cleanupScript() {
    if (!this.scriptPath) return;
    try { fs.unlinkSync(this.scriptPath); } catch {}
    this.scriptPath = null;
  }

  start(script = DOCK_PS_SCRIPT) {
    if (process.platform !== 'win32') {
      throw new Error('Dock bridge requires Windows');
    }
    this.stopped = false;
    this.ready = null;
    this.buffer = '';
    this.readyPromise = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    this.scriptPath = path.join(os.tmpdir(), `pockito-dock-${process.pid}-${randomUUID()}.ps1`);
    fs.writeFileSync(this.scriptPath, `﻿${script}`, 'utf8');
    this.child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.scriptPath],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    this.child.stdin.on('error', (err) => this.down('Dock bridge input failed: ' + err.message));
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => this.feed(chunk));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (chunk) => {
      if (!this.loggedError && chunk.trim()) {
        this.loggedError = true;
        console.warn('[Dock] bridge stderr (logged once):', chunk.trim().slice(0, 400));
      }
    });
    this.child.on('error', (err) => this.down(`PowerShell could not start: ${err.message}`));
    this.child.on('exit', () => {
      this.cleanupScript();
      if (!this.stopped) this.down('Dock bridge process exited');
    });
  }

  waitReady(timeoutMs = READY_TIMEOUT_MS) {
    if (this.ready) return Promise.resolve(true);
    if (this.stopped || !this.child || !this.readyPromise) return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(false);
      }, timeoutMs);
      this.readyPromise.then((ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(!!ok);
      });
    });
  }

  feed(chunk) {
    this.buffer += chunk;
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (!msg || typeof msg !== 'object' || this.stopped) continue;
      if (msg.event === 'ready') {
        this.ready = msg;
        this.resolveReady?.(true);
        this.resolveReady = null;
        this.onReady?.(msg);
        this.pump();
      } else if (msg.event) {
        this.onEvent?.(msg.event, msg.data);
      } else if (msg.id != null && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        clearTimeout(entry.timer);
        this.pending.delete(msg.id);
        if (this.inFlight === entry.id) this.inFlight = null;
        entry.resolve(msg.ok ? { ok: true, data: msg.data } : { ok: false, error: msg.error || 'Failed' });
        this.pump();
      }
    }
  }

  pump() {
    if (this.stopped || !this.child || !this.ready || this.inFlight != null) return;
    const item = this.queue.shift();
    if (!item) return;

    const id = this.nextId++;
    this.inFlight = id;
    const timer = setTimeout(() => {
      if (!this.pending.has(id)) return;
      this.pending.delete(id);
      if (this.inFlight === id) this.inFlight = null;
      item.resolve({ ok: false, error: 'Dock bridge timed out', timedOut: true });
      this.pump();
    }, item.timeoutMs);

    const entry = { id, resolve: item.resolve, timer };
    this.pending.set(id, entry);
    try {
      this.child.stdin.write(JSON.stringify({ ...item.extra, id, cmd: item.cmd }) + '\n');
    } catch (err) {
      clearTimeout(timer);
      this.pending.delete(id);
      if (this.inFlight === id) this.inFlight = null;
      item.resolve({ ok: false, error: err.message });
      this.pump();
    }
  }

  enqueue(cmd, extra = {}, timeoutMs = DEFAULT_TIMEOUT_MS, priority = false) {
    if (!this.child || this.stopped) {
      return Promise.resolve({ ok: false, error: 'Dock bridge unavailable' });
    }
    return new Promise((resolve) => {
      const item = { cmd, extra, timeoutMs, resolve };
      if (priority) this.queue.unshift(item);
      else this.queue.push(item);
      this.pump();
    });
  }

  down(reason) {
    if (this.stopped) return;
    this.stopped = true;
    this.inFlight = null;
    this.resolveReady?.(false);
    this.resolveReady = null;
    for (const { resolve, timer } of this.pending.values()) {
      clearTimeout(timer);
      resolve({ ok: false, error: reason });
    }
    this.pending.clear();
    for (const item of this.queue) {
      item.resolve({ ok: false, error: reason });
    }
    this.queue = [];
    try { this.child?.kill(); } catch {}
    this.child = null;
    this.cleanupScript();
    this.onDown?.(reason);
  }

  async request(cmd, extra = {}, timeoutMs = DEFAULT_TIMEOUT_MS, retries = 1, priority = false) {
    if (!this.child || this.stopped) {
      return { ok: false, error: 'Dock bridge unavailable' };
    }
    const ready = await this.waitReady();
    if (!ready || !this.child || this.stopped) {
      return { ok: false, error: this.stopped ? 'Dock bridge unavailable' : 'Dock bridge timed out while starting' };
    }

    let res = await this.enqueue(cmd, extra, timeoutMs, priority);
    if (!res.ok && res.timedOut && retries > 0 && this.child && !this.stopped) {
      await new Promise((r) => setTimeout(r, 300));
      if (!this.child || this.stopped) {
        return { ok: false, error: 'Dock bridge unavailable' };
      }
      res = await this.enqueue(cmd, extra, timeoutMs, priority);
    }
    return res.timedOut ? { ok: false, error: res.error } : res;
  }

  stop() {
    this.stopped = true;
    this.inFlight = null;
    this.resolveReady?.(false);
    this.resolveReady = null;
    for (const { resolve, timer } of this.pending.values()) {
      clearTimeout(timer);
      resolve({ ok: false, error: 'Dock bridge stopped' });
    }
    this.pending.clear();
    for (const item of this.queue) {
      item.resolve({ ok: false, error: 'Dock bridge stopped' });
    }
    this.queue = [];
    try { this.child?.kill(); } catch {}
    this.child = null;
    this.cleanupScript();
  }
}
