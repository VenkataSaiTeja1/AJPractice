import React from 'react';

/** Repeats the student's roll number faintly behind the code and output, so screenshots show whose work it is. */
export default function RollWatermark({ rollNumber }: { rollNumber: string }) {
  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden flex flex-wrap gap-x-14 gap-y-16 items-center justify-center p-8 opacity-[0.07]" aria-hidden="true">
      {Array.from({ length: 28 }).map((_, i) => (
        <div key={i} className="text-slate-900 font-extrabold text-[13px] tracking-widest font-mono rotate-[-25deg] uppercase whitespace-nowrap">
          {rollNumber || 'STUDENT'}
        </div>
      ))}
    </div>
  );
}
