'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase, getCurrentSession, updateLocalSession } from '@/lib/supabase';
import { getStudentAssignment, isTaskAssignedToStudent } from '@/lib/task-assignment';
import { 
  Award, CheckCircle, Clock, XCircle, Code, HelpCircle, Server, 
  BookOpen, ChevronRight, BarChart3, Star, RefreshCw, Key, ShieldAlert 
} from 'lucide-react';
import WinterBackground from '@/components/winter-background';
import SaiCharacter from '@/components/sai-character';
import SaiWelcome from '@/components/sai-welcome';
import { taskHeadline, taskJoke } from '@/lib/sai-lines';

const units = [1, 2, 3, 4, 5];

export default function StudentDashboard() {
  const router = useRouter();
  
  // Auth state
  const [profile, setProfile] = useState<any>(null);
  
  // First login password reset states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passError, setPassError] = useState('');

  // App data states
  const [tasks, setTasks] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  // Sai greets the student once per login
  const [showSai, setShowSai] = useState(false);
  const [saiJoke, setSaiJoke] = useState('');
  const todayRef = useRef<HTMLDivElement>(null);

  // Stats
  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    failed: 0,
    rate: 0,
    quizScore: 0,
    codingScore: 0
  });

  const fetchData = async (userProfile: any) => {
    try {
      setLoading(true);

      // Fetch fresh profile from database to get latest quiz and program grades
      const { data: dbProfile, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userProfile.id)
        .single();
      
      if (!profileErr && dbProfile) {
        setProfile(dbProfile);
      }

      // Fetch Tasks
      const { data: dbTasks, error: tasksError } = await supabase
        .from('tasks')
        .select('*')
        .order('unit_number', { ascending: true })
        .order('title', { ascending: true });

      if (tasksError) throw tasksError;

      // Filter tasks by the student's Year of Study and Section (1st Year CAI/CSD, 2nd Year, 3rd Year)
      const yearTasks = (dbTasks || []).filter(t => isTaskAssignedToStudent(t, userProfile));
      setTasks(yearTasks);

      // Fetch Submissions for this student (excluding runs)
      const { data: dbSubmissions, error: subError } = await supabase
        .from('submissions')
        .select('*')
        .eq('student_id', userProfile.id)
        .eq('is_run', false);

      if (subError) throw subError;
      setSubmissions(dbSubmissions || []);

      // Compute statistics for the filtered year tasks
      if (yearTasks.length > 0) {
        const total = yearTasks.length;
        const activeTaskIds = yearTasks.map(t => t.id);
        const filteredSubs = (dbSubmissions || []).filter(s => activeTaskIds.includes(s.task_id));
        
        // Find highest score submission per task
        const bestSubmissions: { [key: string]: any } = {};
        filteredSubs.forEach(sub => {
          if (!bestSubmissions[sub.task_id] || sub.status === 'passed') {
            bestSubmissions[sub.task_id] = sub;
          }
        });

        const completed = Object.values(bestSubmissions).filter((s: any) => s.status === 'passed').length;
        const failed = Object.values(bestSubmissions).filter((s: any) => s.status === 'failed').length;
        const rate = Math.round((completed / total) * 100);

        const now = new Date();

        // Calculate Quiz Score
        const scheduledQuizzes = yearTasks.filter(t => {
          if (t.type !== 'quiz') return false;
          return !t.start_time || new Date(t.start_time) <= now;
        });
        const attemptedQuizzes = scheduledQuizzes.filter(t => !!bestSubmissions[t.id]);
        const attemptedQuizCount = attemptedQuizzes.length;
        const missedQuizCount = scheduledQuizzes.length - attemptedQuizCount;

        let calculatedQuizScore = 0;
        if (attemptedQuizCount > 0) {
          const totalQuizScoreSum = attemptedQuizzes.reduce((sum, t) => sum + (bestSubmissions[t.id].score || 0), 0);
          const averageQuizPercent = totalQuizScoreSum / attemptedQuizCount;
          calculatedQuizScore = Math.max(0, (averageQuizPercent / 10) - missedQuizCount);
        }

        // Calculate Coding Score
        const scheduledCoding = yearTasks.filter(t => {
          if (t.type !== 'coding') return false;
          return !t.start_time || new Date(t.start_time) <= now;
        });
        const attemptedCoding = scheduledCoding.filter(t => !!bestSubmissions[t.id]);
        const attemptedCodingCount = attemptedCoding.length;

        let calculatedCodingScore = 0;
        if (attemptedCodingCount > 0) {
          const totalCodingScoreSum = attemptedCoding.reduce((sum, t) => sum + (bestSubmissions[t.id].score || 0), 0);
          const averageCodingPercent = totalCodingScoreSum / attemptedCodingCount;
          calculatedCodingScore = averageCodingPercent / 10;
        }

        // Merge with database profile score (handles wiped tasks)
        const finalQuizScore = Math.max(Number(dbProfile?.overall_quiz_score || 0), calculatedQuizScore);
        const finalCodingScore = Math.max(Number(dbProfile?.overall_coding_score || 0), calculatedCodingScore);

        setStats({ 
          total, 
          completed, 
          failed, 
          rate,
          quizScore: finalQuizScore,
          codingScore: finalCodingScore
        });
      } else {
        setStats({ 
          total: 0, 
          completed: 0, 
          failed: 0, 
          rate: 0,
          quizScore: Number(dbProfile?.overall_quiz_score || 0),
          codingScore: Number(dbProfile?.overall_coding_score || 0)
        });
      }

      setLoaded(true);
    } catch (err: any) {
      console.error('Error fetching dashboard data:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const session = getCurrentSession();
    if (!session) {
      router.push('/login');
      return;
    }

    if (session.role === 'faculty') {
      router.push('/admin');
      return;
    }

    setProfile(session);
    setShowSai(sessionStorage.getItem('sai_greeted') !== session.id);
    fetchData(session);
  }, [router]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');

    if (newPassword.length < 5) {
      setPassError('Password must be at least 5 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError('Passwords do not match.');
      return;
    }

    setChangingPassword(true);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          password: newPassword,
          first_login: false
        })
        .eq('id', profile.id);

      if (error) throw error;

      const updatedProfile = { ...profile, first_login: false, password: newPassword };
      updateLocalSession(updatedProfile);
      setProfile(updatedProfile);
    } catch (err: any) {
      setPassError(err.message || 'Failed to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const getTaskStatus = (taskId: string) => {
    const taskSubs = submissions.filter(s => s.task_id === taskId);
    if (taskSubs.length === 0) return 'unattempted';
    
    if (taskSubs.some(s => s.status === 'passed')) return 'passed';
    if (taskSubs.some(s => s.status === 'pending')) return 'pending';
    return 'failed';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'passed':
        return <CheckCircle className="h-5 w-5 text-emerald-600" />;
      case 'failed':
        return <XCircle className="h-5 w-5 text-rose-600" />;
      case 'pending':
        return <Clock className="h-5 w-5 text-amber-600" />;
      default:
        return <HelpCircle className="h-5 w-5 text-slate-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'passed':
        return <span className="inline-flex items-center gap-1 rounded-full bg-green-100/50 px-2.5 py-0.5 text-xs font-semibold text-green-700 border border-green-500/40">Passed</span>;
      case 'failed':
        return <span className="inline-flex items-center gap-1 rounded-full bg-rose-100/50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 border border-rose-500/40">Failed</span>;
      case 'pending':
        return <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-500/40">Pending Review</span>;
      default:
        return <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 border border-slate-400/40">Unattempted</span>;
    }
  };

  const getTaskTypeBadge = (type: string) => {
    switch (type) {
      case 'quiz':
        return <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100/50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-500/30"><HelpCircle className="h-3 w-3" /> Quiz</span>;
      case 'coding':
        return <span className="inline-flex items-center gap-1 rounded-full bg-green-100/50 px-2.5 py-0.5 text-xs font-semibold text-green-700 border border-green-500/30"><Code className="h-3 w-3" /> Code Sandbox</span>;
      case 'cloud_lab':
        return <span className="inline-flex items-center gap-1 rounded-full bg-pink-100/50 px-2.5 py-0.5 text-xs font-semibold text-pink-700 border border-pink-500/30"><Server className="h-3 w-3" /> Cloud Lab</span>;
      default:
        return null;
    }
  };

  const getUnitName = (num: number) => {
    switch (num) {
      case 1: return 'Unit I: JDBC and Database Connectivity';
      case 2: return 'Unit II: J2EE Servlets & HTTP Protocol';
      case 3: return 'Unit III: JSP, Directives & Scripting Elements';
      case 4: return 'Unit IV: JSTL & MVC Architecture';
      case 5: return 'Unit V: Spring Framework Core & Aspect Oriented Programming (AOP)';
      default: return `Unit ${num}`;
    }
  };

  // Filter for active scheduled mandatory tasks (start_time <= now <= end_time)
  const getActiveMandatoryTasks = () => {
    const now = new Date();
    return tasks.filter(t => {
      if (!t.start_time || !t.end_time) return false;
      const start = new Date(t.start_time);
      const end = new Date(t.end_time);
      return now >= start && now <= end;
    });
  };

  // ─── Loading State ───────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="fixed inset-0 bg-ground flex items-center justify-center z-50">
        <div className="text-center space-y-6">
          {/* Terminal window chrome */}
          <div className="w-80 bg-panel border border-line/70 rounded-2xl overflow-hidden shadow-md">
            <div className="flex items-center gap-2 px-4 py-3 bg-inset border-b border-line/50">
              <div className="h-3 w-3 rounded-full bg-rose-500/80" />
              <div className="h-3 w-3 rounded-full bg-amber-500/80" />
              <div className="h-3 w-3 rounded-full bg-aurora/80" />
              <span className="ml-2 text-[11px] text-slate-500 font-mono">terminal — bash</span>
            </div>
            <div className="p-5 font-mono text-sm text-left space-y-2">
              <p className="text-slate-500 text-xs"># C &amp; DS Practice Portal v2.0</p>
              <div className="flex items-center gap-2">
                <span className="text-aurora">$</span>
                <span className="text-slate-700">&gt; Loading your workspace</span>
                <span className="inline-block w-2 h-4 bg-aurora animate-[blink_1s_ease-in-out_infinite]" />
              </div>
              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <span className="text-aurora animate-pulse">●</span>
                <span>Connecting to database...</span>
              </div>
              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <span className="text-ice animate-pulse" style={{ animationDelay: '0.3s' }}>●</span>
                <span>Fetching task assignments...</span>
              </div>
            </div>
          </div>
          <p className="text-aurora text-xs font-mono tracking-widest animate-pulse">INITIALIZING...</p>
        </div>
        <style>{`
          @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
          @keyframes glow-pulse { 0%,100%{box-shadow:0 0 8px color-mix(in srgb, var(--aurora) 30%, transparent)} 50%{box-shadow:0 0 24px color-mix(in srgb, var(--aurora) 70%, transparent)} }
          @keyframes float { 0%,100%{transform:translateY(0px)} 50%{transform:translateY(-6px)} }
          @keyframes neon-flicker { 0%,19%,21%,23%,25%,54%,56%,100%{opacity:1} 20%,24%,55%{opacity:0.4} }
        `}</style>
      </div>
    );
  }

  // ─── First-Login Password Modal ──────────────────────────────────────────────
  if (profile?.first_login) {
    return (
      <div className="fixed inset-0 z-50 bg-ground/98 backdrop-blur-sm flex items-center justify-center p-4">
        {/* Background glow orbs */}

        <div className="w-full max-w-md bg-panel/95 rounded-2xl border border-line/60 backdrop-blur-xl shadow-md relative overflow-hidden">
          {/* Neon top border accent */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-aurora/60 to-transparent" />
          {/* Background orbs inside modal */}

          <div className="relative p-8 space-y-6">
            {/* Header */}
            <div className="flex flex-col items-center text-center">
              <div
                className="h-16 w-16 rounded-2xl bg-inset border border-aurora/30 flex items-center justify-center text-aurora mb-5 shadow-lg"
                style={{ boxShadow: 'var(--shadow)' }}
              >
                <Key className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Secure Your Account</h2>
              <p className="text-sm text-slate-600 leading-relaxed mt-2 max-w-[300px]">
                First login detected. Set a new password to access your C &amp; DS workspace.
              </p>
              <div className="mt-3 font-mono text-xs text-aurora flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-aurora animate-pulse" />
                <span>&gt; security_protocol: active</span>
              </div>
            </div>

            {/* Error */}
            {passError && (
              <div className="rounded-xl bg-rose-100/30 border border-rose-500/40 p-4 text-sm text-rose-700 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{passError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
                  <span className="text-aurora">$</span> new_password
                </label>
                <input
                  type="password"
                  required
                  placeholder="At least 5 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-line/80 bg-ground/80 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-aurora/25 focus:border-aurora/50 transition-all font-mono"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
                  <span className="text-aurora">$</span> confirm_password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Re-type password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-line/80 bg-ground/80 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-aurora/25 focus:border-aurora/50 transition-all font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={changingPassword}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-ground transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                style={{
                  background: changingPassword
                    ? 'color-mix(in srgb, var(--aurora) 40%, transparent)'
                    : 'var(--primary)',
                  boxShadow: changingPassword ? 'none' : '0 0 20px color-mix(in srgb, var(--aurora) 30%, transparent)',
                }}
              >
                {changingPassword ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Encrypting...
                  </>
                ) : (
                  'Confirm & Enter Lab →'
                )}
              </button>
            </form>
          </div>
        </div>

        <style>{`
          @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
          @keyframes glow-pulse { 0%,100%{box-shadow:0 0 8px color-mix(in srgb, var(--aurora) 30%, transparent)} 50%{box-shadow:0 0 24px color-mix(in srgb, var(--aurora) 70%, transparent)} }
          @keyframes float { 0%,100%{transform:translateY(0px)} 50%{transform:translateY(-6px)} }
        `}</style>
      </div>
    );
  }

  const activeMandatory = getActiveMandatoryTasks();
  const todoToday = activeMandatory.filter(t => ['unattempted', 'failed'].includes(getTaskStatus(t.id)));
  const today = { total: activeMandatory.length, left: todoToday.length };
  const isFirstYear = profile?.roll_number?.toUpperCase().startsWith('26FE') || profile?.year === 1;
  const section = profile ? getStudentAssignment(profile).section : '';
  const firstName = profile?.full_name?.split(' ')[0] || profile?.full_name || 'Student';

  return (
    <div className="flex-1 w-full bg-ground min-h-screen relative isolate overflow-hidden">
      {showSai && loaded && (
        <SaiWelcome
          studentName={profile?.full_name}
          returning={submissions.length > 0}
          {...today}
          onCovered={() => {
            sessionStorage.setItem('sai_greeted', profile.id);
            todayRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
          }}
          onDone={() => setShowSai(false)}
        />
      )}

      {/* Falling snow */}
      <WinterBackground density={4} />
      <style>{`
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
        @keyframes glow-pulse {
          0%,100%{box-shadow:0 0 8px color-mix(in srgb, var(--aurora) 20%, transparent), 0 0 0px color-mix(in srgb, var(--aurora) 0%, transparent)}
          50%{box-shadow:0 0 24px color-mix(in srgb, var(--aurora) 50%, transparent), 0 0 48px color-mix(in srgb, var(--aurora) 10%, transparent)}
        }
        @keyframes float { 0%,100%{transform:translateY(0px)} 50%{transform:translateY(-8px)} }
        @keyframes scan-line {
          0%{transform:translateY(-100%)} 100%{transform:translateY(400%)}
        }
        @keyframes neon-border {
          0%,100%{border-color:color-mix(in srgb, var(--aurora) 20%, transparent)} 50%{border-color:color-mix(in srgb, var(--aurora) 50%, transparent)}
        }
        .cursor-blink { animation: blink 1s ease-in-out infinite; }
        `}</style>

      <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        {/* ── Hero Welcome Banner ─────────────────────────────────────────────── */}
        <div className="relative bg-panel border border-line/50 rounded-2xl overflow-hidden shadow-md">
          {/* Neon top accent line */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-aurora/50 to-transparent" />

          {/* Background glow orbs */}

          <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-0">
            {/* Left: Welcome info */}
            <div className="p-7 lg:p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-line/40">
              <div>
                {/* Status indicator */}
                <div className="flex items-center gap-2 mb-5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-aurora opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-aurora" />
                  </span>
                  <span className="text-xs font-mono text-aurora uppercase tracking-widest">Session Active</span>
                </div>

                {/* Terminal prompt line */}
                <div className="font-mono text-sm text-aurora mb-3 flex items-center gap-1">
                  <span className="text-slate-400">$</span>
                  <span>&gt; Welcome to C Programming Lab, <span className="text-aurora">{firstName}</span></span>
                  <span className="cursor-blink inline-block w-2 h-4 bg-aurora/80 ml-0.5" />
                </div>

                {/* Main greeting */}
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2 leading-tight">
                  Hello,{' '}
                  <span
                    className="text-indigo-600"
                  >
                    {profile?.full_name}
                  </span>
                  !
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
                  {isFirstYear
                    ? 'Master C Programming & Data Structures exercises scheduled by your faculty. Verify outputs inside the live compiler.'
                    : 'Master Java exercises scheduled by your faculty administrator. Verify outputs inside code environments.'}
                </p>
              </div>

              {/* Meta info strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-6 pt-5 border-t border-line/50 text-xs font-mono">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                  <span>Roll:</span>
                  <span className="text-slate-800 font-semibold">{profile?.roll_number || 'N/A'}</span>
                </div>
                <div className="h-3.5 w-px bg-line" />
                <div
                  className="text-aurora font-semibold"
                >
                  {isFirstYear
                    ? `1st Year (${section}) · C & DS`
                    : profile?.year === 2
                      ? `2nd Year (${profile?.section || 'A'}) · Java`
                      : '3rd Year · Advanced Java'}
                </div>
              </div>
            </div>

            {/* Right: Animated C code snippet */}
            <div className="p-7 lg:p-8 flex items-center justify-center">
              <div className="w-full max-w-xs">
                {/* Code window chrome */}
                <div className="bg-ground border border-line/60 rounded-xl overflow-hidden shadow-xl">
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-inset border-b border-line/50">
                    <div className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                    <div className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                    <div className="h-2.5 w-2.5 rounded-full bg-aurora/70" />
                    <span className="ml-2 text-[10px] text-slate-400 font-mono">linked_list.c</span>
                  </div>
                  <div className="p-4 font-mono text-xs leading-6 relative overflow-hidden">
                    {/* Scan line effect */}
                    <div
                      className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-aurora/3 to-transparent pointer-events-none"
                      style={{ animation: 'scan-line 4s linear infinite' }}
                    />
                    <div className="text-slate-400">{`// Data Structure`}</div>
                    <div><span className="text-violet-600">struct</span> <span className="text-ice">Node</span> <span className="text-slate-700">{'{'}</span></div>
                    <div className="pl-4">
                      <span className="text-violet-600">int</span>
                      <span className="text-slate-700"> data</span>
                      <span className="text-slate-500">;</span>
                    </div>
                    <div className="pl-4">
                      <span className="text-violet-600">struct</span>
                      <span className="text-ice"> Node</span>
                      <span className="text-aurora"> *next</span>
                      <span className="text-slate-500">;</span>
                    </div>
                    <div><span className="text-slate-700">{'}'}</span><span className="text-slate-500">;</span></div>
                    <div className="mt-2 text-slate-400">{`// malloc → link → traverse`}</div>
                    <div className="flex items-center">
                      <span className="text-slate-400">_</span>
                      <span className="cursor-blink inline-block w-1.5 h-3.5 bg-aurora ml-0.5" />
                    </div>
                  </div>
                </div>
                <p className="text-center text-[10px] text-slate-400 font-mono mt-2 tracking-wider">C PROGRAMMING · DATA STRUCTURES</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Stats Cards Row ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">

          {/* Passed */}
          <div
            className="group bg-panel border border-line/50 rounded-xl p-4 flex flex-col justify-between cursor-default transition-all duration-300 hover:border-aurora/40"
            style={{ transition: 'all 0.3s' }}
            onMouseEnter={e => (e.currentTarget.style.boxShadow = 'var(--shadow-md)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '')}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-mono">Passed</span>
              <div className="h-8 w-8 rounded-lg bg-aurora/10 border border-aurora/20 flex items-center justify-center">
                <CheckCircle className="h-4 w-4 text-aurora" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 mt-4">
              <span className="text-3xl font-extrabold text-aurora">{stats.completed}</span>
              <span className="text-sm text-slate-400 font-mono">/ {stats.total}</span>
            </div>
            <div className="mt-2 text-[10px] text-aurora font-mono tracking-wide">tasks_cleared</div>
          </div>

          {/* Failed */}
          <div
            className="group bg-panel border border-line/50 rounded-xl p-4 flex flex-col justify-between cursor-default transition-all duration-300 hover:border-rose-500/30"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = 'var(--shadow-md)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '')}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-mono">Failed</span>
              <div className="h-8 w-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                <XCircle className="h-4 w-4 text-rose-600" />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-extrabold text-rose-600">{stats.failed}</span>
            </div>
            <div className="mt-2 text-[10px] text-rose-600 font-mono tracking-wide">re_runs_allowed</div>
          </div>

          {/* Completion */}
          <div
            className="group bg-panel border border-line/50 rounded-xl p-4 flex flex-col justify-between cursor-default transition-all duration-300 hover:border-ice/40"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = 'var(--shadow-md)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '')}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-mono">Completion</span>
              <div className="h-8 w-8 rounded-lg bg-ice/10 border border-ice/20 flex items-center justify-center">
                <BarChart3 className="h-4 w-4 text-ice" />
              </div>
            </div>
            <div className="flex items-baseline gap-0.5 mt-4">
              <span className="text-3xl font-extrabold text-ice">{stats.rate}</span>
              <span className="text-lg font-bold text-ice">%</span>
            </div>
            {/* Neon progress bar */}
            <div className="w-full bg-inset rounded-full h-1.5 mt-3 overflow-hidden border border-line/40">
              <div
                className="h-1.5 rounded-full transition-all duration-700"
                style={{
                  width: `${stats.rate}%`,
                  background: 'linear-gradient(90deg, var(--ice), var(--aurora))',
                  boxShadow: 'var(--shadow)',
                }}
              />
            </div>
          </div>

          {/* Quiz Grade */}
          <div
            className="group bg-panel border border-line/50 rounded-xl p-4 flex flex-col justify-between cursor-default transition-all duration-300 hover:border-amber-500/30"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = 'var(--shadow-md)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '')}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-mono">Quiz Grade</span>
              <div className="h-8 w-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                <Award className="h-4 w-4 text-amber-600" />
              </div>
            </div>
            <div className="flex items-baseline gap-1 mt-4">
              <span className="text-3xl font-extrabold text-amber-600">{stats.quizScore.toFixed(1)}</span>
              <span className="text-sm text-slate-400 font-mono">/ 10</span>
            </div>
            <div className="mt-2 text-[10px] text-amber-600 font-mono tracking-wide">avg_−_penalty</div>
          </div>

          {/* Coding Grade */}
          <div
            className="group bg-panel border border-line/50 rounded-xl p-4 flex flex-col justify-between cursor-default transition-all duration-300 hover:border-violet-500/30"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = 'var(--shadow-md)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '')}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-mono">Coding Grade</span>
              <div className="h-8 w-8 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
                <Code className="h-4 w-4 text-violet-600" />
              </div>
            </div>
            <div className="flex items-baseline gap-1 mt-4">
              <span className="text-3xl font-extrabold text-violet-600">{stats.codingScore.toFixed(1)}</span>
              <span className="text-sm text-slate-400 font-mono">/ 10</span>
            </div>
            <div className="mt-2 text-[10px] text-violet-600 font-mono tracking-wide">program_avg</div>
          </div>
        </div>

        {/* ── Sai's reminder ──────────────────────────────────────────────────── */}
        {loaded && (
          <div ref={todayRef} className="flex items-end gap-4 scroll-mt-24 !mb-0">
            <button
              type="button"
              onClick={() => setSaiJoke(taskJoke(today))}
              title="Say hi to Sai"
              className="shrink-0 cursor-pointer rounded-xl"
            >
              <SaiCharacter mood={today.total > 0 && today.left === 0 ? 'cheer' : 'wave'} className="h-28 w-auto" />
            </button>
            <div className="mb-5 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl rounded-bl-none border border-line/50 bg-panel px-5 py-3 shadow-sm">
              <div aria-live="polite">
                <p className="text-sm font-bold text-slate-900">{taskHeadline(today)}</p>
                {saiJoke && <p className="mt-0.5 text-sm text-slate-600">{saiJoke}</p>}
              </div>
              {todoToday.length > 0 && (
                <Link href={`/practice/${todoToday[0].id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover">
                  Start {todoToday[0].title} <ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* ── Today's Mandatory Tasks ─────────────────────────────────────────── */}
        <div className="relative bg-panel border border-line/50 rounded-2xl overflow-hidden shadow-md">
          {/* Neon top accent */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-aurora/30 to-transparent" />
          {/* Background glow */}

          <div className="relative p-6">
            {/* Section header */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <div
                className="h-10 w-10 rounded-xl bg-aurora/10 border border-aurora/25 flex items-center justify-center"
                style={{ boxShadow: 'var(--shadow)' }}
              >
                <Star className="h-5 w-5 text-aurora" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900">Today&apos;s Mandatory Tasks</h3>
                <p className="text-xs text-slate-500 font-mono">&gt; Active scheduled exercises you need to complete</p>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2 bg-aurora/8 border border-aurora/20 rounded-full px-3 py-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-aurora opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-aurora" />
                </span>
                <span className="text-xs font-semibold text-aurora font-mono">{activeMandatory.length} Active</span>
              </div>
            </div>

            {/* Task grid or empty state */}
            {activeMandatory.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeMandatory.map(task => {
                  const status = getTaskStatus(task.id);
                  const isPassed = status === 'passed';
                  const endFormatted = new Date(task.end_time).toLocaleString([], {
                    hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric'
                  });

                  return (
                    <Link
                      key={task.id}
                      href={`/practice/${task.id}`}
                      className={`group relative p-5 rounded-xl border transition-all duration-300 flex flex-col justify-between gap-4 cursor-pointer hover:scale-[1.01] overflow-hidden ${
                        isPassed
                          ? 'border-green-500/40 bg-green-100/10'
                          : 'border-line/60 bg-ground/60 hover:border-aurora/30'
                      }`}
                      style={isPassed
                        ? { boxShadow: 'var(--shadow)' }
                        : undefined
                      }
                      onMouseEnter={e => {
                        if (!isPassed) (e.currentTarget as HTMLElement).style.boxShadow = 'var(--shadow-md)';
                      }}
                      onMouseLeave={e => {
                        if (!isPassed) (e.currentTarget as HTMLElement).style.boxShadow = '';
                      }}
                    >
                      {/* Passed glow accent */}
                      {isPassed && (
                        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-green-600/40 to-transparent" />
                      )}

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          {getTaskTypeBadge(task.type)}
                          {getStatusBadge(status)}
                        </div>
                        <h4
                          className={`text-sm sm:text-base font-bold leading-snug transition-colors ${
                            isPassed ? 'text-green-700' : 'text-slate-900 group-hover:text-aurora'
                          }`}
                        >
                          {task.title}
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{task.description}</p>
                      </div>

                      <div className="flex items-center justify-between border-t border-line/40 pt-3 mt-1 text-[11px]">
                        <span className="text-slate-400 flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3 text-slate-400" />
                          Until: <strong className="text-slate-600 font-semibold ml-1">{endFormatted}</strong>
                        </span>
                        <span
                          className={`font-bold uppercase tracking-wider text-xs flex items-center gap-1 font-mono transition-all ${
                            isPassed
                              ? 'text-green-600'
                              : 'text-aurora group-hover:text-aurora group-hover:gap-1.5'
                          }`}
                        >
                          {isPassed ? (
                            <>
                              <CheckCircle className="h-3.5 w-3.5" />
                              Completed
                            </>
                          ) : (
                            <>
                              Practice Now
                              <ChevronRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              /* Empty state */
              <div className="text-center py-12 space-y-4">
                <div
                  className="h-16 w-16 rounded-2xl bg-ground border border-line/60 flex items-center justify-center mx-auto"
                  style={{ animation: 'float 4s ease-in-out infinite' }}
                >
                  <CheckCircle className="h-7 w-7 text-aurora" />
                </div>
                <div className="font-mono text-sm text-slate-500 flex items-center justify-center gap-1">
                  <span className="text-aurora">$</span>
                  <span>&gt; No active tasks scheduled. Stand by</span>
                  <span className="cursor-blink inline-block w-1.5 h-4 bg-aurora/50 ml-0.5" />
                </div>
                <p className="text-xs max-w-sm mx-auto text-slate-400 leading-relaxed">
                  No mandatory exercises active at the moment. Your faculty will schedule tasks soon.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
