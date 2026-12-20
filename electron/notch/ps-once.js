import { spawn } from 'node:child_process';

// One-shot PowerShell for slow jobs (app index, file search, conversions) so
// they never block the resident bridge's media/volume loop.
export function runPs(script, timeoutMs = 20000) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, error: 'Requires Windows' });
      return;
    }
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    let child;
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    } catch (err) {
      resolve({ ok: false, error: err.message });
      return;
    }
    let out = '';
    let err = '';
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { child.kill(); } catch {}
      resolve(res);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'Timed out' }), timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => finish({ ok: false, error: e.message }));
    child.on('close', () => {
      const text = out.trim();
      if (!text) {
        finish({ ok: false, error: (err || 'No output').trim().slice(0, 300) });
        return;
      }
      try {
        finish({ ok: true, data: JSON.parse(text) });
      } catch {
        finish({ ok: false, error: text.slice(0, 300) });
      }
    });
  });
}