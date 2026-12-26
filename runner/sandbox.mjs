import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { LANGUAGES } from './languages.mjs';

const WORK_ROOT = process.env.WORK_ROOT || '/tmp/portal-runs';
const FIRST_UID = 20000;
const UID_COUNT = 256;
export const isolated = process.getuid?.() === 0;

fs.mkdirSync(WORK_ROOT, { recursive: true });
fs.chmodSync(WORK_ROOT, 0o711);
if (!isolated) console.warn('[runner] Not running as root: student programs are NOT isolated from this server.');

const freeUids = Array.from({ length: UID_COUNT }, (_, i) => FIRST_UID + i);

// Student programs never see the server's environment variables.
const cleanEnv = (dir) => ({
  PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
  LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', HOME: dir, TMPDIR: dir,
});

/** A private folder and a private Linux user for one student's program. */
export class Workspace {
  constructor(language, code) {
    this.lang = LANGUAGES[language];
    this.uid = isolated ? freeUids.shift() : undefined;
    if (isolated && this.uid === undefined) throw new Error('The server is full. Please try again in a moment.');
    this.dir = path.join(WORK_ROOT, crypto.randomUUID());
    fs.mkdirSync(this.dir, { mode: 0o700 });
    fs.writeFileSync(path.join(this.dir, this.lang.source), code);
    if (isolated) {
      fs.chownSync(path.join(this.dir, this.lang.source), this.uid, this.uid);
      fs.chownSync(this.dir, this.uid, this.uid);
    }
  }

  spawn(step) {
    const limits = [`--cpu=${step.cpu}`, '--fsize=5242880', '--core=0', '--nofile=256'];
    if (isolated) limits.push(`--nproc=${step.nproc}`);
    if (step.addressSpace) limits.push(`--as=${step.addressSpace * 1024 * 1024}`);
    const child = spawn('nice', ['-n', '5', 'prlimit', ...limits, ...step.cmd], {
      cwd: this.dir, env: cleanEnv(this.dir), detached: true,
      ...(isolated ? { uid: this.uid, gid: this.uid } : {}),
    });
    child.stdin.on('error', () => {}); // program ended before reading its input
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    return child;
  }

  kill(child) {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
    this.sweep();
  }

  // Ends everything this student's user is running, including processes that
  // detached themselves from the program. They would otherwise keep it open.
  sweep() {
    if (isolated && !this.destroyed) spawnSync('/bin/sh', ['-c', 'kill -9 -1'], { uid: this.uid, gid: this.uid, timeout: 3000 });
  }

  // Hide server paths in error messages.
  clean(text) {
    return text.replaceAll(this.dir + '/', '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }

  destroy() {
    if (this.destroyed) return;
    this.sweep();
    this.destroyed = true;
    fs.rmSync(this.dir, { recursive: true, force: true });
    if (isolated) freeUids.push(this.uid);
  }
}

/** Runs one step to the end with fixed input. Used for compiling and grading. */
export function runToEnd(ws, step, { input = '', wallMs, maxOutput = 65536, signal } = {}) {
  return new Promise((resolve) => {
    const child = ws.spawn(step);
    let stdout = '', stderr = '', reason = null;
    const stop = (why) => { reason ??= why; ws.kill(child); };
    const timer = setTimeout(() => stop('time'), wallMs);
    const onAbort = () => stop('stopped');
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    child.stdout.on('data', (d) => { if (stdout.length < maxOutput) stdout += d; else stop('output'); });
    child.stderr.on('data', (d) => { if (stderr.length < maxOutput) stderr += d; else stop('output'); });
    child.on('error', (e) => { stderr += `Could not start: ${e.message}`; });
    child.on('exit', () => ws.sweep());
    child.on('close', (code, sig) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve({ stdout: ws.clean(stdout), stderr: ws.clean(stderr), ...describeExit(code, sig, reason) });
    });
    child.stdin.end(input);
  });
}

const SIGNAL_CODES = { SIGFPE: 136, SIGSEGV: 139, SIGABRT: 134, SIGKILL: 137, SIGXCPU: 152, SIGXFSZ: 153, SIGBUS: 135, SIGILL: 132, SIGTRAP: 133 };

/** Turns an exit status into a code and a message that a student can act on. */
export function describeExit(code, sig, reason) {
  const out = (message) => ({ code: code ?? SIGNAL_CODES[sig] ?? 1, message });
  if (reason === 'stopped') return out('Program stopped.');
  if (reason === 'output') return out('Output limit exceeded! The program printed too much and was stopped (check for infinite loops).');
  if (reason === 'idle') return out('Program stopped: it waited too long for input.');
  if (reason === 'time' || sig === 'SIGXCPU' || sig === 'SIGKILL') return out('Time limit exceeded! The program ran too long and was stopped (check for infinite loops).');
  if (sig === 'SIGSEGV' || sig === 'SIGBUS') return out(
    'Segmentation Fault (SIGSEGV): Memory access violation!\nYour program read or wrote memory outside its allocated boundary.\n\nCommon causes:\n' +
    '• Array index out of bounds\n• Missing & in scanf\n• Uninitialized or NULL pointers\n• A loop that counts in the wrong direction\n• Recursion that never stops');
  if (sig === 'SIGFPE' || sig === 'SIGILL' || sig === 'SIGTRAP') return out('Floating Point Exception (SIGFPE): Division by zero occurred in your program.');
  if (sig === 'SIGABRT') return out('Aborted (SIGABRT): Failed assert() or corrupted heap memory.');
  if (sig) return out(`Program ended by signal ${sig}.`);
  return { code, message: '' };
}
