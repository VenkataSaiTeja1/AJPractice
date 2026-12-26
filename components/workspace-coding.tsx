'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Play, Square, Send, RefreshCw, Clock, Terminal, CheckCircle2, XCircle, AlertCircle, FileCode, Code2, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { supabase } from '@/lib/supabase';
import AiTutorDrawer from '@/components/ai-tutor-drawer';
import LiveTerminal from '@/components/live-terminal';
import { getTaskLanguage, LANGUAGE_INFO } from '@/lib/language';
import { useLiveRun } from '@/lib/use-live-run';
import { getGradingPlan, splitFeedback } from '@/lib/submission-output';
import ProgramRuns from '@/components/program-runs';

interface CodingProps {
  task: any;
  studentId: string;
  onSubmitted: () => void;
}

const CODING_SYMBOLS = [
  '{', '}', '(', ')', '<', '>', ';', '[', ']', '&', '*', '=', '!', '"', "'", '\\', '->', 'Tab'
];

export default function WorkspaceCoding({ task, studentId, onSubmitted }: CodingProps) {
  const language = getTaskLanguage(task);
  const languageInfo = LANGUAGE_INFO[language];
  const fileName = languageInfo.fileName;
  const defaultStarter = task.starter_code || languageInfo.starter;

  const [code, setCode] = useState(defaultStarter);
  const [mobileTab, setMobileTab] = useState<'editor' | 'terminal'>('editor');
  
  // Execution states
  const liveRun = useLiveRun();
  const running = liveRun.active;
  const [submitting, setSubmitting] = useState(false);
  const exitCode = liveRun.exitCode;
  const consoleError = liveRun.segments.filter((s) => s.kind === 'err').map((s) => s.text).join('').trim();
  
  // Grading & Limits states
  const [gradeResult, setGradeResult] = useState<any>(null);
  const graded = splitFeedback(gradeResult?.feedback);
  const { needsReview, cases: taskCases } = getGradingPlan(task);
  // With no test cases, the program is submitted with what the student typed in the last run.
  const typedInput = liveRun.segments.filter((s) => s.kind === 'in').map((s) => s.text).join('');
  const [errorMessage, setErrorMessage] = useState('');
  const [executionCount, setExecutionCount] = useState(0);
  const [rollNumber, setRollNumber] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [triggerAiExplanation, setTriggerAiExplanation] = useState(false);

  // Wake the runner as soon as the exercise opens, so the first run is quick.
  useEffect(() => {
    fetch('/api/run-session')
      .then((res) => res.json())
      .then((data) => data.healthUrl && fetch(data.healthUrl, { mode: 'no-cors' }))
      .catch(() => {});
  }, []);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const draftKey = `code-draft:${studentId}:${task.id}`;

  // ── Anti-paste: multi-layer defence including Google Keyboard clipboard ──────
  // Layer 1: native 'paste' event (Ctrl+V, long-press→Paste, Samsung keyboard)
  // Layer 2: 'beforeinput' — catches insertFromPaste / insertFromDrop AND
  //          insertText with large data (Gboard clipboard bar on older Android)
  // Layer 3: onChange diff guard (ultimate fallback — no matter how the text
  //          arrived, if >25 chars appear in one event it is treated as a paste)
  const PASTE_THRESHOLD = 25; // chars added in one input event = paste
  const prevCodeRef = useRef(code);

  // Keep prevCodeRef in sync whenever code changes from any external source
  useEffect(() => {
    prevCodeRef.current = code;
  }, [code]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const alertPaste = () =>
      alert('Malpractice Protection: Pasting code is strictly disabled. You must type your solution manually.');

    // Layer 1 — native paste event (desktop Ctrl+V, mobile long-press→Paste)
    const blockPaste = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      alertPaste();
    };

    // Layer 2 — beforeinput (fires before DOM changes, preventable)
    // Gboard clipboard bar often sends insertText with long .data instead of
    // insertFromPaste, so we also block insertText whose data is suspiciously long.
    const blockBeforeInput = (e: Event) => {
      const ie = e as InputEvent;
      const isPasteType =
        ie.inputType === 'insertFromPaste' ||
        ie.inputType === 'insertFromPasteAsQuotation' ||
        ie.inputType === 'insertFromDrop';
      const isLongInsert =
        ie.inputType === 'insertText' && ie.data != null && ie.data.length > PASTE_THRESHOLD;
      if (isPasteType || isLongInsert) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        alertPaste();
      }
    };

    // Capture phase: fires before React's synthetic event system
    el.addEventListener('paste', blockPaste, { capture: true });
    el.addEventListener('beforeinput', blockBeforeInput, { capture: true });

    return () => {
      el.removeEventListener('paste', blockPaste, true);
      el.removeEventListener('beforeinput', blockBeforeInput, true);
    };
  }, []);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // Restore draft: local draft first, else the latest submitted code from the database
  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      try {
        const local = localStorage.getItem(draftKey);
        if (local !== null) {
          if (!cancelled) setCode(local);
        } else if (studentId) {
          const res = await fetch(`/api/submissions?studentId=${studentId}&taskId=${task.id}`);
          if (res.ok) {
            const data = await res.json();
            const last = Array.isArray(data)
              ? data.find((s: any) => s.submitted_content && !s.is_run && !s.submitted_content.startsWith('[Verified - Code Deleted'))
              : null;
            if (last && !cancelled) setCode(last.submitted_content);
          }
        }
      } catch (e) {
        console.error('Failed to restore draft:', e);
      } finally {
        if (!cancelled) setDraftLoaded(true);
      }
    };
    restore();
    return () => { cancelled = true; };
  }, [draftKey, studentId, task.id]);

  // Debounced autosave to localStorage
  useEffect(() => {
    if (!draftLoaded) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, code);
        setSavedAt(new Date());
      } catch (e) {
        console.error('Autosave failed:', e);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [code, draftKey, draftLoaded]);

  useEffect(() => {
    const fetchStudentRoll = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('roll_number')
          .eq('id', studentId)
          .single();
        if (!error && data) {
          setRollNumber(data.roll_number || '');
        }
      } catch (e) {
        console.error(e);
      }
    };
    if (studentId) {
      fetchStudentRoll();
    }
  }, [studentId]);

  // Line numbers helper
  const [lineNumbers, setLineNumbers] = useState<number[]>([1]);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lines = code.split('\n').length;
    setLineNumbers(Array.from({ length: Math.max(lines, 1) }, (_, i) => i + 1));
  }, [code]);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  };

  // Fetch current execution count for this task
  const fetchExecutionCount = async () => {
    try {
      const res = await fetch(`/api/submissions?studentId=${studentId}&taskId=${task.id}&includeRuns=true`);
      if (res.ok) {
        const data = await res.json();
        setExecutionCount(data.length || 0);
      }
    } catch (e) {
      console.error('Failed to load execution count:', e);
    }
  };

  useEffect(() => {
    fetchExecutionCount();
  }, [studentId, task.id]);

  const insertSymbol = (sym: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentVal = textarea.value;
    
    let toInsert = sym;
    if (sym === 'Tab') toInsert = '    ';
    
    const newVal = currentVal.substring(0, start) + toInsert + currentVal.substring(end);
    setCode(newVal);
    
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + toInsert.length, start + toInsert.length);
    }, 0);
  };

  const handleReset = () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      setTimeout(() => {
        setResetConfirm(false);
      }, 4000);
      return;
    }
    setCode(defaultStarter);
    localStorage.removeItem(draftKey);
    liveRun.clear();
    setGradeResult(null);
    setResetConfirm(false);
  };

  const handleRunCode = async () => {
    setErrorMessage('');

    // On mobile, switch to terminal tab so student sees output immediately
    if (window.innerWidth < 1024) {
      setMobileTab('terminal');
    }

    await liveRun.start(studentId, task.id, code);
    await fetchExecutionCount();
  };

  const handleSubmitCode = async () => {
    const readsInput = /\b(scanf|gets|fgets|getchar|getc|input|Scanner|BufferedReader|stdin)\b/.test(code);
    if (needsReview && taskCases.length === 0 && readsInput && !typedInput) {
      setGradeResult(null);
      setErrorMessage('Your program asks for input. Click "Run Code", type the input in the console, and then submit. Your faculty will see that input and the output.');
      return;
    }
    setSubmitting(true);
    setErrorMessage('');
    setGradeResult(null);

    // On mobile, switch to terminal tab so student sees evaluation outcome
    if (window.innerWidth < 1024) {
      setMobileTab('terminal');
    }

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          taskId: task.id,
          submittedContent: code,
          isRun: false,
          stdin: typedInput
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to record submission.');
      }
      
      if (data.success) {
        setGradeResult(data.submission);
        
        if (data.submission.status === 'passed') {
          confetti({
            particleCount: 120,
            spread: 80,
            origin: { y: 0.6 }
          });
        }
        
        onSubmitted();
        await fetchExecutionCount();
      } else {
        setErrorMessage(data.error || 'Auto-grading failed.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred during verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const limitReached = false;

  return (
    <div className="flex flex-col gap-4 w-full">

      {/* Mobile Tab Switcher (Visible on small & tablet screens < lg) */}
      <div className="flex lg:hidden rounded-xl bg-slate-200 p-1 border border-slate-300">
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
            mobileTab === 'editor'
              ? 'bg-white text-indigo-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCode className="h-3.5 w-3.5" /> Code Editor ({fileName})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('terminal')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
            mobileTab === 'terminal'
              ? 'bg-white text-indigo-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Terminal className="h-3.5 w-3.5" /> Console & Result {running && '⏳'}
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-stretch w-full">
        
        {/* Code Editor Column */}
        <div className={`flex h-[72vh] max-h-[820px] min-h-[560px] flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden relative w-full lg:w-1/2 lg:min-w-[30%] lg:max-w-[70%] lg:resize-x ${
          mobileTab === 'editor' ? 'flex' : 'hidden lg:flex'
        }`}>
          
          {/* Editor Toolbar */}
          <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                <FileCode className="h-4 w-4 text-indigo-600" />
              </div>
              <span className="text-xs font-bold text-slate-800 font-mono truncate max-w-[100px] sm:max-w-none">{fileName}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 shrink-0">
                {languageInfo.label}
              </span>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {savedAt && (
                <span className="hidden sm:inline text-[10px] text-slate-500">
                  Auto-saved {savedAt.toLocaleTimeString()}
                </span>
              )}
              {/* Execution Counter */}
              <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-mono font-medium shadow-xs">
                <span className="text-slate-500">Runs:</span>
                <span className="text-indigo-600 font-bold">{executionCount}</span>
              </div>

              {/* Reset Button */}
              <button
                onClick={handleReset}
                disabled={limitReached}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  resetConfirm 
                    ? 'bg-rose-50 text-rose-600 border border-rose-200' 
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <RefreshCw className={`h-3 w-3 ${resetConfirm ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{resetConfirm ? 'Confirm Reset?' : 'Reset'}</span>
              </button>
            </div>
          </div>

          {/* Quick Coding Symbols Ribbon (Pinned above editor for frictionless Mobile & Laptop typing) */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border-b border-slate-200 overflow-x-auto select-none no-scrollbar w-full">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0 mr-1 flex items-center gap-1">
              <Code2 className="h-3 w-3 text-indigo-600" />
              Keys:
            </span>
            {CODING_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => insertSymbol(sym)}
                className="h-7 min-w-[28px] px-2 rounded-md bg-white hover:bg-indigo-50 text-slate-800 text-xs font-mono font-bold border border-slate-300 shadow-2xs hover:border-indigo-400 hover:text-indigo-600 transition-all shrink-0 active:scale-95 cursor-pointer"
                title={`Insert ${sym}`}
              >
                {sym}
              </button>
            ))}
          </div>

          {/* Custom Text Editor Container */}
          <div className="flex-1 flex font-mono text-sm bg-slate-50/40 select-text min-h-0 relative w-full overflow-hidden">
            {/* Anti-OCR / Google Lens Roll Number Watermark Overlay */}
            <div className="absolute inset-0 pointer-events-none select-none overflow-hidden flex flex-wrap gap-x-14 gap-y-16 items-center justify-center p-8 opacity-[0.03]">
              {Array.from({ length: 28 }).map((_, i) => (
                <div 
                  key={i} 
                  className="text-slate-900 font-extrabold text-[13px] tracking-widest font-mono rotate-[-25deg] uppercase whitespace-nowrap"
                >
                  {rollNumber || "STUDENT"}
                </div>
              ))}
            </div>

            {/* Gutter Line Numbers */}
            <div 
              ref={gutterRef}
              className="w-10 sm:w-12 text-right text-slate-500 pr-2.5 pt-3 border-r border-slate-200 bg-slate-100/50 select-none text-xs sm:text-sm leading-6 relative z-10 shrink-0 overflow-hidden"
            >
              {lineNumbers.map(n => (
                <div key={n}>{n}</div>
              ))}
            </div>

            {/* Text Area */}
            <textarea
              ref={textareaRef}
              value={code}
              onChange={(e) => {
                const newValue = e.target.value;
                // Layer 3 — onChange diff guard: catches any paste that slipped
                // through event handlers (e.g. Gboard clipboard on older Android
                // that fires as plain 'input' with no detectable inputType).
                // If more than PASTE_THRESHOLD chars were added in one event,
                // it cannot be normal typing — restore the previous value.
                const charsAdded = newValue.length - prevCodeRef.current.length;
                if (charsAdded > PASTE_THRESHOLD) {
                  e.target.value = prevCodeRef.current; // reset DOM value immediately
                  setCode(prevCodeRef.current);
                  alert('Malpractice Protection: Pasting code is strictly disabled. You must type your solution manually.');
                  return;
                }
                prevCodeRef.current = newValue;
                setCode(newValue);
              }}
              onScroll={handleScroll}
              onPaste={(e) => {
                e.preventDefault();
                e.nativeEvent.stopImmediatePropagation();
                alert("Malpractice Protection: Pasting code is strictly disabled. You must type your solution manually.");
              }}
              onDrop={(e) => {
                e.preventDefault();
                alert("Malpractice Protection: Dropping code is disabled. You must type your solution manually.");
              }}
              onCopy={(e) => {
                e.preventDefault();
                alert("Malpractice Protection: Copying code from the sandbox is disabled.");
              }}
              onCut={(e) => {
                e.preventDefault();
                alert("Malpractice Protection: Cutting code is disabled.");
              }}
              onContextMenu={(e) => {
                e.preventDefault();
              }}
              disabled={limitReached}
              className="flex-1 min-w-0 w-full h-full p-3 bg-transparent text-slate-900 font-mono text-xs sm:text-sm leading-6 outline-none border-none resize-none overflow-auto whitespace-pre tab-size-4 disabled:cursor-not-allowed relative z-10"
              style={{ tabSize: 4 }}
              placeholder={languageInfo.placeholder}
              spellCheck={false}
            />
          </div>

          {/* Editor Bottom Actions */}
          <div className="bg-slate-50 px-4 py-3 border-t border-slate-200 flex justify-between items-center">
            <button
              onClick={running ? liveRun.stop : handleRunCode}
              disabled={submitting || limitReached}
              className="flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-slate-400 px-4 py-2 text-xs font-bold text-slate-700 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {running
                ? <><Square className="h-3.5 w-3.5 text-rose-600 fill-rose-600" /> Stop</>
                : <><Play className="h-3.5 w-3.5 text-emerald-600 fill-emerald-600" /> Run Code</>}
            </button>
            
            <button
              onClick={handleSubmitCode}
              disabled={running || submitting || limitReached}
              className="flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-60 px-5 py-2 text-xs font-bold text-on-primary transition-all shadow-md cursor-pointer disabled:cursor-not-allowed active:scale-[0.98]"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Checking test cases...' : 'Submit Program'}
            </button>
          </div>
        </div>

        {/* Terminal Output & Results Column */}
        <div className={`flex flex-col gap-5 flex-1 min-h-[500px] sm:min-h-[650px] min-w-0 ${
          mobileTab === 'terminal' ? 'flex' : 'hidden lg:flex'
        }`}>
          
          {/* Terminal Card */}
          <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-0">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-slate-500" />
                <span className="text-xs font-bold text-slate-800">Execution Output</span>
              </div>
              {exitCode !== null && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  exitCode === 0 
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  Exit Code: {exitCode}
                </span>
              )}
            </div>

            <LiveTerminal
              phase={liveRun.phase}
              segments={liveRun.segments}
              ahead={liveRun.ahead}
              languageName={languageInfo.name}
              hasError={!!consoleError}
              onLine={liveRun.sendLine}
              onEof={liveRun.sendEof}
              onExplain={() => setTriggerAiExplanation(true)}
            />
          </div>

          {/* Verification Result Card */}
          <div className="min-h-[220px] bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col justify-between shrink-0">
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Auto-Grading Outcome</h4>
              
              {(errorMessage || liveRun.error) && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <p>{errorMessage || liveRun.error}</p>
                </div>
              )}

              {gradeResult ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    {gradeResult.status === 'passed' ? (
                      <>
                        <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">Verification Passed</p>
                          <p className="text-xs text-emerald-600 font-semibold">Score: {gradeResult.score} / 100</p>
                        </div>
                      </>
                    ) : gradeResult.status === 'pending' ? (
                      <>
                        <div className="h-9 w-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                          <Clock className="h-5 w-5 text-amber-600" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">Submitted for faculty review</p>
                          <p className="text-xs text-amber-700 font-semibold">Marks will appear after your faculty checks it.</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="h-9 w-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                          <XCircle className="h-5 w-5 text-rose-600" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">Verification Failed</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-xs text-rose-600 font-semibold">{graded.message.includes('Mismatch') ? 'Test cases did not match expectations.' : 'Your program did not run successfully.'}</p>
                            <button
                              type="button"
                              onClick={() => setTriggerAiExplanation(true)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50/60 border border-emerald-500/40 hover:bg-emerald-100/60 transition-all cursor-pointer shadow-sm"
                            >
                              <Sparkles className="h-3 w-3 text-emerald-600" />
                              Ask AI Tutor
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  
                  {/* Feedback content box */}
                  {(() => {
                    const fb = graded.message;
                    const m = fb.match(/^([^\n]*Output Mismatch\.?)\n\nInput parameters:\n"([\s\S]*?)"\n\nExpected:\n"([\s\S]*?)"\n\nActual:\n"([\s\S]*)"$/);
                    if (gradeResult.status !== 'passed' && m) {
                      const [, title, inp, exp, act] = m;
                      const block = 'rounded-lg border p-2.5 font-mono text-xs whitespace-pre-wrap break-words max-h-[160px] overflow-auto';
                      return (
                        <div className="space-y-2.5">
                          <p className="text-xs font-bold text-rose-700">{title}</p>
                          {inp !== '(none)' && (
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">Input</span>
                              <pre className={`${block} bg-slate-100 border-slate-300 text-slate-900`}>{inp}</pre>
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block mb-1">Expected Output</span>
                            <pre className={`${block} bg-emerald-50 border-emerald-400 text-emerald-900`}>{exp || '(empty)'}</pre>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block mb-1">Your Output</span>
                            <pre className={`${block} bg-rose-50 border-rose-400 text-rose-900`}>{act || '(empty)'}</pre>
                          </div>
                          <p className="text-[10px] text-slate-500">Check spaces, line breaks and letter case — they must match exactly.</p>
                        </div>
                      );
                    }
                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-800 max-h-[220px] overflow-y-auto whitespace-pre-wrap leading-relaxed">
                        {fb}
                      </div>
                    );
                  })()}
                  {gradeResult.status !== 'failed' && <ProgramRuns runs={graded.runs} />}
                </div>
              ) : (
                !errorMessage && (
                  <div className="text-xs text-slate-500 leading-relaxed font-light">
                    {needsReview
                      ? 'This exercise has no automatic test cases. When you submit, your faculty checks your code and its output.'
                      : 'When you click "Submit Program", your code is graded against all test cases.'}
                    {!needsReview && <span className="font-semibold text-slate-700 block mt-1 mb-1">Expected Test Cases:</span>}
                    {needsReview ? null : task.metadata?.testCases && task.metadata.testCases.filter((tc: any) => !tc.isHidden).length > 0 ? (
                      <div className="space-y-1.5 mt-1 max-h-[100px] overflow-y-auto pr-1">
                        {task.metadata.testCases
                          .filter((tc: any) => !tc.isHidden)
                          .map((tc: any, index: number) => (
                            <div key={index} className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-[10.5px] font-mono space-y-0.5">
                              <span className="text-[9px] font-bold text-indigo-600 uppercase block">Test Case #{index + 1}</span>
                              {tc.input && (
                                <div className="text-slate-600">
                                  <span>Input: </span><code className="text-slate-800 bg-white px-1 py-0.2 rounded border border-slate-200">{tc.input}</code>
                                </div>
                              )}
                              <div className="text-slate-600">
                                <span>Expected: </span><code className="text-emerald-700 font-semibold bg-white px-1 py-0.2 rounded border border-slate-200">{tc.expected}</code>
                              </div>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <pre className="mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[10.5px] text-slate-600 overflow-x-auto whitespace-pre">
                        {task.expected_output || (task.metadata?.testCases?.length > 0 ? 'Multiple test cases configured (outputs hidden).' : 'Compiles and runs with standard console output.')}
                      </pre>
                    )}
                  </div>
                )
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Floating AI Code Tutor Drawer */}
      <AiTutorDrawer
        currentCode={code}
        language={language}
        errorOutput={consoleError}
        testFailures={(() => {
          if (gradeResult?.status === 'failed' && gradeResult?.feedback) {
            const m = graded.message.match(/^([^\n]*Output Mismatch\.?)\n\nInput parameters:\n"([\s\S]*?)"\n\nExpected:\n"([\s\S]*?)"\n\nActual:\n"([\s\S]*)"$/);
            if (m) {
              return [{ input: m[2], expected: m[3], actual: m[4] }];
            }
            return [{ expected: '', actual: graded.message }];
          }
          return [];
        })()}
        triggerExplanation={triggerAiExplanation}
        onExplanationConsumed={() => setTriggerAiExplanation(false)}
      />
    </div>
  );
}
