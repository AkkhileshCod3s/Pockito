import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { PS_SCRIPT } from './ps-script.js';

// Owns one persistent PowerShell child process. JSON-lines request/reply with
// ids, plus push events ('ready', 'media'). Killed entirely when the notch is
// disabled, so nothing keeps running in the background.
export class PsBridge {
  constructor() {
    this.child = null;
    this.scriptPath = null;
    this.pending = new Map();
    this.nextId = 1;
    this.ready = null;
    this.onMedia = null;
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

  start() {
    if (process.platform !== 'win32') {
      throw new Error('System bridge requires Windows');
    }
    this.scriptPath = path.join(os.tmpdir(), `pockito-bridge-${process.pid}-${Date.now()}.ps1`);
    fs.writeFileSync(this.scriptPath, `\uFEFF${PS_SCRIPT}`, 'utf8');
    this.child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.scriptPath],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => this.feed(chunk));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (chunk) => {
      if (!this.loggedError && chunk.trim()) {
        this.loggedError = true;
        console.warn('[Notch] system bridge stderr (logged once):', chunk.trim().slice(0, 400));
      }
    });
    this.child.on('error', (err) => this.down(`PowerShell could not start: ${err.message}`));
    this.child.on('exit', () => {
      this.cleanupScript();
      if (!this.stopped) this.down('System bridge process exited');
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
      if (msg.event === 'ready') {
        this.ready = msg;
        this.onReady?.(msg);
      } else if (msg.event === 'media') {
        this.onMedia?.(msg.data);
      } else if (msg.id != null && this.pending.has(msg.id)) {
        const { resolve, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        resolve(msg.ok ? { ok: true, data: msg.data } : { ok: false, error: msg.error || 'Failed' });
      }
    }
  }

  down(reason) {
    if (this.stopped) return;
    this.stopped = true;
    for (const { resolve, timer } of this.pending.values()) {
      clearTimeout(timer);
      resolve({ ok: false, error: reason });
    }
    this.pending.clear();
    try { this.child?.kill(); } catch {}
    this.child = null;
    this.cleanupScript();
    this.onDown?.(reason);
  }

  request(cmd, extra = {}, timeoutMs = 8000) {
    if (!this.child || this.stopped) {
      return Promise.resolve({ ok: false, error: 'System bridge unavailable' });
    }
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'System bridge timed out' });
      }, timeoutMs);
      this.pending.set(id, { resolve, timer });
      try {
        this.child.stdin.write(JSON.stringify({ id, cmd, ...extra }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({ ok: false, error: err.message });
      }
    });
  }

  stop() {
    this.stopped = true;
    for (const { timer } of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    try { this.child?.kill(); } catch {}
    this.child = null;
    this.cleanupScript();
  }
}