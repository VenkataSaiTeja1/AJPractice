'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { loginStudent, loginFaculty, getCurrentSession } from '@/lib/supabase';
import { GraduationCap, ArrowRight, Eye, EyeOff, Code2, ArrowLeftRight, Binary, Cpu } from 'lucide-react';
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

  // Live Array Swap Simulation
  const [arrayData, setArrayData] = useState<number[]>([42, 17, 89, 23, 56, 31]);
  const [swappingPair, setSwappingPair] = useState<[number, number]>([1, 3]);
  const [swapCount, setSwapCount] = useState(1);
  const [lastSwapDesc, setLastSwapDesc] = useState('arr[1] (17) ⇄ arr[3] (23)');

  // Linked list node highlight
  const [activeNode, setActiveNode] = useState(1);

  useEffect(() => {
    const curInterval = setInterval(() => setCursorOn(v => !v), 530);
    return () => clearInterval(curInterval);
  }, []);

  // Interval for live array value swapping simulation
  useEffect(() => {
    const swapInterval = setInterval(() => {
      setArrayData(prev => {
        const next = [...prev];
        const i = Math.floor(Math.random() * next.length);
        let j = Math.floor(Math.random() * next.length);
        while (j === i) {
          j = Math.floor(Math.random() * next.length);
        }
        const valI = next[i];
        const valJ = next[j];
        next[i] = valJ;
        next[j] = valI;
        setSwappingPair([i, j]);
        setLastSwapDesc(`arr[${i}] (${valI}) ⇄ arr[${j}] (${valJ})`);
        setSwapCount(c => c + 1);
        return next;
      });
      setActiveNode(n => (n + 1) % 4);
    }, 2400);

    return () => clearInterval(swapInterval);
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
      {/* ── Keyframe Animations ─────────────────────────────────── */}
      <style>{`
        @keyframes floatCard {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50%       { transform: translateY(-12px) rotate(0.5deg); }
        }
        @keyframes floatReverse {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50%       { transform: translateY(14px) rotate(-0.5deg); }
        }
        .animate-float-slow {
          animation: floatCard 12s ease-in-out infinite;
        }
        .animate-float-reverse {
          animation: floatReverse 14s ease-in-out infinite;
        }
      `}</style>

      {/* ── Fullscreen Interactive Viewport ─────────────────────── */}
      <div
        className="relative isolate flex min-h-screen items-center justify-center p-4 overflow-hidden select-none"
      >
        <WinterBackground landscape />

        {/* ═════════════════════════════════════════════════════════ */}
        {/* ── BACKGROUND WIDGET 1: LIVE ARRAY VALUE SWAPPER (TOP-LEFT) ── */}
        {/* ═════════════════════════════════════════════════════════ */}
        <div
          className="animate-float-slow pointer-events-none absolute top-6 left-6 hidden xl:block w-[390px] rounded-2xl border border-emerald-500/30 bg-panel/85 backdrop-blur-md p-4.5 shadow-2xl text-slate-800 z-0"
          style={{
            boxShadow: 'var(--shadow)',
          }}
        >
          {/* Card Header */}
          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2.5 mb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-600 animate-ping" />
              <span className="text-[11px] font-mono font-bold tracking-wider text-emerald-600 flex items-center gap-1.5 uppercase">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Live Array Swap Visualizer
              </span>
            </div>
            <span className="text-[10px] font-mono text-cyan-600 bg-cyan-50/60 border border-cyan-500/30 px-2 py-0.5 rounded">
              cycle #{swapCount}
            </span>
          </div>

          {/* Visual Array Cells with Swapping Animation */}
          <div className="space-y-1.5 mb-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 px-1">
              <span>Memory buffer: int arr[6]</span>
              <span className="text-emerald-600 font-semibold">{lastSwapDesc}</span>
            </div>

            <div className="grid grid-cols-6 gap-1.5 pt-1">
              {arrayData.map((val, idx) => {
                const isSwapping = swappingPair.includes(idx);
                return (
                  <div
                    key={idx}
                    className={`relative flex flex-col items-center justify-center p-2 rounded-xl border font-mono transition-all duration-500 ${
                      isSwapping
                        ? 'border-emerald-600 bg-emerald-500/20 text-emerald-700 shadow-sm scale-105'
                        : 'border-slate-200 bg-inset text-slate-700'
                    }`}
                  >
                    <span className="text-[9px] text-slate-500">[{idx}]</span>
                    <span className="text-base font-extrabold tracking-tight mt-0.5">{val}</span>
                    {isSwapping && (
                      <span className="absolute -top-1 -right-1 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-600 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* C Code Snippet for Current Swap */}
          <div className="rounded-xl border border-slate-200 bg-inset p-2.5 font-mono text-[11px] leading-relaxed">
            <div className="text-slate-500">// Real-time in-place pointer swap</div>
            <div>
              <span className="text-purple-600">void</span> <span className="text-blue-600">swap</span>(
              <span className="text-cyan-700">int</span> <span className="text-emerald-600">*a</span>,{' '}
              <span className="text-cyan-700">int</span> <span className="text-emerald-600">*b</span>) &#123;
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-cyan-700">int</span> temp = <span className="text-emerald-600">*a</span>;
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-emerald-600">*a</span> = <span className="text-emerald-600">*b</span>;
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-emerald-600">*b</span> = temp;
            </div>
            <div>&#125;</div>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════ */}
        {/* ── BACKGROUND WIDGET 2: C FUNCTION POINTER CARD (TOP-RIGHT) ── */}
        {/* ═════════════════════════════════════════════════════════ */}
        <div
          className="animate-float-reverse pointer-events-none absolute top-6 right-6 hidden xl:block w-[370px] rounded-2xl border border-cyan-500/30 bg-panel/85 backdrop-blur-md p-4.5 shadow-2xl text-slate-800 z-0"
          style={{
            boxShadow: 'var(--shadow)',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2 mb-3">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-cyan-600" />
              <span className="text-[11px] font-mono font-bold tracking-wider text-cyan-600 uppercase">
                core_algorithm.c
              </span>
            </div>
            <span className="text-[10px] font-mono text-emerald-600 bg-emerald-50/60 border border-emerald-500/30 px-2 py-0.5 rounded">
              GCC 13.2 -O2
            </span>
          </div>

          {/* Syntax Highlighted C Function */}
          <div className="rounded-xl border border-slate-200 bg-inset p-3 font-mono text-[11px] leading-relaxed space-y-1">
            <div className="text-slate-500">// Partition function for QuickSort</div>
            <div>
              <span className="text-purple-600">int</span> <span className="text-blue-600">partition</span>(
              <span className="text-cyan-700">int</span> arr[], <span className="text-cyan-700">int</span> low,{' '}
              <span className="text-cyan-700">int</span> high) &#123;
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-cyan-700">int</span> pivot = arr[high];
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-cyan-700">int</span> i = (low - <span className="text-amber-600">1</span>);
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-purple-600">for</span> (<span className="text-cyan-700">int</span> j = low; j &lt; high; j++) &#123;
            </div>
            <div className="pl-7 text-slate-700">
              <span className="text-purple-600">if</span> (arr[j] &lt; pivot) &#123;
            </div>
            <div className="pl-10 text-emerald-600">
              i++; swap(&amp;arr[i], &amp;arr[j]);
            </div>
            <div className="pl-7 text-slate-700">&#125;</div>
            <div className="pl-3.5 text-slate-700">&#125;</div>
            <div className="pl-3.5 text-emerald-600">
              swap(&amp;arr[i + <span className="text-amber-600">1</span>], &amp;arr[high]);
            </div>
            <div className="pl-3.5 text-slate-700">
              <span className="text-purple-600">return</span> (i + <span className="text-amber-600">1</span>);
            </div>
            <div>&#125;</div>
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 mt-2.5 px-1">
            <span>Stack Frame: 0x7ffe42</span>
            <span className="text-cyan-600">Complexity: O(n log n)</span>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════ */}
        {/* ── BACKGROUND WIDGET 3: LINKED LIST POINTERS (BOTTOM-LEFT) ── */}
        {/* ═════════════════════════════════════════════════════════ */}
        <div
          className="animate-float-reverse pointer-events-none absolute bottom-6 left-6 hidden lg:block w-[410px] rounded-2xl border border-indigo-500/30 bg-panel/85 backdrop-blur-md p-4 shadow-2xl text-slate-800 z-0"
          style={{
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center justify-between border-b border-indigo-500/20 pb-2 mb-2.5">
            <span className="text-[11px] font-mono font-bold tracking-wider text-indigo-600 flex items-center gap-1.5 uppercase">
              <Cpu className="h-3.5 w-3.5" />
              Singly Linked List Nodes &amp; Pointers
            </span>
            <span className="text-[10px] font-mono text-slate-600">heap: malloc()</span>
          </div>

          {/* Node chain graphic */}
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            {[10, 25, 42, 88].map((val, idx) => (
              <React.Fragment key={idx}>
                <div
                  className={`flex items-center rounded-xl border p-1.5 font-mono text-xs transition-all duration-300 ${
                    activeNode === idx
                      ? 'border-indigo-600 bg-indigo-500/20 text-indigo-800 shadow-sm'
                      : 'border-slate-200 bg-inset text-slate-700'
                  }`}
                >
                  <span className="px-2 font-bold text-slate-900">{val}</span>
                  <span className="border-l border-slate-300 pl-1.5 pr-1 text-[10px] text-indigo-600">●next</span>
                </div>
                {idx < 3 ? (
                  <span className="text-cyan-600 font-bold text-xs">➔</span>
                ) : (
                  <span className="text-[10px] font-mono text-rose-600 border border-rose-500/30 bg-rose-50/40 px-1.5 py-0.5 rounded">
                    NULL
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="mt-2.5 rounded-lg border border-slate-200 bg-inset px-2.5 py-1.5 font-mono text-[10.5px] text-slate-600 flex items-center justify-between">
            <span>struct Node *head = malloc(sizeof(Node));</span>
            <span className="text-emerald-600">head-&gt;data = 10;</span>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════ */}
        {/* ── BACKGROUND WIDGET 4: XOR VALUE SWAP TRICK (BOTTOM-RIGHT) ── */}
        {/* ═════════════════════════════════════════════════════════ */}
        <div
          className="animate-float-slow pointer-events-none absolute bottom-6 right-6 hidden lg:block w-[360px] rounded-2xl border border-amber-500/30 bg-panel/85 backdrop-blur-md p-4 shadow-2xl text-slate-800 z-0"
          style={{
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center justify-between border-b border-amber-500/20 pb-2 mb-2.5">
            <span className="text-[11px] font-mono font-bold tracking-wider text-amber-600 flex items-center gap-1.5 uppercase">
              <Binary className="h-3.5 w-3.5" />
              Bitwise XOR Swap (Zero Temp Memory)
            </span>
            <span className="text-[10px] font-mono text-emerald-600">O(1) Aux Space</span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-inset p-2.5 font-mono text-[11px] leading-relaxed space-y-1">
            <div className="text-slate-600">
              <span className="text-cyan-700">int</span> x = <span className="text-amber-600">15</span>, y = <span className="text-amber-600">27</span>;
            </div>
            <div className="text-emerald-600 pl-2">x = x ^ y; <span className="text-slate-400">// Step 1: XOR combo</span></div>
            <div className="text-cyan-600 pl-2">y = x ^ y; <span className="text-slate-400">// Step 2: y gets original x</span></div>
            <div className="text-indigo-600 pl-2">x = x ^ y; <span className="text-slate-400">// Step 3: x gets original y</span></div>
            <div className="text-[10.5px] text-slate-600 pt-1 border-t border-slate-200/80 flex items-center justify-between">
              <span>Result: x == 27, y == 15</span>
              <span className="text-emerald-600 font-bold">✓ Swapped</span>
            </div>
          </div>
        </div>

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
          <div className="flex items-center justify-center gap-3 mt-4 text-[10px] font-mono text-slate-500">
            <span>Portal By VVS</span>
            <span>&bull;</span>
            <span className="text-emerald-600">C, Java and Python</span>
          </div>
        </div>
      </div>
    </>
  );
}
