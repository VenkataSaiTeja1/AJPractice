// Code runner for the Practice Portal: C, Java and Python.
//   WS   /ws/run            live terminal (browser connects here directly)
//   POST /grade             compile once, run every test case (called by Vercel)
//   POST /api/run-{lang}    old single-run format, kept for compatibility
//   GET  /api/health, /api/queue-status
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { LANGUAGES } from './languages.mjs';
import { Pool } from './scheduler.mjs';
import { Workspace, runToEnd, describeExit, isolated } from './sandbox.mjs';

const number = (name, fallback) => Number(process.env[name]) || fallback;
const PORT = number('PORT', 4000);
const SECRET = process.env.RUNNER_SECRET || '';
// Defaults fit Render Free (512 MB RAM, 0.1 CPU). Raise both on a bigger server.
const MEMORY_MB = number('RUN_MEMORY_MB', 370);
const CPU_SLOTS = number('CPU_SLOTS', 2);
const MAX_CODE = 100_000;
const MAX_LIVE_OUTPUT = 100_000;
const LIVE_IDLE_MS = number('LIVE_IDLE_SECONDS', 90) * 1000;
const LIVE_MAX_MS = number('LIVE_MAX_SECONDS', 300) * 1000;
const COMPILE_WALL_MS = 60_000;
const TEST_WALL_MS = 30_000;

// Compiling and grading take turns on the CPU. Live programs mostly wait for
// typing, so they are limited only by memory. The two memory shares are separate
// so that students at a prompt can never block grading.
const BATCH_MB = Math.max(110, Math.floor(MEMORY_MB * 0.3));
const cpu = new Pool(CPU_SLOTS);
const batchMemory = new Pool(BATCH_MB);
const liveMemory = new Pool(Math.max(60, MEMORY_MB - BATCH_MB));

async function withBatchSlot(memory, options, work) {
  const freeCpu = await cpu.acquire(1, options);
  try {
    const freeMemory = await batchMemory.acquire(memory, { signal: options.signal });
    try { return await work(); } finally { freeMemory(); }
  } finally { freeCpu(); }
}

const compileStep = (ws, signal) => runToEnd(ws, ws.lang.compile, { wallMs: COMPILE_WALL_MS, signal });
const compileFailed = (r) => r.code !== 0;
const compileText = (r) => r.stderr || r.stdout || r.message || 'Compilation failed.';

async function grade(language, code, inputs, signal) {
  const lang = LANGUAGES[language];
  const memory = Math.max(lang.compile?.memory ?? 0, lang.run.memory);
  return withBatchSlot(memory, { signal }, async () => {
    const ws = new Workspace(language, code);
    try {
      if (lang.compile) {
        const c = await compileStep(ws, signal);
        if (compileFailed(c)) return { compileError: compileText(c), compileCode: c.code, results: [] };
      }
      const results = [];
      for (const input of inputs) {
        const r = await runToEnd(ws, lang.run, { input, wallMs: TEST_WALL_MS, signal });
        results.push({ stdout: r.stdout, stderr: [r.stderr, r.message].filter(Boolean).join('\n'), code: r.code });
        if (r.code !== 0 || signal.aborted) break; // later tests cannot change a failed result
      }
      return { compileError: null, results };
    } finally { ws.destroy(); }
  });
}

// ── HTTP ─────────────────────────────────────────────────────────────────────
const sameText = (a, b) => {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (d) => {
      size += d.length;
      if (size > 2_000_000) { reject(new Error('Request too large')); req.destroy(); } else chunks.push(d);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

function checkCode(language, code) {
  if (!Object.hasOwn(LANGUAGES, language)) return 'Unsupported language';
  if (typeof code !== 'string' || !code.trim()) return 'Code content is required';
  if (code.length > MAX_CODE) return 'Program is too long';
  return null;
}

const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    if (res.destroyed) return;
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  };
  const { pathname } = new URL(req.url, 'http://x');
  if (req.method === 'GET') {
    if (pathname === '/' || pathname === '/api/health') return send(200, { status: 'ok', service: 'runner', languages: Object.keys(LANGUAGES) });
    if (pathname === '/api/queue-status') return send(200, {
      live: { usedMb: liveMemory.used, waiting: liveMemory.queue.length }, batch: { active: cpu.used, waiting: cpu.queue.length },
    });
    return send(404, { error: 'Not found' });
  }
  const single = pathname.match(/^\/api\/run-(c|java|python)$/);
  if (req.method !== 'POST' || (pathname !== '/grade' && !single)) return send(404, { error: 'Not found' });
  if (SECRET && !sameText(req.headers['x-runner-key'] || '', SECRET)) return send(401, { error: 'Unauthorized' });

  const gone = new AbortController();
  res.on('close', () => { if (!res.writableEnded) gone.abort(); });
  try {
    const body = await readJson(req);
    const language = single ? single[1] : body.language;
    const inputs = single ? [String(body.stdin ?? '')] : body.inputs;
    const problem = checkCode(language, body.code)
      || (!Array.isArray(inputs) || !inputs.length || inputs.length > 50 ? 'inputs must be a list of 1 to 50 items' : null);
    if (problem) return send(400, { error: problem });
    const result = await grade(language, body.code, inputs.map((i) => String(i ?? '')), gone.signal);
    if (!single) return send(200, result);
    const r = result.compileError !== null
      ? { stdout: '', stderr: result.compileError, code: result.compileCode } : result.results[0];
    send(200, { language, run: { ...r, signal: null, output: [r.stdout, r.stderr].filter(Boolean).join('\n') } });
  } catch (e) {
    if (e.message !== 'cancelled') { console.error('[runner]', e); send(500, { error: e.message }); }
  }
});

