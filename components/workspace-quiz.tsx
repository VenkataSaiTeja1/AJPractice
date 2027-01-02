'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { HelpCircle, AlertCircle, CheckCircle, XCircle, ChevronRight, ChevronLeft, Send, Trophy, Target, Zap } from 'lucide-react';
import confetti from 'canvas-confetti';
import { supabase } from '@/lib/supabase';
import { getAnswer, isCorrectAnswer, withAnswerKeys } from '@/lib/quiz';

interface QuizProps {
  task: any;
  studentId: string;
  submissions?: any[];
  onSubmitted: () => void;
}

// Deterministic shuffle using a seed derived from studentId
function seededShuffle<T>(array: T[], seed: string): T[] {
  const shuffled = [...array];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  // Simple LCG PRNG seeded from the hash
  let rng = Math.abs(hash) || 1;
  const nextRandom = () => {
    rng = (rng * 1664525 + 1013904223) & 0x7fffffff;
    return rng / 0x7fffffff;
  };
  // Fisher-Yates shuffle
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(nextRandom() * (i + 1)));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function WorkspaceQuiz({ task, studentId, submissions = [], onSubmitted }: QuizProps) {
  const questions = task.metadata?.questions;
  const draftKey = `quiz-draft:${studentId}:${task.id}`;

  const [selectedAnswers, setSelectedAnswers] = useState<{ [key: string]: number }>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const sending = useRef(false); // stops a double tap from sending the quiz twice

  // Shuffle questions deterministically per student
  const shuffledQuestions = useMemo(
    () => seededShuffle(withAnswerKeys(questions), studentId),
    [questions, studentId]
  );

  // Fetch student roll number for anti-OCR watermark overlay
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

  // Show the earlier submission, or bring back answers kept on this device
  useEffect(() => {
    const previousSubmission = submissions.length > 0 ? submissions[0] : null;
    let saved: any = null;
    try {
      saved = JSON.parse(previousSubmission ? previousSubmission.submitted_content : localStorage.getItem(draftKey) || 'null');
    } catch (e) {
      console.error('Failed to read saved answers:', e);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && typeof saved === 'object') setSelectedAnswers(saved);
    if (previousSubmission) setResult(previousSubmission);
  }, [submissions, draftKey]);

  const handleSelectOption = (questionKey: string, optionIndex: number) => {
    if (result || sending.current) return;
    setError('');
    const answers = { ...selectedAnswers, [questionKey]: optionIndex };
    setSelectedAnswers(answers);
    // Kept on the device, so a refresh, a phone call or a closed tab loses nothing
    try { localStorage.setItem(draftKey, JSON.stringify(answers)); } catch { /* storage is full or off */ }
  };

  const answeredCount = shuffledQuestions.filter((q: any) => selectedAnswers[q.key] !== undefined).length;
  const totalCount = shuffledQuestions.length;
  const progressPercent = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  // Opens the confirmation, or goes to the first question without an answer
  const handleReview = () => {
    const missing = shuffledQuestions.findIndex((q: any) => selectedAnswers[q.key] === undefined);
    if (missing >= 0) {
      const left = totalCount - answeredCount;
      setCurrentIndex(missing);
      setError(`${left} ${left === 1 ? 'question is' : 'questions are'} not answered yet. Answer question ${missing + 1} to continue.`);
      return;
    }
    setError('');
    setShowConfirmSubmit(true);
  };

  const handleSubmit = async () => {
    if (sending.current) return;
    sending.current = true;
    setError('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          taskId: task.id,
          submittedContent: JSON.stringify(selectedAnswers)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit quiz.');
      }
      
      if (data.success) {
        setShowConfirmSubmit(false);
        setResult(data.submission);
        try { localStorage.removeItem(draftKey); } catch { /* nothing to remove */ }
        window.scrollTo({ top: 0 });
        if (data.submission.status === 'passed') {
          confetti({
            particleCount: 120,
            spread: 80,
            origin: { y: 0.6 }
          });
        }
        onSubmitted();
      } else {
        setError(data.error || 'Submission grading failed.');
      }
    } catch (err: any) {
      // A browser network error has no useful text for students
      setError(err instanceof TypeError
        ? 'No internet connection. Your answers are safe on this device. Check your network and press Submit again.'
        : err.message || 'The quiz could not be submitted. Your answers are safe. Please try again.');
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  const currentQ: any = shuffledQuestions[currentIndex];

  const goNext = () => {
    if (currentIndex < totalCount - 1) setCurrentIndex(currentIndex + 1);
  };
  const goPrev = () => {
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
  };

  return (
    <div 
      className="flex flex-col gap-4 sm:gap-5 select-none"
      onCopy={(e) => {
        e.preventDefault();
      }}
      onCut={(e) => {
        e.preventDefault();
      }}
      onPaste={(e) => {
        e.preventDefault();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
      }}
    >
      
      {/* Quiz Header — Progress + Status */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-sm shrink-0">
              <HelpCircle className="h-6 w-6 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {result ? 'Quiz Results Review' : 'Interactive Assessment'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {result 
                  ? "Review your answers below. Correct choices are highlighted in green."
                  : `${totalCount} questions · Answer all to submit · Minimum 60% required to pass`}
              </p>
            </div>
          </div>

          {/* Progress Pill */}
          {!result && (
            <div className="flex items-center gap-3 shrink-0 max-sm:w-full">
              <div className="flex max-sm:w-full items-center gap-2.5 bg-slate-50 rounded-full px-4 py-2 border border-slate-200">
                <Target className="h-4 w-4 text-indigo-600" />
                <span className="text-xs font-semibold text-slate-700">
                  {answeredCount} <span className="text-slate-400">/ {totalCount}</span>
                </span>
                <div className="max-sm:flex-1 sm:w-24 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div 
                    className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Result Badge */}
          {result && (
            <div className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold border shadow-sm shrink-0 ${
              result.status === 'passed'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}>
              {result.status === 'passed' ? (
                <><Trophy className="h-4 w-4 text-emerald-600" /> Passed — {result.score}%</>
              ) : (
                <><XCircle className="h-4 w-4 text-rose-600" /> Failed — {result.score}%</>
              )}
            </div>
          )}
        </div>
      </div>

      {totalCount === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">This quiz has no questions yet. Please tell your faculty.</p>
      )}

      {/* Question Navigation Dots */}
      {!result && totalCount > 0 && (
        <div className="max-sm:order-last bg-white rounded-2xl px-4 py-3.5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {shuffledQuestions.map((_: any, idx: number) => {
              const isAnswered = selectedAnswers[(shuffledQuestions[idx] as any).key] !== undefined;
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Question ${idx + 1}${isAnswered ? ', answered' : ''}`}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-10 w-10 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer border ${
                    isCurrent
                      ? 'bg-primary text-on-primary border-indigo-600 shadow-md scale-105 ring-2 ring-indigo-200'
                      : isAnswered
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Question Cards — Show current question if active, or all if review mode */}
      {result ? (
        /* REVIEW MODE: Show all questions */
        <div className="space-y-4">
          {shuffledQuestions.map((q: any, index: number) => {
            const selectedOption = getAnswer(selectedAnswers, q);
            const isCorrect = isCorrectAnswer(selectedAnswers, q);
            return (
              <div 
                key={q.key} 
                className={`bg-white rounded-2xl p-4 sm:p-6 border transition-all duration-300 relative overflow-hidden shadow-sm ${
                  isCorrect
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : 'border-rose-200 bg-rose-50/20'
                }`}
              >
                {/* Anti-OCR Watermark */}
                <div className="absolute inset-0 pointer-events-none select-none overflow-hidden flex flex-wrap gap-x-14 gap-y-10 items-center justify-center p-4 opacity-[0.03]">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div 
                      key={i} 
                      className="text-slate-900 font-extrabold text-[12px] tracking-widest font-mono rotate-[-25deg] uppercase whitespace-nowrap"
                    >
                      {rollNumber || "STUDENT"}
                    </div>
                  ))}
                </div>

                <div className="flex items-start gap-3 sm:gap-4 relative z-10">
                  <div className={`h-8 w-8 shrink-0 flex items-center justify-center rounded-xl text-xs font-bold border ${
                    isCorrect
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border-rose-300'
                  }`}>
                    {index + 1}
                  </div>
                  <div className="space-y-3.5 w-full min-w-0">
                    <h4 className="text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
                      {q.question}
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((option: string, optIndex: number) => {
                        const isSelected = selectedOption === optIndex;
                        const isOptionCorrect = Number(q.correctOption) === optIndex;
                        if (!String(option ?? '').trim()) return null;
                        
                        let optionStyle = 'bg-slate-50 border-slate-200 text-slate-600 opacity-60';
                        if (isSelected && isOptionCorrect) {
                          optionStyle = 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold shadow-sm';
                        } else if (isSelected && !isOptionCorrect) {
                          optionStyle = 'bg-rose-50 border-rose-300 text-rose-900 font-semibold shadow-sm';
                        } else if (isOptionCorrect) {
                          optionStyle = 'bg-emerald-50/80 border-emerald-200 text-emerald-800 font-medium';
                        }

                        return (
                          <div
                            key={optIndex}
                            className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all ${optionStyle}`}
                          >
                            <span className={`h-6 w-6 shrink-0 rounded-lg flex items-center justify-center text-[11px] font-bold border ${
                              isSelected && isOptionCorrect ? 'bg-pine text-on-solid border-emerald-600' :
                              isSelected && !isOptionCorrect ? 'bg-berry text-on-solid border-rose-600' :
                              isOptionCorrect ? 'bg-emerald-100 text-emerald-800 border-emerald-300' :
                              'bg-white text-slate-500 border-slate-200'
                            }`}>
                              {OPTION_LABELS[optIndex]}
                            </span>
                            <span className="flex-1 min-w-0 leading-snug whitespace-pre-wrap break-words">{option}</span>
                            {isSelected && isOptionCorrect && <CheckCircle className="h-4.5 w-4.5 text-emerald-600 shrink-0" />}
                            {isSelected && !isOptionCorrect && <XCircle className="h-4.5 w-4.5 text-rose-600 shrink-0" />}
                            {!isSelected && isOptionCorrect && <CheckCircle className="h-4.5 w-4.5 text-emerald-600 shrink-0" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ACTIVE QUIZ MODE: Show one question at a time */
        currentQ && (
          <div className="bg-white rounded-2xl p-4 sm:p-8 border border-slate-200 shadow-sm relative overflow-hidden sm:min-h-[360px] flex flex-col justify-between">
            
            {/* Anti-OCR Watermark */}
            <div className="absolute inset-0 pointer-events-none select-none overflow-hidden flex flex-wrap gap-x-16 gap-y-12 items-center justify-center p-6 opacity-[0.03]">
              {Array.from({ length: 16 }).map((_, i) => (
                <div 
                  key={i} 
                  className="text-slate-900 font-extrabold text-[13px] tracking-widest font-mono rotate-[-25deg] uppercase whitespace-nowrap"
                >
                  {rollNumber || "STUDENT"}
                </div>
              ))}
            </div>

            {/* Question Number + Text */}
            <div className="relative z-10 flex-1">
              <div className="flex items-center gap-3 mb-5">
                <div className="h-8 w-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600">
                  {currentIndex + 1}
                </div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Question {currentIndex + 1} of {totalCount}
                </span>
              </div>

              <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed mb-6 whitespace-pre-wrap break-words">
                {currentQ.question}
              </h4>

              {/* Options */}
              <div className="grid grid-cols-1 gap-3">
                {currentQ.options.map((option: string, optIndex: number) => {
                  const isSelected = selectedAnswers[currentQ.key] === optIndex;
                  if (!String(option ?? '').trim()) return null;
                  return (
                    <button
                      key={optIndex}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectOption(currentQ.key, optIndex)}
                      className={`group w-full text-left flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3.5 rounded-xl border text-sm transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/90 border-indigo-500 text-indigo-950 font-semibold shadow-sm ring-1 ring-indigo-200'
                          : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:border-indigo-200 hover:bg-white hover:shadow-sm'
                      }`}
                    >
                      <span className={`h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-xs font-bold border transition-all ${
                        isSelected
                          ? 'bg-primary border-indigo-600 text-on-primary'
                          : 'bg-white border-slate-200 text-slate-500 group-hover:border-indigo-300 group-hover:text-indigo-600'
                      }`}>
                        {OPTION_LABELS[optIndex]}
                      </span>
                      <span className="flex-1 min-w-0 whitespace-pre-wrap break-words">{option}</span>
                      {isSelected && (
                        <div className="h-5 w-5 rounded-full bg-primary flex items-center justify-center shrink-0">
                          <CheckCircle className="h-3.5 w-3.5 text-on-primary" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && !showConfirmSubmit && (
              <p role="alert" className="relative z-10 mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            {/* Navigation Footer */}
            <div className="relative z-10 mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
              <button
                type="button"
                onClick={goPrev}
                disabled={currentIndex === 0}
                className="max-sm:flex-1 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={currentIndex === totalCount - 1}
                className={`max-sm:flex-1 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                  answeredCount === totalCount || currentIndex === totalCount - 1
                    ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    : 'bg-primary text-on-primary hover:bg-primary-hover'
                }`}
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
              {(answeredCount === totalCount || currentIndex === totalCount - 1) && (
                <button
                  type="button"
                  onClick={handleReview}
                  className="w-full sm:ml-auto sm:w-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-on-primary shadow-md hover:bg-primary-hover cursor-pointer"
                >
                  <Send className="h-4 w-4" /> Submit Quiz
                </button>
              )}
            </div>
          </div>
        )
      )}

      {/* Confirm Submit Modal Overlay */}
      {showConfirmSubmit && !result && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto p-4 bg-console/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl p-5 sm:p-8 border border-slate-200 max-w-md w-full space-y-6 shadow-2xl">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                <Zap className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Confirm Quiz Submission</h3>
                <p className="text-xs text-slate-500 mt-0.5">Please review before finalizing your score.</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Questions answered</span>
                <span className="font-bold text-slate-900">{answeredCount} / {totalCount}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Passing score required</span>
                <span className="font-bold text-indigo-600">60%</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Re-attempts allowed</span>
                <span className="font-bold text-rose-600">1 Attempt Only</span>
              </div>
            </div>

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setError(''); setShowConfirmSubmit(false); }}
                className="flex-1 min-h-11 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer"
              >
                Return to Questions
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-60 text-on-primary text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                {submitting ? (
                  <><span className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Evaluating...</>
                ) : (
                  <><Send className="h-3.5 w-3.5" /> Confirm Submit</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Action Bar (only when viewing all questions / result) */}
      {result && (
        <div className={`rounded-2xl p-5 border transition-all bg-white shadow-sm ${
          result.status === 'passed' ? 'border-emerald-200' : 'border-rose-200'
        }`}>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {result.status === 'passed' ? (
                <div className="h-11 w-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <Trophy className="h-5 w-5 text-emerald-600" />
                </div>
              ) : (
                <div className="h-11 w-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center">
                  <XCircle className="h-5 w-5 text-rose-600" />
                </div>
              )}
              <div>
                <span className={`text-sm font-bold ${result.status === 'passed' ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {result.status === 'passed' ? 'Assessment Passed Successfully' : 'Assessment Not Cleared'}
                </span>
                <p className="text-xs text-slate-500 mt-0.5">
                  Final Score: <span className="font-bold text-slate-800">{result.score}%</span> · Responses have been stored in your grade profile.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
