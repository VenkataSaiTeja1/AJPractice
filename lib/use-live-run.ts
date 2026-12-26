'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type RunPhase = 'idle' | 'connecting' | 'queued' | 'compiling' | 'running' | 'done';
export interface Segment { kind: 'out' | 'err' | 'in'; text: string }

const CONNECT_LIMIT_MS = 100_000; // a sleeping free server needs about a minute to wake

/** Runs a program on the runner with live input and output. */
export function useLiveRun() {
  const [phase, setPhase] = useState<RunPhase>('idle');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [ahead, setAhead] = useState(0);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [error, setError] = useState('');
  const socketRef = useRef<WebSocket | null>(null);
  const runRef = useRef(0); // messages from an older run are ignored

  const append = useCallback((kind: Segment['kind'], text: string) => {
    if (!text) return;
    setSegments((prev) => {
      const last = prev[prev.length - 1];
      if (last?.kind === kind) return [...prev.slice(0, -1), { kind, text: last.text + text }];
      return [...prev, { kind, text }];
    });
  }, []);

  const clear = useCallback(() => {
    runRef.current++;
    socketRef.current?.close();
    socketRef.current = null;
    setPhase('idle'); setSegments([]); setAhead(0); setExitCode(null); setError('');
  }, []);

  useEffect(() => () => { runRef.current++; socketRef.current?.close(); }, []);

  const start = useCallback(async (studentId: string, taskId: string, code: string) => {
    clear();
    const run = runRef.current;
    const current = () => runRef.current === run;
    const fail = (message: string) => { if (current()) { setError(message); setPhase('done'); } };
    setPhase('connecting');

    let session: { wsUrl: string; token: string };
    try {
      const res = await fetch('/api/run-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start the program.');
      session = data;
    } catch (err: any) {
      return fail(err.message);
    }

    const giveUpAt = Date.now() + CONNECT_LIMIT_MS;
    const connect = () => {
      if (!current()) return;
      const socket = new WebSocket(session.wsUrl);
      socketRef.current = socket;
      let opened = false;
      let finished = false;
      socket.onopen = () => { opened = true; socket.send(JSON.stringify({ type: 'start', token: session.token, code })); };
      socket.onmessage = (event) => {
        if (!current()) return;
        const msg = JSON.parse(event.data);
        if (msg.type === 'queued') { setPhase('queued'); setAhead(msg.ahead); }
        else if (msg.type === 'compiling' || msg.type === 'running') setPhase(msg.type);
        else if (msg.type === 'out') append(msg.stream, msg.data);
        else if (msg.type === 'exit') {
          finished = true;
          if (msg.message) append('err', `\n${msg.message}`);
          setExitCode(msg.code); setPhase('done');
        } else if (msg.type === 'error') { finished = true; fail(msg.message); }
      };
      socket.onclose = () => {
        if (!current() || finished) return;
        if (opened) fail('The connection to the code runner was lost. Please run your program again.');
        else if (Date.now() < giveUpAt) setTimeout(connect, 3000);
        else fail('The code runner could not be reached. Check your internet connection and try again.');
      };
    };
    connect();
  }, [append, clear]);

  const send = useCallback((message: object) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  const sendLine = useCallback((line: string) => { append('in', `${line}\n`); send({ type: 'stdin', data: `${line}\n` }); }, [append, send]);
  const sendEof = useCallback(() => send({ type: 'eof' }), [send]);
  const stop = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) send({ type: 'stop' });
    else clear();
  }, [send, clear]);

  return { phase, segments, ahead, exitCode, error, active: phase !== 'idle' && phase !== 'done', start, sendLine, sendEof, stop, clear };
}
