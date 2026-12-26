'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { loginStudent, loginFaculty, getCurrentSession } from '@/lib/supabase';
import { GraduationCap, ArrowRight, Eye, EyeOff } from 'lucide-react';
import ThemeToggle from '@/components/theme-toggle';
import WinterBackground from '@/components/winter-background';

export default function LoginPage() {
  const router = useRouter();

  // Tab states
  const [loginMode, setLoginMode] = useState<'student' | 'faculty'>('student');

  // Form states
  const [email, setEmail] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Status states
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Blinking terminal cursor
  const [cursorOn, setCursorOn] = useState(true);

  useEffect(() => {
    const curInterval = setInterval(() => setCursorOn(v => !v), 530);
    return () => clearInterval(curInterval);
  }, []);

  useEffect(() => {
    // If user is already logged in, redirect based on role
    const session = getCurrentSession();
    if (session) {
      if (session.role === 'faculty') {
        router.push('/admin');
      } else {
        router.push('/dashboard');
      }
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');

    try {
      if (loginMode === 'student') {
        await loginStudent(rollNumber, password);
        router.push('/dashboard');
      } else {
        await loginFaculty(email, password);
        router.push('/admin');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* ── Fullscreen Interactive Viewport ─────────────────────── */}
      <div
        className="relative isolate flex min-h-screen items-center justify-center p-4 overflow-hidden select-none"
      >
        <WinterBackground landscape heavy />

        {/* ═════════════════════════════════════════════════════════ */}
        {/* ── CENTRAL LOGIN CARD (FOREGROUND - Z-20) ─────────────── */}
        {/* ═════════════════════════════════════════════════════════ */}
        <div className="w-full max-w-md relative z-20 my-auto">
          <div
            className="relative rounded-3xl overflow-hidden border border-cyan-500/40 bg-panel/92 backdrop-blur-2xl shadow-2xl"
            style={{
              boxShadow: 'var(--shadow)',
            }}
          >
            {/* Top Right Theme Toggle */}
            <div className="absolute right-4 top-4 z-30">
              <ThemeToggle />
            </div>

            <div className="px-7 sm:px-9 pt-8 pb-7">
              {/* Header Branding */}
              <div className="flex flex-col items-center text-center mb-7 pt-1">
                <div
                  className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/40 bg-inset shadow-sm"
                >
                  <GraduationCap className="h-8 w-8 text-emerald-600" />
                </div>

                <h1 className="text-2xl font-black tracking-tight text-slate-900 font-mono flex items-center justify-center gap-1.5">
                  <span className="text-emerald-600">&gt;_</span>
                  <span>Practice Portal by VVS</span>
                  <span
                    className="inline-block w-[3px] h-5 bg-emerald-600 ml-0.5 align-middle"
                    style={{ opacity: cursorOn ? 1 : 0, transition: 'opacity 0.1s' }}
                  />
                </h1>

                <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-50/40 text-[11px] font-mono text-cyan-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-600 animate-pulse" />
                  C, Java and Python practice
                </div>
              </div>

              {/* Mode Switcher Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-inset rounded-xl border border-slate-200 mb-6">
                {(['student', 'faculty'] as const).map(mode => {
                  const active = loginMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setLoginMode(mode);
                        setErrorMessage('');
                        setPassword('');
                      }}
                      className="py-2.5 text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer font-mono uppercase tracking-wider flex items-center justify-center gap-1.5"
                      style={
                        active
                          ? {
                              background: 'var(--primary)',
                              border: '1px solid transparent',
                              color: 'var(--on-primary)',
                              boxShadow: 'var(--shadow)',
                            }
                          : {
                              border: '1px solid transparent',
                              color: 'var(--muted)',
                            }
                      }
                    >
                      <span>{mode === 'student' ? '// Student' : '/* Faculty */'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div
                  className="mb-5 rounded-xl p-3.5 text-xs font-mono flex items-start gap-2 bg-red-50/40 border border-red-500/40 text-red-700 shadow-sm"
                >
                  <span className="font-bold text-red-600">ERR_AUTH:</span>
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4.5">
                {loginMode === 'student' ? (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-cyan-700 font-mono">
                      <span className="flex items-center gap-1.5">
                        <span className="text-emerald-600">&gt;</span> Roll Number
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal">e.g. 26FE1A4351</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={rollNumber}
                      onChange={e => setRollNumber(e.target.value)}
                      placeholder="Enter registered roll number"
                      className="w-full rounded-xl border border-slate-300 bg-inset px-4 py-3 text-sm font-mono text-slate-900 placeholder-slate-500 outline-none transition-all duration-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-cyan-700 font-mono">
                      <span className="flex items-center gap-1.5">
                        <span className="text-emerald-600">&gt;</span> Faculty Email
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal">administrator</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="Enter faculty email"
                      className="w-full rounded-xl border border-slate-300 bg-inset px-4 py-3 text-sm font-mono text-slate-900 placeholder-slate-500 outline-none transition-all duration-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                )}

                {/* Password Input */}
                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-cyan-700 font-mono">
                    <span className="flex items-center gap-1.5">
                      <span className="text-emerald-600">&gt;</span> Security Password
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Enter account password"
                      className="w-full rounded-xl border border-slate-300 bg-inset px-4 py-3 pr-12 text-sm font-mono text-slate-900 placeholder-slate-500 outline-none transition-all duration-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-emerald-600 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Submit Action Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-3 flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold bg-primary hover:bg-primary-hover text-on-primary transition-all duration-300 cursor-pointer active:scale-[0.98] disabled:opacity-60 shadow-lg"
                >
                  {loading ? (
                    <>
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Terminal Tip */}
              <div className="mt-6 border-t border-slate-200/80 pt-4 text-center">
                <p className="text-[11px] text-slate-500 font-mono leading-relaxed">
                  {loginMode === 'student'
                    ? '/* Default password is your roll number unless updated */'
                    : '// Authorized faculty access portal only.'}
                </p>
              </div>
            </div>
          </div>

          {/* Attribution Tag */}
          <div className="flex items-center justify-center gap-3 mt-4 text-[10px] font-mono text-slate-800">
            <span>Portal By VVS</span>
            <span>&bull;</span>
            <span className="text-emerald-800">C, Java and Python</span>
          </div>
        </div>
      </div>
    </>
  );
}