// ── Live terminal ────────────────────────────────────────────────────────────
function readToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (SECRET && !sameText(signature, crypto.createHmac('sha256', SECRET).update(payload).digest('base64url'))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > Date.now() ? data : null;
  } catch { return null; }
}

const wss = new WebSocketServer({ server, path: '/ws/run', maxPayload: 512 * 1024 });
const sessions = new Map(); // student id -> stop function, one live program per student

wss.on('connection', (socket) => {
  const abort = new AbortController();
  let started = false, child = null, onInput = () => {};
  const send = (msg) => { if (socket.readyState === 1) socket.send(JSON.stringify(msg)); };
  socket.alive = true;
  socket.on('pong', () => { socket.alive = true; });
  socket.on('error', () => {});
  socket.on('close', () => abort.abort());
  const startTimer = setTimeout(() => { if (!started) socket.close(); }, 15_000);

  socket.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg?.type === 'stdin' && child) { onInput(); child.stdin.write(String(msg.data ?? '')); return; }
    if (msg?.type === 'eof' && child) { onInput(); child.stdin.end(); return; }
    if (msg?.type === 'stop') { abort.abort(); return; }
    if (msg?.type !== 'start' || started) return;
    started = true;
    clearTimeout(startTimer);

    const auth = readToken(msg.token);
    const problem = !auth ? 'This run has expired. Please click Run Code again.' : checkCode(auth.lang, msg.code);
    if (problem) { send({ type: 'error', message: problem }); return socket.close(); }

    const stopMe = () => abort.abort();
    sessions.get(auth.sid)?.();
    sessions.set(auth.sid, stopMe);
    try {
      await liveRun(auth.lang, msg.code, send, abort.signal, (c, inputHook) => { child = c; onInput = inputHook; });
    } catch (e) {
      if (e.message === 'cancelled') send({ type: 'exit', code: 1, message: 'Program stopped.' });
      else { console.error('[runner]', e); send({ type: 'error', message: e.message }); }
    } finally {
      child = null;
      if (sessions.get(auth.sid) === stopMe) sessions.delete(auth.sid);
      socket.close();
    }
  });
});

async function liveRun(language, code, send, signal, attach) {
  const lang = LANGUAGES[language];
  const onPosition = (ahead) => send({ type: 'queued', ahead });
  const ws = new Workspace(language, code);
  let freeMemory = () => {};
  try {
    if (lang.compile) {
      const c = await withBatchSlot(lang.compile.memory, { onPosition, signal }, () => {
        send({ type: 'compiling' });
        return compileStep(ws, signal);
      });
      if (signal.aborted) throw new Error('cancelled');
      if (compileFailed(c)) {
        send({ type: 'out', stream: 'err', data: compileText(c) });
        return send({ type: 'exit', code: c.code, message: '', compileError: true });
      }
    }
    freeMemory = await liveMemory.acquire(lang.run.memory, { onPosition, signal });
    send({ type: 'running' });
    await new Promise((resolve) => {
      const child = ws.spawn(lang.run);
      let reason = null, printed = 0, pending = [], flushTimer = null, idleTimer;
      const stop = (why) => { reason ??= why; ws.kill(child); };
      const touch = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => stop('idle'), LIVE_IDLE_MS); };
      const flush = () => {
        clearTimeout(flushTimer); flushTimer = null;
        for (const p of pending) send({ type: 'out', stream: p.stream, data: ws.clean(p.data) });
        pending = [];
      };
      const onData = (stream) => (data) => {
        if (reason) return;
        touch();
        const room = MAX_LIVE_OUTPUT - printed;
        printed += data.length;
        const last = pending.at(-1);
        if (last?.stream === stream) last.data += data.slice(0, room);
        else pending.push({ stream, data: data.slice(0, room) });
        flushTimer ??= setTimeout(flush, 25);
        if (printed >= MAX_LIVE_OUTPUT) stop('output');
      };
      const onAbort = () => stop('stopped');
      const maxTimer = setTimeout(() => stop('time'), LIVE_MAX_MS);
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) onAbort();
      touch();
      child.stdout.on('data', onData('out'));
      child.stderr.on('data', onData('err'));
      child.on('error', (e) => { reason ??= 'failed'; console.error('[runner]', e); });
      child.on('exit', () => ws.sweep());
      child.on('close', (exitCode, sig) => {
        clearTimeout(idleTimer); clearTimeout(maxTimer);
        signal.removeEventListener('abort', onAbort);
        flush();
        send({ type: 'exit', ...describeExit(exitCode, sig, reason) });
        resolve();
      });
      attach(child, touch);
    });
  } finally {
    freeMemory();
    ws.destroy();
  }
}

// Notice closed laptops and lost connections, and free their place.
setInterval(() => {
  for (const s of wss.clients) {
    if (!s.alive) { s.terminate(); continue; }
    s.alive = false; s.ping();
  }
}, 20_000).unref();

server.requestTimeout = 0;
server.listen(PORT, '0.0.0.0', () => console.log(
  `[runner] port ${PORT}, isolated=${isolated}, protected=${!!SECRET}, live=${liveMemory.capacity}MB, grading=${batchMemory.capacity}MB, cpuSlots=${CPU_SLOTS}`));
