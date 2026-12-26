'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SaiCharacter from '@/components/sai-character';
import WinterBackground from '@/components/winter-background';
import { friendlyName, helloJoke, taskHeadline, taskJoke, type TodayCount } from '@/lib/sai-lines';

type Scene = 'hello' | 'tasks' | 'closing' | 'opening';

interface SaiWelcomeProps extends TodayCount {
  studentName: string;
  returning: boolean;
  /** Called while the clouds hide the page, to bring today's tasks into view. */
  onCovered: () => void;
  onDone: () => void;
}

const LENGTH: Record<Scene, number> = { hello: 3300, tasks: 3900, closing: 1250, opening: 1300 };
const PUFFS = [-6, 11, 27, 44, 61, 78, 94];

function Cloud({ side }: { side: 'left' | 'right' }) {
  return (
    <div className={`sai-cloud sai-cloud-${side}`}>
      {(['back', 'front'] as const).map((layer) => (
        <div key={layer} className={`sai-cloud-${layer}`}>
          {PUFFS.map((top, i) => (
            <span key={top} className="sai-puff" style={{ top: `${top}vh`, width: `${i % 2 ? 34 : 26}vh`, height: `${i % 2 ? 34 : 26}vh` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Sai greets the student after login, then clouds roll in and part to show today's tasks. */
export default function SaiWelcome({ studentName, returning, total, left, onCovered, onDone }: SaiWelcomeProps) {
  const [scene, setScene] = useState<Scene>('hello');
  const [jokes] = useState(() => ({ hello: helloJoke(), tasks: taskJoke({ total, left }) }));
  const skipRef = useRef<HTMLButtonElement>(null);
  const callbacks = useRef({ onCovered, onDone });
  useEffect(() => { callbacks.current = { onCovered, onDone }; });

  const finish = useCallback(() => {
    callbacks.current.onCovered();
    callbacks.current.onDone();
  }, []);

  const next = useCallback(() => {
    if (scene === 'hello') setScene('tasks');
    else if (scene === 'tasks') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
      else setScene('closing');
    } else if (scene === 'closing') { callbacks.current.onCovered(); setScene('opening'); }
    else callbacks.current.onDone();
  }, [scene, finish]);

  useEffect(() => {
    const timer = setTimeout(next, LENGTH[scene]);
    return () => clearTimeout(timer);
  }, [scene, next]);

  useEffect(() => {
    skipRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  const talking = scene === 'hello' || scene === 'tasks';

  return createPortal(
    <div className={`fixed inset-0 z-[100] isolate overflow-hidden ${scene === 'opening' ? 'pointer-events-none' : ''}`} role="dialog" aria-modal="true" aria-label="Welcome from Sai">
      {scene !== 'opening' && (
        <div className="absolute inset-0 isolate">
          <WinterBackground landscape heavy />
          <div className="flex h-full flex-col items-center justify-end px-4 pb-[7vh]" onClick={() => { if (talking) next(); }}>
            <div key={scene === 'hello' ? 'hello' : 'tasks'} aria-live="polite" className="sai-bubble relative w-full max-w-lg rounded-3xl bg-white dark:bg-slate-200 px-6 py-5 text-center shadow-xl">
              <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                {scene === 'hello' ? `Welcome${returning ? ' back' : ''}, ${friendlyName(studentName)}!` : taskHeadline({ total, left })}
              </p>
              <p className="mt-2 text-base text-slate-600 text-pretty">{scene === 'hello' ? jokes.hello : jokes.tasks}</p>
            </div>
            <div className="sai-enter mt-6">
              <SaiCharacter mood={scene !== 'hello' && left === 0 ? 'cheer' : 'wave'} className="h-[38vh] max-h-[340px] w-auto" />
            </div>
          </div>
          <button
            ref={skipRef}
            type="button"
            onClick={finish}
            className="absolute right-4 top-4 rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-800 shadow-md hover:bg-slate-100 cursor-pointer"
          >
            Skip
          </button>
        </div>
      )}
      {!talking && (
        <div className={`absolute inset-0 ${scene === 'closing' ? 'sai-clouds-close' : 'sai-clouds-open'}`} aria-hidden="true">
          <Cloud side="left" />
          <Cloud side="right" />
        </div>
      )}
    </div>,
    document.body
  );
}
