'use client';

import React, { useEffect, useRef } from 'react';
import { RefreshCw, Sparkles, Terminal } from 'lucide-react';
import RollWatermark from '@/components/roll-watermark';
import type { RunPhase, Segment } from '@/lib/use-live-run';

interface LiveTerminalProps {
  phase: RunPhase;
  segments: Segment[];
  ahead: number;
  languageName: string;
  rollNumber: string;
  hasError: boolean;
  onLine: (line: string) => void;
  onEof: () => void;
  onExplain: () => void;
}

const COLORS: Record<Segment['kind'], string> = { out: 'text-emerald-700', err: 'text-rose-700', in: 'text-indigo-700 font-bold' };

export default function LiveTerminal({ phase, segments, ahead, languageName, rollNumber, hasError, onLine, onEof, onExplain }: LiveTerminalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const running = phase === 'running';

  useEffect(() => { if (running) inputRef.current?.focus(); }, [running]);
  useEffect(() => { if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; }, [segments, phase]);

  const status =
    phase === 'connecting' ? 'Connecting to the code runner... (the first run after a break can take a minute)'
    : phase === 'queued' ? `Waiting for your turn... (${ahead} ahead of you)`
    : phase === 'compiling' ? `Compiling your ${languageName} program...`
    : null;

  if (phase === 'idle') {
    return (
      <div className="relative flex-1 bg-inset p-4 min-h-[240px] flex flex-col items-center justify-center text-center space-y-2">
        <RollWatermark rollNumber={rollNumber} />
        <Terminal className="h-8 w-8 text-slate-500" />
        <p className="text-xs font-semibold text-slate-500">Console is idle</p>
        <p className="text-[11px] text-slate-500 max-w-[260px]">Click &quot;Run Code&quot;. If your program asks for input, type it here while it runs.</p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 bg-inset flex flex-col min-h-[240px] font-mono text-xs text-slate-900">
      <RollWatermark rollNumber={rollNumber} />
      <div ref={boxRef} onClick={() => { if (!window.getSelection()?.toString()) inputRef.current?.focus(); }} className="relative flex-1 overflow-y-auto p-4 max-h-[60vh] cursor-text">
        {status && (
          <div className="flex items-center gap-2.5 text-indigo-700 py-2" role="status">
            <RefreshCw className="h-4 w-4 animate-spin text-indigo-700 shrink-0" />
            <span>{status}</span>
          </div>
        )}
        <pre className="whitespace-pre-wrap break-words leading-relaxed">
          {segments.map((s, i) => <span key={i} className={COLORS[s.kind]}>{s.text}</span>)}
          {running && (
            <input
              ref={inputRef}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onLine(e.currentTarget.value); e.currentTarget.value = ''; }
                else if (e.ctrlKey && e.key.toLowerCase() === 'd') { e.preventDefault(); onEof(); }
              }}
              onPaste={(e) => {
                // Several pasted lines count as several inputs
                const text = e.clipboardData.getData('text').replace(/\r\n?/g, '\n');
                if (!text.includes('\n')) return;
                e.preventDefault();
                const lines = (e.currentTarget.value + text).split('\n');
                e.currentTarget.value = lines.pop() || '';
                lines.forEach(onLine);
              }}
              aria-label="Program input"
              autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false}
              className="bg-transparent outline-none border-none p-0 m-0 text-indigo-700 font-bold caret-emerald-700 w-1/2 min-w-[120px] font-mono text-xs"
            />
          )}
        </pre>
        {phase === 'done' && !segments.length && <p className="text-slate-500">The program finished without printing anything.</p>}
      </div>
      {running && (
        <div className="relative flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-[11px] text-slate-500 font-sans">
          <span>Program is running. Type input and press Enter.</span>
          <button type="button" onClick={onEof} title="Tells the program there is no more input (Ctrl+D)" className="shrink-0 text-slate-800 hover:text-indigo-700 underline cursor-pointer">End input</button>
        </div>
      )}
      {phase === 'done' && hasError && (
        <div className="relative border-t border-line px-4 py-2">
          <button type="button" onClick={onExplain} className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-slate-800 cursor-pointer">
            <Sparkles className="h-3 w-3" /> Explain with AI Tutor
          </button>
        </div>
      )}
    </div>
  );
}
