'use client';

import React, { useEffect, useRef } from 'react';
import { RefreshCw, Sparkles, Terminal } from 'lucide-react';
import type { RunPhase, Segment } from '@/lib/use-live-run';

interface LiveTerminalProps {
  phase: RunPhase;
  segments: Segment[];
  ahead: number;
  languageName: string;
  hasError: boolean;
  onLine: (line: string) => void;
  onEof: () => void;
  onExplain: () => void;
}

const COLORS: Record<Segment['kind'], string> = { out: 'text-console-ok', err: 'text-console-error', in: 'text-console-ice font-bold' };

export default function LiveTerminal({ phase, segments, ahead, languageName, hasError, onLine, onEof, onExplain }: LiveTerminalProps) {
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
      <div className="flex-1 bg-console p-4 min-h-[240px] flex flex-col items-center justify-center text-center space-y-2">
        <Terminal className="h-8 w-8 text-console-dim" />
        <p className="text-xs font-semibold text-console-dim">Console is idle</p>
        <p className="text-[11px] text-console-dim max-w-[260px]">Click &quot;Run Code&quot;. If your program asks for input, type it here while it runs.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-console flex flex-col min-h-[240px] font-mono text-xs text-console-text">
      <div ref={boxRef} onClick={() => { if (!window.getSelection()?.toString()) inputRef.current?.focus(); }} className="flex-1 overflow-y-auto p-4 max-h-[60vh] cursor-text">
        {status && (
          <div className="flex items-center gap-2.5 text-console-ice py-2" role="status">
            <RefreshCw className="h-4 w-4 animate-spin text-console-ice shrink-0" />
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
              className="bg-transparent outline-none border-none p-0 m-0 text-console-ice font-bold caret-console-ok w-1/2 min-w-[120px] font-mono text-xs"
            />
          )}
        </pre>
        {phase === 'done' && !segments.length && <p className="text-console-dim">The program finished without printing anything.</p>}
      </div>
      {running && (
        <div className="flex items-center justify-between gap-3 border-t border-console-line px-4 py-2 text-[11px] text-console-dim font-sans">
          <span>Program is running. Type input and press Enter.</span>
          <button type="button" onClick={onEof} title="Tells the program there is no more input (Ctrl+D)" className="shrink-0 text-console-text hover:text-console-ice underline cursor-pointer">End input</button>
        </div>
      )}
      {phase === 'done' && hasError && (
        <div className="border-t border-console-line px-4 py-2">
          <button type="button" onClick={onExplain} className="flex items-center gap-1 text-[11px] font-bold text-console-ok hover:text-console-text cursor-pointer">
            <Sparkles className="h-3 w-3" /> Explain with AI Tutor
          </button>
        </div>
      )}
    </div>
  );
}
