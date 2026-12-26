import React from 'react';
import type { SavedRun } from '@/lib/submission-output';

function Block({ title, text, tone = '' }: { title: string; text: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <span className="text-[11px] font-semibold text-slate-600 block mb-1">{title}</span>
      <pre className={`rounded-lg border p-2.5 font-mono text-xs whitespace-pre-wrap break-words max-h-[240px] overflow-auto ${tone || 'bg-inset border-line text-slate-900'}`}>{text}</pre>
    </div>
  );
}

/** What the program printed when it was submitted. */
export default function ProgramRuns({ runs }: { runs: SavedRun[] }) {
  return (
    <div className="space-y-4">
      {runs.map((run, i) => (
        <div key={i} className="space-y-2">
          {(runs.length > 1 || run.passed !== undefined) && (
            <p className="text-xs font-bold text-slate-800">
              {run.label}
              {run.passed !== undefined && (
                <span className={run.passed ? 'text-emerald-700' : 'text-rose-700'}>{run.passed ? ': matched' : ': did not match'}</span>
              )}
            </p>
          )}
          {run.input && <Block title="Input" text={run.input} />}
          {run.expected && <Block title="Expected output" text={run.expected} />}
          <Block title="Program output" text={run.output || '(The program printed nothing)'} />
          {run.error && <Block title="Error" text={run.error} tone="bg-rose-50 border-rose-200 text-rose-700" />}
        </div>
      ))}
    </div>
  );
}
