'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, getCurrentSession } from '@/lib/supabase';
import { LANGUAGE_INFO, type Language } from '@/lib/language';
import { joinFeedback, splitFeedback } from '@/lib/submission-output';
import ProgramRuns from '@/components/program-runs';
import { fetchAll } from '@/lib/fetch-all';
import { getAnswer, withAnswerKeys, withUniqueIds } from '@/lib/quiz';
import AllTasksProgress from '@/components/all-tasks-progress';
import { getStudentAssignment, isInSection, isTaskAssignedToStudent, isTaskForSection } from '@/lib/task-assignment';
import { 
  Users, ClipboardList, TrendingUp, AlertTriangle, Download, 
  Search, Filter, Edit, CheckCircle, Clock, XCircle, RefreshCw, 
  Send, Plus, Trash, BookOpen, Key, Check, PlusCircle, LayoutGrid, BarChart2, CheckCircle2,
  Sparkles, Bot, MessageSquare, Database
} from 'lucide-react';
import WinterBackground from '@/components/winter-background';

export default function TeacherAdminDashboard() {
  const router = useRouter();

  // Navigation state
  const [activeTab, setActiveTab] = useState<'overview' | 'students' | 'tasks' | 'monitor' | 'ai_copilot'>('overview');

  // Faculty AI Copilot states
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<any[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: '👋 **Welcome, Professor!** I am your **VVS Faculty AI Copilot** connected directly to your live classroom database.\n\nAsk me anything in plain English, for example:\n• *"Which students haven\'t submitted any tasks yet?"*\n• *"Compare average scores of CAI vs CSD sections"*\n• *"Which tasks have the highest failure rates?"*\n• *"Give me an executive summary of class performance"*\n\nClick any prompt chip below or type your custom query!',
      timestamp: 'Just now'
    }
  ]);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);

  // Database lists
  const [students, setStudents] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);

  // Filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  
  // Year & Section filtration
  const [rosterYearFilter, setRosterYearFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [rosterSectionFilter, setRosterSectionFilter] = useState<string>('all');
  const [monitorYearFilter, setMonitorYearFilter] = useState<'1' | '2' | '3'>('1');
  const [monitorSectionFilter, setMonitorSectionFilter] = useState<string>('All');

  // Progress Monitoring tab states
  const [selectedMonitorTaskId, setSelectedMonitorTaskId] = useState<string>('');
  const [monitorCompleted, setMonitorCompleted] = useState<any[]>([]);
  const [monitorPending, setMonitorPending] = useState<any[]>([]);
  const [monitorUncompleted, setMonitorUncompleted] = useState<any[]>([]);
  const [monitorStats, setMonitorStats] = useState({ total: 0, completed: 0, attempted: 0, uncompleted: 0, rate: 0 });

  // Manual review modal states
  const [selectedSub, setSelectedSub] = useState<any>(null);
  const [reviewMarks, setReviewMarks] = useState(100);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Student CRUD Modal states
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [studentName, setStudentName] = useState('');
  const [studentRoll, setStudentRoll] = useState('');
  const [studentPassword, setStudentPassword] = useState('student123'); // Default temp pass
  const [studentYear, setStudentYear] = useState<number>(3); // 2nd or 3rd year
  const [studentSection, setStudentSection] = useState<string>('A'); // Section A or B (only for 2nd year)
  const [savingStudent, setSavingStudent] = useState(false);

  // Task CRUD Modal states
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskUnit, setTaskUnit] = useState(1);
  const [taskType, setTaskType] = useState<'quiz' | 'coding' | 'cloud_lab'>('quiz');
  const [taskStarter, setTaskStarter] = useState('');
  const [taskExpected, setTaskExpected] = useState('');
  const [taskCloudUrl, setTaskCloudUrl] = useState('');
  const [taskYear, setTaskYear] = useState<number>(3); // Target year: 1, 2, or 3
  const [taskSection, setTaskSection] = useState<string>('All'); // Target section: A, B, or All (for 2nd year), CAI/CSD for 1st
  const [taskLanguage, setTaskLanguage] = useState<Language>('c');
  
  // Timings
  const [taskStartTime, setTaskStartTime] = useState('');
  const [taskEndTime, setTaskEndTime] = useState('');
  
  // Quiz dynamic building states
  const [quizQuestions, setQuizQuestions] = useState<any[]>([
    { id: 'q1', question: '', options: ['', '', '', ''], correctOption: 0 }
  ]);
  
  // Multiple test cases manager
  const [codingTestCases, setCodingTestCases] = useState<any[]>([
    { input: '', expected: '', isHidden: false }
  ]);

  const [savingTask, setSavingTask] = useState(false);

  // Statistics
  const [stats, setStats] = useState({
    activeStudents: 0,
    totalSubmissions: 0,
    completionRate: 0,
    pendingReviews: 0,
    verifiedSubmissions: 0,
    totalCodingSubmissions: 0,
    inReviewProgress: 100
  });

  const [unitBottlenecks, setUnitBottlenecks] = useState<any[]>([]);
  const [loadError, setLoadError] = useState('');
  const [monitorView, setMonitorView] = useState<'all' | 'one'>('all');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<any[]>([]);
  const latestFetch = React.useRef(0);

  // Quiz answers are loaded only for the quiz being viewed
  const monitoredQuizId = tasks.find(t => t.id === selectedMonitorTaskId && t.type === 'quiz')?.id;
  useEffect(() => {
    if (!monitoredQuizId) return;
    let cancelled = false;
    fetchAll(() => supabase
      .from('submissions')
      .select('id, task_id, submitted_content')
      .eq('task_id', monitoredQuizId)
      .or('is_run.is.null,is_run.eq.false')
      .order('id'))
      .then(rows => { if (!cancelled) setQuizAnswers(rows); })
      .catch(err => console.error('Could not load quiz answers:', err.message));
    return () => { cancelled = true; };
  }, [monitoredQuizId, submissions]);

  // Compute incorrect selections and answers metrics for each quiz question
  const quizAnalytics = React.useMemo(() => {
    if (!selectedMonitorTaskId) return null;
    const currentTask = tasks.find(t => t.id === selectedMonitorTaskId);
    if (!currentTask || currentTask.type !== 'quiz') return null;

    const questions = withAnswerKeys(currentTask.metadata?.questions);
    const taskSubs = quizAnswers.filter(s => s.task_id === selectedMonitorTaskId);

    // Parse submitted_content for each submission
    const parsedSubmissions = taskSubs.map(sub => {
      try {
        return JSON.parse(sub.submitted_content || '{}');
      } catch (e) {
        return {};
      }
    });

    return questions.map((q: any) => {
      const optionCounts = [0, 0, 0, 0];
      let totalAnswers = 0;

      parsedSubmissions.forEach(answers => {
        const selected = getAnswer(answers, q);
        if (selected !== undefined && selected >= 0 && selected < 4) {
          optionCounts[selected]++;
          totalAnswers++;
        }
      });

      const correctCount = optionCounts[Number(q.correctOption)] || 0;
      const incorrectCount = totalAnswers - correctCount;
      const correctPercent = totalAnswers > 0 ? Math.round((correctCount / totalAnswers) * 100) : 0;

      return {
        questionId: q.key,
        questionText: q.question,
        options: q.options || [],
        correctOption: q.correctOption,
        optionCounts,
        totalAnswers,
        correctCount,
        incorrectCount,
        correctPercent
      };
    });
  }, [selectedMonitorTaskId, tasks, quizAnswers]);

  // Helper to format ISO to datetime-local value (YYYY-MM-DDTHH:MM)
  const formatIsoToDatetimeLocal = (isoString: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const tzoffset = date.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(date.getTime() - tzoffset)).toISOString().slice(0, 16);
    return localISOTime;
  };

  const fetchAdminData = async () => {
    const fetchId = ++latestFetch.current;
    try {
      setLoading(true);

      // Every list is read completely. Practice runs and program code are left out
      // here: runs would crowd out real submissions, and code is loaded on review.
      const [dbProfiles, dbTasks, dbSubmissions] = await Promise.all([
        fetchAll(() => supabase.from('profiles').select('*').order('full_name').order('id')),
        fetchAll(() => supabase.from('tasks').select('*').order('unit_number').order('id')),
        fetchAll(() => supabase
          .from('submissions')
          .select('id, student_id, task_id, status, score, is_verified, is_review, submitted_at')
          .or('is_run.is.null,is_run.eq.false')
          .order('submitted_at', { ascending: false })
          .order('id')),
      ]);
      if (fetchId !== latestFetch.current) return; // a newer refresh has started

      const studentProfiles = dbProfiles.filter(p => p.role === 'student');
      setStudents(studentProfiles);
      setTasks(dbTasks);

      const profileById = new Map(dbProfiles.map(p => [p.id, p]));
      const taskById = new Map(dbTasks.map(t => [t.id, t]));
      const submissionsOnly = dbSubmissions.map(s => ({
        ...s, profiles: profileById.get(s.student_id), tasks: taskById.get(s.task_id)
      }));
      setSubmissions(submissionsOnly);

      // Calculate Stats
      const activeStudents = studentProfiles.length;
      const totalSubmissions = submissionsOnly.length;
      const pendingReviews = submissionsOnly.filter(s => s.status === 'pending').length;

      // Each student counts once per assigned task, however often they submitted
      const passed = new Set(submissionsOnly.filter(s => s.status === 'passed').map(s => `${s.student_id}:${s.task_id}`));
      let assignedCount = 0;
      let passedCount = 0;
      studentProfiles.forEach(student => dbTasks.forEach(task => {
        if (!isTaskAssignedToStudent(task, student)) return;
        assignedCount++;
        if (passed.has(`${student.id}:${task.id}`)) passedCount++;
      }));
      const completionRate = assignedCount > 0 ? Math.round((passedCount / assignedCount) * 100) : 0;

      // Verification stats (for coding tasks)
      const codingSubmissions = submissionsOnly.filter(s => s.tasks && s.tasks.type === 'coding');
      const totalCodingSubmissions = codingSubmissions.length;
      const verifiedSubmissions = codingSubmissions.filter(s => s.is_verified).length;
      const inReviewProgress = totalCodingSubmissions > 0 
        ? Math.round((verifiedSubmissions / totalCodingSubmissions) * 100)
        : 100;

      setStats({
        activeStudents,
        totalSubmissions,
        completionRate: isNaN(completionRate) ? 0 : completionRate,
        pendingReviews,
        verifiedSubmissions,
        totalCodingSubmissions,
        inReviewProgress
      });

      // Calculate Unit Bottlenecks
      const unitStats = [1, 2, 3, 4, 5].map(unitNum => {
        const unitTasks = (dbTasks || []).filter(t => t.unit_number === unitNum);
        const unitTaskIds = unitTasks.map(t => t.id);
        const unitSubs = submissionsOnly.filter(s => unitTaskIds.includes(s.task_id));
        
        const total = unitSubs.length;
        const failed = unitSubs.filter(s => s.status === 'failed').length;
        const failRate = total > 0 ? Math.round((failed / total) * 100) : 0;

        return {
          unit: unitNum,
          name: `Unit ${unitNum}`,
          failRate,
          totalSubmissions: total,
          failedCount: failed
        };
      });
      setUnitBottlenecks(unitStats);
      setLoadError('');
      setUpdatedAt(new Date());

    } catch (err: any) {
      console.error('Error fetching admin data:', err.message);
      if (fetchId === latestFetch.current) setLoadError(err.message || 'Unknown error');
    } finally {
      if (fetchId === latestFetch.current) setLoading(false);
    }
  };

  useEffect(() => {
    const session = getCurrentSession();
    if (!session) {
      router.push('/login');
      return;
    }

    if (session.role !== 'faculty') {
      alert('Access denied. Students cannot enter the admin console.');
      router.push('/dashboard');
      return;
    }

    setProfile(session);
    fetchAdminData();

    // Keep the panel up to date while it is open
    const refresh = () => { if (!document.hidden) fetchAdminData(); };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);

  // Set default monitor task whenever the filter year/section shifts or tasks change
  useEffect(() => {
    const targetYr = Number(monitorYearFilter);
    const yearTasks = tasks.filter(t => isTaskForSection(t, targetYr, monitorSectionFilter));

    if (yearTasks.length > 0) {
      const matches = yearTasks.some(t => t.id === selectedMonitorTaskId);
      if (!matches) {
        setSelectedMonitorTaskId(yearTasks[0].id);
      }
    } else {
      setSelectedMonitorTaskId('');
    }
  }, [monitorYearFilter, monitorSectionFilter, tasks, selectedMonitorTaskId]);

  // Compute live progress split for the selected task in the monitor tab
  useEffect(() => {
    if (!selectedMonitorTaskId || students.length === 0) {
      setMonitorCompleted([]);
      setMonitorPending([]);
      setMonitorUncompleted([]);
      setMonitorStats({ total: 0, completed: 0, attempted: 0, uncompleted: 0, rate: 0 });
      return;
    }

    const currentTask = tasks.find(t => t.id === selectedMonitorTaskId);
    if (!currentTask) return;

    // Best result per student: passed first, then waiting for review, then failed
    const rank: { [key: string]: number } = { passed: 2, pending: 1 };
    const bestStudentSubs: { [key: string]: any } = {};
    submissions.filter(s => s.task_id === selectedMonitorTaskId).forEach(sub => {
      const best = bestStudentSubs[sub.student_id];
      const diff = best ? (rank[sub.status] || 0) - (rank[best.status] || 0) || sub.score - best.score : 1;
      if (diff > 0) bestStudentSubs[sub.student_id] = sub;
    });

    // Everyone given this task in the chosen section, plus anyone else who submitted it
    const targetStudents = students.filter(s => isTaskAssignedToStudent(currentTask, s)
      ? isInSection(s, monitorSectionFilter)
      : !!bestStudentSubs[s.id]);

    const completed: any[] = [];
    const pending: any[] = [];
    const uncompleted: any[] = [];

    targetStudents.forEach(student => {
      const sub = bestStudentSubs[student.id];
      if (sub) {
        if (sub.status === 'passed') {
          completed.push({
            student,
            score: sub.score,
            submittedAt: sub.submitted_at
          });
        } else if (sub.status === 'pending') {
          pending.push({
            student,
            submission: sub,
            score: sub.score,
            submittedAt: sub.submitted_at
          });
        } else {
          uncompleted.push({
            student,
            status: 'failed',
            score: sub.score
          });
        }
      } else {
        uncompleted.push({
          student,
          status: 'unattempted',
          score: 0
        });
      }
    });

    const totalCount = targetStudents.length;
    const completedCount = completed.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const attemptedCount = completed.length + pending.length + uncompleted.filter(u => u.status === 'failed').length;

    setMonitorCompleted(completed);
    setMonitorPending(pending);
    setMonitorUncompleted(uncompleted);
    setMonitorStats({
      total: totalCount,
      completed: completedCount,
      attempted: attemptedCount,
      uncompleted: uncompleted.length,
      rate: completionRate
    });

  }, [selectedMonitorTaskId, students, submissions, tasks, monitorSectionFilter, monitorYearFilter]);

  // STUDENT CRUD HANDLERS
  const handleOpenStudentModal = (student: any = null) => {
    if (student) {
      setEditingStudent(student);
      setStudentName(student.full_name);
      setStudentRoll(student.roll_number || '');
      setStudentPassword(student.password);
      const isFirstYear = student.roll_number?.toUpperCase().startsWith('26FE') || student.year === 1;
      setStudentYear(isFirstYear ? 1 : (student.year || 3));
      const known = getStudentAssignment(student).section;
      const section = known === 'All' ? (isFirstYear ? 'CAI' : 'A') : known;
      setStudentSection(section);
    } else {
      setEditingStudent(null);
      setStudentName('');
      setStudentRoll('');
      setStudentPassword('student123');
      setStudentYear(1);
      setStudentSection('CAI');
    }
    setShowStudentModal(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStudent(true);

    try {
      const generatedEmail = `${studentRoll.trim().toLowerCase()}@portal.com`;
      const studentPayload: any = {
        full_name: studentName,
        roll_number: studentRoll.trim(),
        email: generatedEmail,
        password: studentPassword,
        role: 'student',
        year: studentYear === 1 ? null : studentYear,
        section: studentYear === 2 ? studentSection : null
      };

      if (editingStudent) {
        const { error } = await supabase
          .from('profiles')
          .update(studentPayload)
          .eq('id', editingStudent.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('profiles')
          .insert({
            ...studentPayload,
            first_login: true
          });

        if (error) throw error;
      }

      setShowStudentModal(false);
      fetchAdminData();
    } catch (err: any) {
      alert(`Error saving student: ${err.message}`);
    } finally {
      setSavingStudent(false);
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (window.confirm('Are you sure you want to remove this student account? All submissions associated will be deleted permanently.')) {
      try {
        const { error } = await supabase
          .from('profiles')
          .delete()
          .eq('id', studentId);

        if (error) throw error;
        fetchAdminData();
      } catch (err: any) {
        alert(`Failed to delete student: ${err.message}`);
      }
    }
  };

  // TASKS CRUD HANDLERS
  const handleOpenTaskModal = (task: any = null) => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    if (task) {
      setEditingTask(task);
      setTaskTitle(task.title);
      setTaskDesc(task.description);
      setTaskUnit(task.unit_number);
      setTaskType(task.type);
      setTaskStarter(task.starter_code || '');
      setTaskExpected(task.expected_output || '');
      setTaskCloudUrl(task.cloud_ide_url || '');
      const metadata = task.metadata || {};
      const effYear = metadata.year || task.year || 3;
      setTaskYear(effYear);
      setTaskSection(metadata.section || task.section || 'All');
      setTaskLanguage(metadata.language || (effYear === 1 ? 'c' : 'java'));
      setTaskStartTime(formatIsoToDatetimeLocal(task.start_time || now.toISOString()));
      setTaskEndTime(formatIsoToDatetimeLocal(task.end_time || tomorrow.toISOString()));
      
      setQuizQuestions(metadata.questions || [
        { id: 'q1', question: '', options: ['', '', '', ''], correctOption: 0 }
      ]);
      setCodingTestCases(metadata.testCases || [
        { input: '', expected: '' }
      ]);
    } else {
      setEditingTask(null);
      setTaskTitle('');
      setTaskDesc('');
      setTaskUnit(1);
      setTaskType('coding');
      setTaskStarter('');
      setTaskExpected('');
      setTaskCloudUrl('');
      setTaskYear(1);
      setTaskSection('All');
      setTaskLanguage('c');
      setTaskStartTime(formatIsoToDatetimeLocal(now.toISOString()));
      setTaskEndTime(formatIsoToDatetimeLocal(tomorrow.toISOString()));
      setQuizQuestions([
        { id: 'q1', question: '', options: ['', '', '', ''], correctOption: 0 }
      ]);
      setCodingTestCases([
        { input: '', expected: '' }
      ]);
    }
    setShowTaskModal(true);
  };

  const handleQuizQuestionChange = (index: number, field: string, val: any) => {
    setQuizQuestions(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleQuizOptionChange = (qIndex: number, optIndex: number, val: string) => {
    setQuizQuestions(prev => {
      const copy = [...prev];
      const options = [...copy[qIndex].options];
      options[optIndex] = val;
      copy[qIndex] = { ...copy[qIndex], options };
      return copy;
    });
  };

  const addQuizQuestion = () => {
    setQuizQuestions(prev => withUniqueIds([
      ...prev,
      { id: '', question: '', options: ['', '', '', ''], correctOption: 0 }
    ]));
  };

  const removeQuizQuestion = (index: number) => {
    setQuizQuestions(prev => prev.filter((_, idx) => idx !== index));
  };

  // MULTIPLE TEST CASES HANDLERS
  const handleTestCaseChange = (index: number, field: 'input' | 'expected' | 'isHidden', value: any) => {
    setCodingTestCases(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const addTestCase = () => {
    setCodingTestCases(prev => [...prev, { input: '', expected: '', isHidden: false }]);
  };

  const removeTestCase = (index: number) => {
    setCodingTestCases(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTask(true);

    try {
      const payload: any = {
        title: taskTitle,
        description: taskDesc,
        unit_number: taskUnit,
        type: taskType,
        year: taskYear,
        section: (taskYear === 1 || taskYear === 2) ? taskSection : null,
        start_time: new Date(taskStartTime).toISOString(),
        end_time: new Date(taskEndTime).toISOString()
      };

      if (taskType === 'quiz') {
        payload.metadata = { questions: withUniqueIds(quizQuestions), year: taskYear, section: taskSection };
        payload.starter_code = null;
        payload.expected_output = null;
        payload.cloud_ide_url = null;
      } else if (taskType === 'coding') {
        payload.starter_code = taskStarter;
        payload.expected_output = codingTestCases.find(tc => !tc.isHidden)?.expected || '';
        payload.cloud_ide_url = null;
        payload.metadata = { 
          testCases: codingTestCases,
          language: taskLanguage,
          year: taskYear,
          section: taskSection
        };
      } else if (taskType === 'cloud_lab') {
        payload.starter_code = '// Paste repository or deploy URL link here';
        payload.cloud_ide_url = taskCloudUrl;
        payload.expected_output = null;
        payload.metadata = { year: taskYear, section: taskSection };
      }

      let saveResult = editingTask
        ? await supabase.from('tasks').update(payload).eq('id', editingTask.id)
        : await supabase.from('tasks').insert(payload);

      // Keep the intended assignment in metadata when an older database rejects branch values.
      if (saveResult.error && taskYear === 1 && saveResult.error.message?.includes('tasks_section_check')) {
        payload.section = null;
        saveResult = editingTask
          ? await supabase.from('tasks').update(payload).eq('id', editingTask.id)
          : await supabase.from('tasks').insert(payload);
      }

      if (saveResult.error) throw saveResult.error;

      setShowTaskModal(false);
      fetchAdminData();
    } catch (err: any) {
      alert(`Error updating task details: ${err.message}`);
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (window.confirm('Are you sure you want to remove this practice exercise? This action cannot be undone.')) {
      try {
        const { error } = await supabase
          .from('tasks')
          .delete()
          .eq('id', taskId);

        if (error) throw error;
        fetchAdminData();
      } catch (err: any) {
        alert(`Failed to delete exercise: ${err.message}`);
      }
    }
  };

  // CSV PARSER (RFC 4180 compliant)
  const parseCSV = (text: string): string[][] => {
    const lines: string[][] = [];
    let row: string[] = [""];
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i+1];
      if (c === '"') {
        if (inQuotes && next === '"') {
          row[row.length - 1] += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === ',' && !inQuotes) {
        row.push("");
      } else if ((c === '\r' || c === '\n') && !inQuotes) {
        if (c === '\r' && next === '\n') {
          i++;
        }
        lines.push(row);
        row = [""];
      } else {
        row[row.length - 1] += c;
      }
    }
    if (row.length > 1 || row[0] !== "") {
      lines.push(row);
    }
    return lines;
  };

  // STUDENT CSV BATCH IMPORT
  const handleStudentCSVImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      if (!text) return;

      try {
        const rows = parseCSV(text);
        if (rows.length < 2) {
          alert('CSV file must have a header row and at least one student data row.');
          return;
        }

        const headers = rows[0].map(h => h.trim().toLowerCase());
        
        const rollIdx = headers.findIndex(h => h.includes('roll') || h.includes('no.'));
        const nameIdx = headers.findIndex(h => h.includes('name') || h.includes('student'));
        const yearIdx = headers.findIndex(h => h.includes('year') || h.includes('study'));
        const passIdx = headers.findIndex(h => h.includes('password') || h.includes('pass'));
        const secIdx = headers.findIndex(h => h.includes('section') || h.includes('sec'));

        if (rollIdx === -1 || nameIdx === -1 || yearIdx === -1) {
          alert('Could not map CSV headers. Please ensure the CSV contains columns: "Roll Number", "Full Name", "Year of Study". Optional: "Password", "Section".');
          return;
        }

        setLoading(true);
        let importedCount = 0;
        let errors: string[] = [];

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row.length < 3 || !row[rollIdx]?.trim()) continue;

          const roll = row[rollIdx].trim();
          const name = row[nameIdx].trim();
          const yearRaw = row[yearIdx].trim();
          const password = passIdx !== -1 ? row[passIdx].trim() : 'student123';
          const sectionRaw = secIdx !== -1 ? row[secIdx].trim().toUpperCase() : 'A';

          const year = parseInt(yearRaw) === 2 ? 2 : 3;
          let section = null;
          if (year === 2) {
            section = (sectionRaw === 'B') ? 'B' : 'A';
          }
          const generatedEmail = `${roll.toLowerCase()}@portal.com`;

          try {
            // Check existing profile
            const { data: existing } = await supabase
              .from('profiles')
              .select('id')
              .eq('roll_number', roll)
              .maybeSingle();

            if (existing) {
              errors.push(`Row #${i + 1}: Student with Roll Number ${roll} already exists.`);
              continue;
            }

            const { error: insertErr } = await supabase
              .from('profiles')
              .insert({
                email: generatedEmail,
                password: password || 'student123',
                full_name: name,
                roll_number: roll,
                role: 'student',
                first_login: true,
                year,
                section
              });

            if (insertErr) throw insertErr;
            importedCount++;
          } catch (err: any) {
            errors.push(`Row #${i + 1} (${roll}): ${err.message}`);
          }
        }

        alert(`Import complete!\nSuccessfully imported: ${importedCount} students.${errors.length > 0 ? `\n\nErrors encountered:\n${errors.join('\n')}` : ''}`);
        fetchAdminData();
      } catch (err: any) {
        alert(`Failed to parse CSV file: ${err.message}`);
      } finally {
        setLoading(false);
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // QUIZ CSV QUESTIONS IMPORT
  const handleQuizCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      if (!text) return;

      try {
        const rows = parseCSV(text);
        if (rows.length < 2) {
          alert('CSV file must have a header row and at least one question row.');
          return;
        }

        const headers = rows[0].map(h => h.trim().toLowerCase());

        const questionIdx = headers.findIndex(h => h.includes('question'));
        const optAIdx = headers.findIndex(h => h.includes('option a') || h === 'a');
        const optBIdx = headers.findIndex(h => h.includes('option b') || h === 'b');
        const optCIdx = headers.findIndex(h => h.includes('option c') || h === 'c');
        const optDIdx = headers.findIndex(h => h.includes('option d') || h === 'd');
        const correctIdx = headers.findIndex(h => h.includes('correct') || h.includes('answer'));

        if (questionIdx === -1 || optAIdx === -1 || optBIdx === -1 || optCIdx === -1 || optDIdx === -1 || correctIdx === -1) {
          alert('Could not map CSV headers. Please ensure the CSV contains columns: "Question", "Option A", "Option B", "Option C", "Option D", and "Correct Option" (1-4 index).');
          return;
        }

        const importedQuestions: any[] = [];
        let skippedRowsCount = 0;

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row.length < 6 || !row[questionIdx]?.trim()) continue;

          const questionText = row[questionIdx].trim();
          const optA = row[optAIdx].trim();
          const optB = row[optBIdx].trim();
          const optC = row[optCIdx].trim();
          const optD = row[optDIdx].trim();
          const correctValRaw = row[correctIdx].trim();

          let correctOption = parseInt(correctValRaw);
          if (isNaN(correctOption) || correctOption < 1 || correctOption > 4) {
            if (correctValRaw.toLowerCase() === 'a') correctOption = 1;
            else if (correctValRaw.toLowerCase() === 'b') correctOption = 2;
            else if (correctValRaw.toLowerCase() === 'c') correctOption = 3;
            else if (correctValRaw.toLowerCase() === 'd') correctOption = 4;
            else {
              skippedRowsCount++;
              continue;
            }
          }

          importedQuestions.push({
            id: '',
            question: questionText,
            options: [optA, optB, optC, optD],
            correctOption: correctOption - 1
          });
        }

        setQuizQuestions(prev => {
          const cleanedPrev = prev.filter(q => q.question.trim() !== '');
          return withUniqueIds([...cleanedPrev, ...importedQuestions]);
        });

        alert(`Imported ${importedQuestions.length} questions successfully!${skippedRowsCount > 0 ? `\n(Skipped ${skippedRowsCount} rows due to invalid correct answer option)` : ''}`);
      } catch (err: any) {
        alert(`Failed to parse CSV file: ${err.message}`);
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // SUBMISSION REVIEW: faculty check the code and output, then approve, return or hold it
  const handleOpenReview = async (row: any) => {
    const { data, error } = await supabase.from('submissions').select('*').eq('id', row.id).single();
    if (error || !data) {
      alert(`This submission could not be opened: ${error?.message || 'not found'}`);
      return;
    }
    const sub = { ...row, ...data };
    setSelectedSub(sub);
    setReviewFeedback(sub.status === 'pending' && !sub.is_review ? '' : splitFeedback(sub.feedback).message);
    setReviewMarks(sub.status === 'pending' ? 100 : sub.score || 100);
  };

  const saveReview = async (action: 'approve' | 'approve_delete' | 'reject' | 'hold') => {
    if (!selectedSub) return;
    if (action === 'approve_delete' && !window.confirm("Approve and permanently delete this student's code? You will not be able to read the code again.")) return;
    setSavingReview(true);

    const approved = action === 'approve' || action === 'approve_delete';
    const defaultComment = approved ? 'Checked and approved by faculty.'
      : action === 'reject' ? 'Your faculty checked this program. Please correct it and submit again.'
      : 'Your faculty is still reviewing this program.';

    try {
      const { error } = await supabase
        .from('submissions')
        .update({
          is_verified: approved,
          is_review: action === 'hold',
          status: approved ? 'passed' : action === 'reject' ? 'failed' : 'pending',
          ...(action === 'hold' ? {} : { score: approved ? Math.min(100, Math.max(0, Math.round(reviewMarks))) : 0 }),
          ...(action === 'approve_delete' ? { submitted_content: '[Verified - Code Deleted to Save Storage]' } : {}),
          // The saved program output stays with the submission
          feedback: joinFeedback(reviewFeedback.trim() || defaultComment, splitFeedback(selectedSub.feedback).runs)
        })
        .eq('id', selectedSub.id);

      if (error) throw error;

      const res = await fetch('/api/submissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: selectedSub.student_id })
      });
      if (!res.ok) alert("The review was saved, but the student's overall score could not be updated. It will update at their next submission.");

      setSelectedSub(null);
      fetchAdminData();
    } catch (err: any) {
      alert(`The review could not be saved: ${err.message}`);
    } finally {
      setSavingReview(false);
    }
  };

  // EXPORT GRADEBOOK CSV
  const handleExportCSV = () => {
    if (students.length === 0) return;

    let csvContent = 'data:text/csv;charset=utf-8,Roll Number,Name,Year,Score Average\n';

    students.forEach(student => {
      const studentSubs = submissions.filter(s => s.student_id === student.id);
      
      const unitScores = [1, 2, 3, 4, 5].map(unitNum => {
        const unitSubs = studentSubs.filter(s => s.tasks && s.tasks.unit_number === unitNum);
        if (unitSubs.length === 0) return 0;
        return Math.max(...unitSubs.map(s => s.score));
      });

      const avgScore = Math.round(unitScores.reduce((a, b) => a + b, 0) / 5);

      csvContent += `"${student.roll_number || 'N/A'}","${student.full_name}",${student.year || 'N/A'},${avgScore}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'practice_portal_grades.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // EXPORT SPECIFIC TASK CSV
  const handleExportTaskCSV = () => {
    const selectedTask = tasks.find(t => t.id === selectedMonitorTaskId);
    if (!selectedTask) return;

    let csvContent = `data:text/csv;charset=utf-8,Task Title: ${selectedTask.title} (Year: ${selectedTask.year})\n`;
    csvContent += 'Roll Number,Student Name,Status,Score,Submission Date\n';

    monitorCompleted.forEach(c => {
      csvContent += `"${c.student.roll_number || 'N/A'}","${c.student.full_name}","Completed",${c.score},"${new Date(c.submittedAt).toLocaleDateString()}"\n`;
    });

    monitorPending.forEach(p => {
      csvContent += `"${p.student.roll_number || 'N/A'}","${p.student.full_name}","Pending Review",${p.score},"${new Date(p.submittedAt).toLocaleDateString()}"\n`;
    });

    monitorUncompleted.forEach(u => {
      csvContent += `"${u.student.roll_number || 'N/A'}","${u.student.full_name}","${u.status === 'failed' ? 'Failed' : 'Unattempted'}",${u.score},N/A\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `task_report_year${selectedTask.year}_${selectedTask.title.replace(/\s+/g, '_').toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSendAiQuery = async (queryText: string) => {
    if (!queryText.trim() || aiLoading) return;

    const userMessage = {
      id: String(Date.now()),
      sender: 'user',
      text: queryText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setAiMessages(prev => [...prev, userMessage]);
    setAiQuery('');
    setAiLoading(true);

    try {
      const res = await fetch('/api/ai/faculty-analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText.trim(),
          facultyEmail: profile?.email,
          facultyRole: profile?.role,
          chatHistory: aiMessages.map(m => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text
          }))
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to process database query.');
      }

      const aiMessage = {
        id: String(Date.now() + 1),
        sender: 'assistant',
        text: data.reply || 'Analysis completed.',
        provider: data.provider,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setAiMessages(prev => [...prev, aiMessage]);
    } catch (err: any) {
      setAiMessages(prev => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: 'assistant',
          text: `⚠️ Query failed: ${err.message}`,
          timestamp: 'Just now'
        }
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'passed':
        return <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 border border-emerald-500/20">Passed</span>;
      case 'failed':
        return <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-600 border border-rose-500/20">Failed</span>;
      default:
        return <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 border border-amber-500/20">Pending</span>;
    }
  };

  const filteredSubmissions = submissions.filter(sub => {
    const student = sub.profiles || {};
    const taskDetails = sub.tasks || {};
    
    const matchesSearch = 
      (student.full_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.roll_number || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (taskDetails.title || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || sub.status === statusFilter;
    const matchesType = typeFilter === 'all' || taskDetails.type === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  return (
    <div className="admin-dashboard flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 relative overflow-hidden">
      {/* Falling snow */}
      <WinterBackground density={3} />
      
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-emerald-500/10 text-emerald-600 border border-emerald-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
              Faculty Command Console
            </span>
            <span className="text-[10px] font-mono text-cyan-600 border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 rounded-full">
              C &amp; DS Core Lab
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="text-indigo-700">
              Portal By VVS
            </span>
          </h1>
          <p className="text-xs text-slate-600 mt-1 font-mono">
            &gt; Real-time monitoring, auto-grading metrics &amp; C/DS curriculum distribution
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {updatedAt && <span className="text-xs text-slate-600">Updated {updatedAt.toLocaleTimeString()}</span>}
          <button
            onClick={() => fetchAdminData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-5 py-2.5 text-sm font-semibold transition-all shadow-xs hover:shadow-sm cursor-pointer"
          >
            <Download className="h-4.5 w-4.5 text-slate-500" />
            Export Gradebook
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
          <span>{updatedAt ? 'The latest data could not be loaded, so this page may be out of date.' : 'Student data could not be loaded.'} Check your internet connection and try again. ({loadError})</span>
          <button type="button" onClick={() => fetchAdminData()} className="font-bold underline cursor-pointer">Try again</button>
        </div>
      )}

      {/* Tabs Selector Bar */}
      <div className="flex overflow-x-auto border-b border-slate-200 gap-3 sm:gap-6 whitespace-nowrap">
        <button
          onClick={() => setActiveTab('overview')}
          className={`shrink-0 pb-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'overview' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5"><LayoutGrid className="h-4 w-4" /> Overview & Feed</div>
        </button>
        <button
          onClick={() => setActiveTab('monitor')}
          className={`shrink-0 pb-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'monitor' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5"><BarChart2 className="h-4 w-4" /> Progress Monitor</div>
        </button>
        <button
          onClick={() => setActiveTab('students')}
          className={`shrink-0 pb-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'students' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5"><Users className="h-4 w-4" /> Student Roster</div>
        </button>
        <button
          onClick={() => setActiveTab('tasks')}
          className={`shrink-0 pb-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'tasks' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5"><BookOpen className="h-4 w-4" /> Curriculum Manager</div>
        </button>
        <button
          onClick={() => setActiveTab('ai_copilot')}
          className={`shrink-0 pb-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'ai_copilot' ? 'border-emerald-500 text-emerald-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-emerald-600 animate-pulse" />
            AI Database Copilot
          </div>
        </button>
      </div>

      {/* TAB CONTENTS */}
      {activeTab === 'overview' && (
        <>
          {/* Stats summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-card p-5 border-slate-200 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-indigo-400/10 text-indigo-600 border border-indigo-500/20 flex items-center justify-center">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Roster size</span>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.activeStudents}</p>
              </div>
            </div>

            <div className="glass-card p-5 border-slate-200 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-purple-400/10 text-purple-600 border border-purple-500/20 flex items-center justify-center">
                <ClipboardList className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Submissions Logged</span>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.totalSubmissions}</p>
              </div>
            </div>

            <div className="glass-card p-5 border-slate-200 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-400/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
                <TrendingUp className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Avg Completion</span>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.completionRate}%</p>
              </div>
            </div>

            <div className="glass-card p-5 border-slate-200 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-amber-400/10 text-amber-600 border border-amber-500/20 flex items-center justify-center">
                <Clock className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending Reviews</span>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.pendingReviews}</p>
              </div>
            </div>
          </div>

          {/* Code Verification Review Progress Bar (storage monitoring) */}
          <div className="glass-card p-6 border border-slate-200 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle className="h-4 w-4 text-emerald-600" />
                  Code Verification Review Progress
                </h3>
                <p className="text-[11px] text-slate-500 font-light mt-0.5">
                  Tracks coding exercises reviewed and verified vs pending review to manage database storage.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-indigo-450">
                {stats.verifiedSubmissions} / {stats.totalCodingSubmissions} Verified ({stats.inReviewProgress}%)
              </span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-3 overflow-hidden">
              <div 
                className="bg-gradient-to-r from-emerald-500 to-indigo-500 h-3 rounded-full transition-all duration-500" 
                style={{ width: `${stats.inReviewProgress}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Unit Bottlenecks */}
            <div className="lg:col-span-1 glass-card p-5 border border-slate-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
                  Syllabus Bottlenecks
                </h3>
                <p className="text-[11px] text-slate-500 leading-normal font-light mt-1">Tracks student failure rates to highlight exercises presenting blocks.</p>
              </div>

              <div className="space-y-4">
                {unitBottlenecks.map(ub => (
                  <div key={ub.unit} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700">Exercise Group {ub.unit}</span>
                      <span className="text-rose-600">{ub.failRate}% Fail Rate</span>
                    </div>
                    <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2 overflow-hidden">
                      <div 
                        className="bg-rose-500 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${ub.failRate}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[9px] text-slate-500">
                      <span>{ub.failedCount} Failed runs</span>
                      <span>{ub.totalSubmissions} Total attempts</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Submission logs feed */}
            <div className="lg:col-span-2 glass-card p-5 border border-slate-200 flex flex-col justify-between">
              <div className="space-y-4 flex-1">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">Live Submission Log</h3>
                
                {/* Search & Filter bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search students, roll numbers..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full glass-input pl-9 text-xs py-2"
                    />
                  </div>

                  <div className="relative">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full glass-input text-xs py-2 bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="all">All Statuses</option>
                      <option value="passed">Passed</option>
                      <option value="failed">Failed</option>
                      <option value="pending">Pending Review</option>
                    </select>
                  </div>

                  <div className="relative">
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="w-full glass-input text-xs py-2 bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="all">All Task Types</option>
                      <option value="quiz">Quizzes</option>
                      <option value="coding">Code Sandboxes</option>
                      <option value="cloud_lab">Cloud Labs</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-100 rounded-lg max-h-[350px] overflow-y-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-700">
                    <thead className="bg-slate-100/60 text-slate-600 font-bold">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Task Details</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Score</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-slate-50/20">
                      {filteredSubmissions.length > 0 ? (
                        filteredSubmissions.map((sub) => {
                          const student = sub.profiles || {};
                          const taskDetails = sub.tasks || {};
                          return (
                            <tr key={sub.id} className="hover:bg-slate-100/20 transition-all">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-900">{student.full_name}</div>
                                <div className="text-[10px] text-slate-500">Year {student.year} | Roll: {student.roll_number || 'N/A'}</div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-medium text-slate-800">{taskDetails.title}</div>
                                <div className="text-[10px] text-slate-500">{taskDetails.type}</div>
                              </td>
                              <td className="px-4 py-3">
                                {sub.is_verified ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 border border-emerald-500/20">Verified</span>
                                ) : sub.is_review ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 border border-amber-500/20">In Review</span>
                                ) : (
                                  getStatusBadge(sub.status)
                                )}
                              </td>
                              <td className="px-4 py-3 font-semibold">{sub.score}%</td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => handleOpenReview(sub)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 border border-slate-200 hover:bg-slate-200 text-[10.5px] font-semibold text-slate-700 cursor-pointer transition-all"
                                >
                                  Review
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-500 italic">No submissions logs logged.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* PROGRESS MONITORING TAB */}
      {activeTab === 'monitor' && (
        <div className="glass-card p-6 border border-slate-200 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Task Completion Progress Tracker</h3>
              <p className="text-xs text-slate-600 font-light mt-0.5">{monitorView === 'all' ? 'See who has completed every task given to a branch.' : 'See who has completed one task.'}</p>
            </div>
            
            {monitorView === 'one' && selectedMonitorTaskId && (
              <button
                onClick={handleExportTaskCSV}
                className="flex items-center gap-2 rounded bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 text-xs font-semibold cursor-pointer transition-all shadow"
              >
                <Download className="h-4 w-4" /> Download Task CSV Report
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-line bg-inset p-1" role="group" aria-label="Progress view">
            {([['all', 'All tasks together'], ['one', 'One task']] as const).map(([view, label]) => (
              <button
                key={view}
                type="button"
                aria-pressed={monitorView === view}
                onClick={() => setMonitorView(view)}
                className={`rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${monitorView === view ? 'bg-primary text-on-primary' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Year and Task Selection Row */}
          <div className={`grid grid-cols-1 gap-4 ${monitorYearFilter === '2' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Filter Year of Study</label>
                <select
                  value={monitorYearFilter}
                  onChange={(e) => {
                    const val = e.target.value as any;
                    setMonitorYearFilter(val);
                    setMonitorSectionFilter('All');
                  }}
                  className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                >
                  <option value="1">1st Year (C & DS)</option>
                  <option value="2">2nd Year (Java)</option>
                  <option value="3">3rd Year (Advanced Java)</option>
                </select>
              </div>

              {monitorYearFilter === '1' && (
                <div className="space-y-1.5 animate-fadeIn">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Filter Branch / Section</label>
                  <select
                    value={monitorSectionFilter}
                    onChange={(e) => setMonitorSectionFilter(e.target.value)}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <option value="All">All branches</option>
                    <option value="CAI">CAI Branch</option>
                    <option value="CSD">CSD Branch</option>
                  </select>
                </div>
              )}

              {monitorYearFilter === '2' && (
                <div className="space-y-1.5 animate-fadeIn">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Filter Section</label>
                  <select
                    value={monitorSectionFilter}
                    onChange={(e) => setMonitorSectionFilter(e.target.value)}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <option value="All">All sections</option>
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                  </select>
                </div>
              )}

              {monitorView === 'one' && <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Selected Practice Exercise</label>
                <select
                  value={selectedMonitorTaskId}
                  onChange={(e) => setSelectedMonitorTaskId(e.target.value)}
                  className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                >
                  {tasks.some(t => isTaskForSection(t, Number(monitorYearFilter), monitorSectionFilter)) ? (
                    tasks.filter(t => isTaskForSection(t, Number(monitorYearFilter), monitorSectionFilter)).map(t => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.type})
                    </option>
                  ))
                ) : (
                  <option value="">No tasks available for this year and section</option>
                )}
              </select>
            </div>}
          </div>

          {monitorView === 'all' && (
            <AllTasksProgress
              year={Number(monitorYearFilter)}
              section={monitorSectionFilter}
              students={students}
              tasks={tasks}
              submissions={submissions}
              onOpenSubmission={handleOpenReview}
            />
          )}

          {monitorView === 'one' && (<>
          {/* Task Metrics row */}
          {selectedMonitorTaskId && (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              <div className="p-4 bg-slate-100/40 border border-slate-200/80 rounded-lg">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Target Year Students</span>
                <span className="text-xl font-extrabold text-slate-900">{monitorStats.total}</span>
              </div>
              <div className="p-4 bg-slate-100/40 border border-slate-200/80 rounded-lg">
                <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider block">Total Attempted</span>
                <span className="text-xl font-extrabold text-amber-600">{monitorStats.attempted}</span>
              </div>
              <div className="p-4 bg-slate-100/40 border border-slate-200/80 rounded-lg">
                <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">Completed (Passed)</span>
                <span className="text-xl font-extrabold text-emerald-600">{monitorStats.completed}</span>
              </div>
              <div className="p-4 bg-slate-100/40 border border-slate-200/80 rounded-lg">
                <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider block">Not Completed</span>
                <span className="text-xl font-extrabold text-rose-600">{monitorStats.uncompleted}</span>
              </div>
              <div className="p-4 bg-slate-100/40 border border-slate-200/80 rounded-lg">
                <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-wider block font-semibold">Completion Rate</span>
                <span className="text-xl font-extrabold text-indigo-600">{monitorStats.rate}%</span>
              </div>
            </div>
          )}

          {/* Quiz Question Analytics Graph */}
          {quizAnalytics && quizAnalytics.length > 0 && (
            <div className="glass-card p-6 border border-slate-200 space-y-6">
              <div>
                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <BarChart2 className="h-4.5 w-4.5 text-indigo-600" />
                  Concept Mastery & Quiz Question Analytics
                </h4>
                <p className="text-xs text-slate-600 font-light mt-0.5">
                  Incorrect option selection frequency per question to identify conceptual bottlenecks.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {quizAnalytics.map((q: any, idx: number) => (
                  <div key={q.questionId} className="bg-slate-100/30 border border-slate-200/80 rounded-xl p-5 space-y-4">
                    <div className="flex justify-between items-start gap-4">
                      <div className="space-y-1">
                        <span className="inline-flex items-center rounded bg-indigo-500/10 px-2 py-0.5 text-[9px] font-bold text-indigo-600 border border-indigo-500/20">
                          Question {idx + 1}
                        </span>
                        <h5 className="text-xs font-semibold text-slate-900 leading-relaxed mt-1.5">{q.questionText}</h5>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-[10px] font-bold border ${
                          q.correctPercent >= 60 
                            ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                        }`}>
                          Mastery: {q.correctPercent}%
                        </span>
                        <p className="text-[9px] text-slate-500 mt-1">Ans: {q.correctCount}/{q.totalAnswers}</p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      {q.options.map((option: string, optIdx: number) => {
                        const isCorrect = q.correctOption === optIdx;
                        const count = q.optionCounts[optIdx] || 0;
                        const percent = q.totalAnswers > 0 ? Math.round((count / q.totalAnswers) * 100) : 0;
                        
                        return (
                          <div key={optIdx} className="space-y-1 text-xs">
                            <div className="flex justify-between items-center text-[11px]">
                              <span className={`font-medium leading-tight max-w-[80%] ${isCorrect ? 'text-emerald-600' : 'text-slate-600'}`}>
                                {String.fromCharCode(65 + optIdx)}. {option}
                                {isCorrect && <span className="text-[9px] font-bold text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded px-1 ml-1.5 py-px">Correct</span>}
                              </span>
                              <span className="font-mono text-slate-600 shrink-0">{count} ({percent}%)</span>
                            </div>
                            
                            <div className="h-2 w-full bg-slate-100 border border-slate-200 rounded overflow-hidden">
                              <div 
                                className={`h-full transition-all duration-500 ${
                                  isCorrect 
                                    ? 'bg-emerald-500' 
                                    : count > 0 
                                      ? 'bg-rose-500/80' 
                                      : 'bg-slate-300/30'
                                }`} 
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Split lists: Completed vs Not Completed */}
          {selectedMonitorTaskId && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              
              {/* Roster A: Completed */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-100/60 px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle className="h-4 w-4" /> Completed Roster ({monitorCompleted.length})
                  </span>
                  {monitorPending.length > 0 && <span className="text-xs font-bold text-amber-600">{monitorPending.length} waiting for your review</span>}
                </div>
                <div className="divide-y divide-slate-100 max-h-[350px] overflow-y-auto bg-slate-50/20 text-xs">
                  {monitorPending.map(p => (
                    <div key={p.student.id} className="p-4 flex items-center justify-between bg-amber-500/5">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-900">{p.student.full_name}</p>
                        <p className="text-xs text-slate-600 font-mono">Roll: {p.student.roll_number}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenReview(p.submission)}
                        className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-700 cursor-pointer"
                      >
                        Review now
                      </button>
                    </div>
                  ))}
                  {monitorCompleted.length > 0 ? (
                    monitorCompleted.map(c => (
                      <div key={c.student.id} className="p-4 flex items-center justify-between hover:bg-slate-100/10">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-slate-900">{c.student.full_name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">Roll: {c.student.roll_number}</p>
                        </div>
                        <div className="text-right space-y-0.5">
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 border border-emerald-500/20">
                            Score: {c.score}%
                          </span>
                          <p className="text-[9px] text-slate-500">Passed: {new Date(c.submittedAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    monitorPending.length === 0 && <div className="p-8 text-center text-slate-500 italic">No students have completed this task yet.</div>
                  )}
                </div>
              </div>

              {/* Roster B: Not Completed */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-100/60 px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-rose-600 flex items-center gap-1.5">
                    <XCircle className="h-4 w-4" /> Not Completed Roster ({monitorUncompleted.length})
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-[350px] overflow-y-auto bg-slate-50/20 text-xs">
                  {/* Then display failed or unattempted users */}
                  {monitorUncompleted.length > 0 ? (
                    monitorUncompleted.map(u => (
                      <div key={u.student.id} className="p-4 flex items-center justify-between hover:bg-slate-100/10">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-slate-900">{u.student.full_name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">Roll: {u.student.roll_number}</p>
                        </div>
                        <span className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-[10px] font-medium border ${
                          u.status === 'failed' 
                            ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' 
                            : 'bg-slate-200 text-slate-500 border-transparent'
                        }`}>
                          {u.status === 'failed' ? 'Failed Attempt' : 'Unattempted'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-8 text-center text-slate-500 italic">Every student here has submitted this exercise.</div>
                  )}
                </div>
              </div>

            </div>
          )}
          </>)}
        </div>
      )}

      {activeTab === 'students' && (
        <div className="glass-card p-6 border border-slate-200 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Student Directory Roster</h3>
              <p className="text-xs text-slate-600 font-light mt-0.5">Add student credentials manually here to grant them access instantly.</p>
            </div>
            
            <div className="flex flex-wrap items-center gap-3.5">
              {/* Year filter for Roster table */}
              <div className="relative">
                <select
                  value={rosterYearFilter}
                  onChange={(e) => {
                    setRosterYearFilter(e.target.value as any);
                    setRosterSectionFilter('all');
                  }}
                  className="glass-input text-xs py-2 bg-slate-50 text-slate-700 cursor-pointer min-w-[140px]"
                >
                  <option value="all">All Years</option>
                  <option value="1">1st Year (C & DS)</option>
                  <option value="2">2nd Year (Java)</option>
                  <option value="3">3rd Year (Advanced Java)</option>
                </select>
              </div>

              {rosterYearFilter === '1' && (
                <div className="relative animate-fadeIn">
                  <select
                    value={rosterSectionFilter}
                    onChange={(e) => setRosterSectionFilter(e.target.value)}
                    className="glass-input text-xs py-2 bg-slate-50 text-slate-700 cursor-pointer min-w-[110px]"
                  >
                    <option value="all">All Branches</option>
                    <option value="CAI">CAI</option>
                    <option value="CSD">CSD</option>
                  </select>
                </div>
              )}

              {rosterYearFilter === '2' && (
                <div className="relative animate-fadeIn">
                  <select
                    value={rosterSectionFilter}
                    onChange={(e) => setRosterSectionFilter(e.target.value)}
                    className="glass-input text-xs py-2 bg-slate-50 text-slate-700 cursor-pointer min-w-[110px]"
                  >
                    <option value="all">All Sections</option>
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                  </select>
                </div>
              )}

              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-slate-100 border border-slate-200 hover:bg-slate-200 hover:text-slate-900 text-slate-700 font-bold text-xs cursor-pointer shadow transition-all">
                <Download className="h-4 w-4 rotate-180" /> Import from CSV
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleStudentCSVImport}
                  className="hidden"
                />
              </label>

              <button
                onClick={() => handleOpenStudentModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs cursor-pointer shadow transition-all"
              >
                <Plus className="h-4 w-4" /> Add Student
              </button>
            </div>
          </div>

          <div className="border border-slate-100 rounded-lg overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-700">
              <thead className="bg-slate-100/60 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">Roll Number</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Year & Section</th>
                  <th className="px-4 py-3 text-center">Quiz Score (Avg - Penalty)</th>
                  <th className="px-4 py-3 text-center">Coding Score (Avg)</th>
                  <th className="px-4 py-3">Active Password</th>
                  <th className="px-4 py-3">First Login Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 bg-slate-50/20">
                {(() => {
                  const filtered = students.filter(s => {
                    const sYear = String(getStudentAssignment(s).year);

                    const matchYear = rosterYearFilter === 'all' || sYear === rosterYearFilter;
                    const matchSection = (rosterYearFilter !== '1' && rosterYearFilter !== '2') || isInSection(s, rosterSectionFilter);
                    return matchYear && matchSection;
                  });

                  const getStudentScores = (student: any) => {
                    const { year: studentYear, section: studentSection } = getStudentAssignment(student);
                    const isY1 = studentYear === 1;
                    const studentTasks = tasks.filter(t => isTaskAssignedToStudent(t, student));

                    // Work waiting for review does not count until it has marks
                    const studentSubs = submissions.filter(sub => sub.student_id === student.id && !(sub.status === 'pending' && sub.tasks?.type === 'coding'));
                    const bestSubmissions: { [key: string]: any } = {};
                    studentSubs.forEach(sub => {
                      if (!bestSubmissions[sub.task_id] || sub.score > bestSubmissions[sub.task_id].score) {
                        bestSubmissions[sub.task_id] = sub;
                      }
                    });

                    const now = new Date();

                    // Quiz
                    const scheduledQuizzes = studentTasks.filter(t => {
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

                    // Coding
                    const scheduledCoding = studentTasks.filter(t => {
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

                    const quizScore = Math.max(Number(student.overall_quiz_score || 0), calculatedQuizScore);
                    const codingScore = Math.max(Number(student.overall_coding_score || 0), calculatedCodingScore);

                    return { quizScore, codingScore, isY1, studentSection };
                  };

                  return filtered.length > 0 ? (
                    filtered.map(s => {
                      const scores = getStudentScores(s);
                      return (
                        <tr key={s.id} className="hover:bg-slate-100/10">
                          <td className="px-4 py-3 font-mono font-semibold text-slate-800">{s.roll_number}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">{s.full_name}</td>
                          <td className="px-4 py-3 font-semibold text-indigo-600">
                            {scores.isY1 
                              ? `1st Year (${scores.studentSection})` 
                              : s.year === 2 
                                ? `2nd Year (Sec ${s.section || 'A'})` 
                                : '3rd Year (No Sec)'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-bold text-emerald-600">
                            {scores.quizScore.toFixed(1)}/10
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-bold text-indigo-600">
                            {scores.codingScore.toFixed(1)}/10
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600">{s.password}</td>
                          <td className="px-4 py-3">
                            {s.first_login ? (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 border border-amber-500/20">Must Change</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-600 border border-emerald-500/20">Updated</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              onClick={() => handleOpenStudentModal(s)}
                              className="px-2.5 py-1 text-[10.5px] rounded bg-slate-100 hover:bg-slate-150 text-slate-700 border border-slate-150 cursor-pointer"
                            >
                              Edit
                            </button>
                          <button
                            onClick={() => handleDeleteStudent(s.id)}
                            className="px-2.5 py-1 text-[10.5px] rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/25 cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500 italic">No student accounts registered for the filtered year/section.</td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="glass-card p-6 border border-slate-200 space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-base font-bold text-slate-900">Syllabus Practice Tasks</h3>
              <p className="text-xs text-slate-600 font-light mt-0.5">Manage tasks in the syllabus. Changes propagate immediately to student modules based on Year.</p>
            </div>
            <button
              onClick={() => handleOpenTaskModal()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs cursor-pointer shadow transition-all"
            >
              <Plus className="h-4 w-4" /> Add Task
            </button>
          </div>

          <div className="border border-slate-100 rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-700">
              <thead className="bg-slate-100/60 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">Task Group Order</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Target Group</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Scheduled Timings (Start - End)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 bg-slate-50/20">
                {tasks.length > 0 ? (
                  tasks.map(t => (
                    <tr key={t.id} className="hover:bg-slate-100/10">
                      <td className="px-4 py-3 font-semibold text-slate-800">Group {t.unit_number}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{t.title}</td>
                      <td className="px-4 py-3 font-semibold text-indigo-600">
                        {(t.metadata?.year === 1 || t.year === 1)
                          ? `1st Year (${t.metadata?.section || t.section || 'CAI & CSD'})`
                          : t.year === 2
                          ? `2nd Year (Sec ${t.metadata?.section || t.section || 'All'})`
                          : '3rd Year (AJ)'}
                      </td>
                      <td className="px-4 py-3 capitalize">
                        {t.type.replace('_', ' ')}
                        {t.type === 'coding' && (
                          <span className="ml-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-700 uppercase">
                            {t.metadata?.language || (t.year === 1 || t.metadata?.year === 1 ? 'c' : 'java')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-light text-[11px] leading-relaxed">
                        {t.start_time ? (
                          <>
                            <div>Start: {new Date(t.start_time).toLocaleString()}</div>
                            <div>End: {new Date(t.end_time).toLocaleString()}</div>
                          </>
                        ) : (
                          'No timer configured'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          onClick={() => handleOpenTaskModal(t)}
                          className="px-2.5 py-1 text-[10.5px] rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteTask(t.id)}
                          className="px-2.5 py-1 text-[10.5px] rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/25 cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500 italic">No exercises created yet. Click Add Task above.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── AI DATABASE COPILOT TAB ────────────────────────────────────────── */}
      {activeTab === 'ai_copilot' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="relative rounded-2xl border border-emerald-500/30 bg-panel/90 backdrop-blur-xl p-6 shadow-2xl overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-cyan-600 to-indigo-500" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    Live Supabase Intelligence Pipeline
                  </span>
                  <span className="text-[10px] font-mono text-cyan-600 border border-cyan-500/30 bg-cyan-50/40 px-2 py-0.5 rounded">
                    Groq Llama 3.3 70B + Gemini Failover
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <Sparkles className="h-6 w-6 text-emerald-600" />
                  Academic Intelligence Copilot
                </h2>
                <p className="text-xs text-slate-600 mt-1 font-mono">
                  &gt; Query student rosters, submission stats, fail rates, and curriculum performance in natural language.
                </p>
              </div>

              {/* Quick Stat Badges */}
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-slate-200 bg-inset px-3.5 py-2 text-center font-mono">
                  <span className="text-[10px] text-slate-500 block">Roster</span>
                  <span className="text-sm font-bold text-emerald-600">{students.length} Students</span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-inset px-3.5 py-2 text-center font-mono">
                  <span className="text-[10px] text-slate-500 block">Exercises</span>
                  <span className="text-sm font-bold text-cyan-600">{tasks.length} Tasks</span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-inset px-3.5 py-2 text-center font-mono">
                  <span className="text-[10px] text-slate-500 block">Submissions</span>
                  <span className="text-sm font-bold text-purple-600">{submissions.length} Logged</span>
                </div>
              </div>
            </div>

            {/* Quick Prompt Chips */}
            <div className="mt-5 pt-4 border-t border-slate-200/80">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 block mb-2">
                Suggested Faculty Queries:
              </span>
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                {[
                  "Which students haven't submitted any tasks yet?",
                  "Compare CAI vs CSD section average scores and completion rates",
                  "Which syllabus tasks have the highest failure rates?",
                  "List all students with fail rate higher than 50%",
                  "Summarize overall class performance across Unit 1 and Unit 2",
                  "Which C & DS topics are students struggling with the most?"
                ].map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendAiQuery(chip)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300/80 bg-inset/80 text-slate-700 hover:text-emerald-700 hover:border-emerald-500/40 hover:bg-emerald-50/20 transition-all cursor-pointer shadow-xs"
                  >
                    <span className="text-emerald-600">⚡</span>
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Chat Stream & Input Card */}
          <div className="rounded-2xl border border-slate-200 bg-panel/95 shadow-xl flex flex-col h-[600px] overflow-hidden">
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 font-mono text-xs leading-relaxed">
              {aiMessages.map((msg: any) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-4 shadow-lg ${
                      msg.sender === 'user'
                        ? 'bg-primary text-on-primary rounded-br-xs'
                        : 'bg-inset border border-slate-200 text-slate-800 rounded-bl-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-slate-300/40 pb-1.5 mb-2.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
                        {msg.sender === 'user' ? 'Professor Query' : 'AI Copilot Analyst'}
                      </span>
                      <span className="text-[9px] text-slate-500">{msg.timestamp}</span>
                    </div>

                    <div className="whitespace-pre-wrap space-y-1.5 leading-relaxed font-sans text-xs">
                      {msg.text.split('\n').map((line: string, i: number) => {
                        if (line.startsWith('### ')) {
                          return <h4 key={i} className="text-sm font-bold text-emerald-600 mt-2 mb-1">{line.replace('### ', '')}</h4>;
                        }
                        if (line.startsWith('• ') || line.startsWith('- ')) {
                          return <div key={i} className="pl-2 text-slate-700 font-mono text-xs">{line}</div>;
                        }
                        if (line.includes('|') && line.trim().startsWith('|')) {
                          return <div key={i} className="font-mono text-[11px] text-cyan-700 bg-slate-100/60 p-1 rounded overflow-x-auto">{line}</div>;
                        }
                        return <p key={i}>{line}</p>;
                      })}
                    </div>

                    {msg.provider && (
                      <div className="mt-3 pt-1 border-t border-slate-200 text-[9px] text-slate-500 font-mono">
                        Engine: {msg.provider.toUpperCase()} · Verified with Supabase Database
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {aiLoading && (
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-inset border border-emerald-500/30 text-emerald-600 font-mono text-xs w-fit">
                  <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
                  <span>Analyzing classroom database with Groq/Gemini...</span>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendAiQuery(aiQuery);
              }}
              className="p-3 border-t border-slate-200 bg-inset flex items-center gap-2"
            >
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder="Ask any question about student marks, pending tasks, or section CAI/CSD performance..."
                disabled={aiLoading}
                className="flex-1 bg-inset border border-slate-300/80 rounded-xl px-4 py-3 text-xs font-mono text-slate-900 placeholder-slate-500 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 transition-all disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={aiLoading || !aiQuery.trim()}
                className="flex items-center gap-1.5 px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs font-mono transition-all hover:opacity-90 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-sm"
              >
                <span>Ask AI</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT CRUD OVERLAY MODAL */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 bg-console/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveStudent} className="w-full max-w-md glass-card border border-indigo-500/20 bg-slate-50 p-6 shadow-2xl space-y-4 flex flex-col justify-between">
            <div className="border-b border-slate-150 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">{editingStudent ? 'Edit Student Details' : 'Register Student Account'}</h3>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rachel Green"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full glass-input text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Roll Number (Login Username)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CS2026101"
                  value={studentRoll}
                  onChange={(e) => setStudentRoll(e.target.value)}
                  className="w-full glass-input text-xs font-mono text-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Year of Study</label>
                  <select
                    value={studentYear}
                    onChange={(e) => {
                      const yr = Number(e.target.value);
                      setStudentYear(yr);
                      if (yr === 1) setStudentSection('CAI');
                      else if (yr === 2) setStudentSection('A');
                      else setStudentSection('All');
                    }}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <option value={1}>1st Year (C & DS)</option>
                    <option value={2}>2nd Year (Java)</option>
                    <option value={3}>3rd Year (AJ)</option>
                  </select>
                </div>

                {studentYear === 1 ? (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Branch</label>
                    <select
                      value={studentSection}
                      onChange={(e) => setStudentSection(e.target.value)}
                      className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="CAI">CAI (Artificial Intelligence)</option>
                      <option value="CSD">CSD (Data Science)</option>
                    </select>
                  </div>
                ) : studentYear === 2 ? (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Section</label>
                    <select
                      value={studentSection}
                      onChange={(e) => setStudentSection(e.target.value)}
                      className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Account Password</label>
                    <input
                      type="text"
                      required
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      className="w-full glass-input text-xs font-mono text-indigo-600"
                    />
                  </div>
                )}
              </div>

              {(studentYear === 1 || studentYear === 2) && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Account Password</label>
                  <input
                    type="text"
                    required
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    className="w-full glass-input text-xs font-mono text-indigo-600"
                  />
                </div>
              )}
              {!editingStudent && (
                <span className="text-[9px] text-slate-500 leading-none block">Default temp password. Enforces password change on login.</span>
              )}
            </div>

            <div className="flex justify-end gap-3.5 border-t border-slate-150 pt-4 mt-3">
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="px-4 py-2 text-xs font-semibold rounded bg-slate-100 hover:bg-slate-150 border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStudent}
                className="inline-flex items-center gap-1 px-5 py-2 text-xs font-bold rounded bg-primary hover:bg-primary-hover text-on-primary cursor-pointer transition-all shadow"
              >
                <Check className="h-3.5 w-3.5" />
                {savingStudent ? 'Saving...' : 'Register Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TASK CRUD OVERLAY MODAL */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-console/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveTask} className="w-full max-w-2xl glass-card border border-indigo-500/20 bg-slate-50 p-6 shadow-2xl space-y-4 flex flex-col justify-between my-8 max-h-[90vh] overflow-y-auto">
            <div className="border-b border-slate-150 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">{editingTask ? 'Edit Practice Exercise' : 'Create Practice Exercise'}</h3>
            </div>

            <div className="space-y-4">
              <div className={`grid grid-cols-1 gap-4 ${(taskYear === 1 || taskYear === 2) ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
                <div className={`space-y-1.5 ${(taskYear === 1 || taskYear === 2) ? 'md:col-span-2' : 'md:col-span-2'}`}>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Exercise Title</label>
                  <input
                    type="text"
                    required
                    placeholder={taskYear === 1 ? "e.g. Doubly Linked List Operations" : "e.g. Servlet Request Mapping"}
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full glass-input text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Target Student Year</label>
                  <select
                    value={taskYear}
                    onChange={(e) => {
                      const yr = Number(e.target.value);
                      setTaskYear(yr);
                      if (yr === 1) {
                        setTaskSection('All');
                        setTaskLanguage('c');
                      } else if (yr === 2) {
                        setTaskSection('All');
                        setTaskLanguage('java');
                      } else {
                        setTaskSection('All');
                        setTaskLanguage('java');
                      }
                    }}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <option value={1}>1st Year (C & DS)</option>
                    <option value={2}>2nd Year (Java)</option>
                    <option value={3}>3rd Year (Advanced Java)</option>
                  </select>
                </div>

                {taskYear === 1 && (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Target Branch</label>
                    <select
                      value={taskSection}
                      onChange={(e) => setTaskSection(e.target.value)}
                      className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="All">All Branches (CAI & CSD)</option>
                      <option value="CAI">CAI Only</option>
                      <option value="CSD">CSD Only</option>
                    </select>
                  </div>
                )}

                {taskYear === 2 && (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Target Section</label>
                    <select
                      value={taskSection}
                      onChange={(e) => setTaskSection(e.target.value)}
                      className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="All">All Sections (A & B)</option>
                      <option value="A">Section A Only</option>
                      <option value="B">Section B Only</option>
                    </select>
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-1 ${taskType === 'coding' ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Ordering Index (1 to 5)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="5"
                    value={taskUnit}
                    onChange={(e) => setTaskUnit(Number(e.target.value))}
                    className="w-full glass-input text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Task Type</label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as any)}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <option value="quiz">Interactive Quiz</option>
                    <option value="coding">Coding Sandbox</option>
                    <option value="cloud_lab">Cloud IDE Lab</option>
                  </select>
                </div>

                {taskType === 'coding' && (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Compiler Language</label>
                    <select
                      value={taskLanguage}
                      onChange={(e) => setTaskLanguage(e.target.value as Language)}
                      className="w-full glass-input text-xs bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <option value="c">C Language (GCC)</option>
                      <option value="java">Java (JDK 17)</option>
                      <option value="python">Python 3</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Problem Description</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Summarize the learning objective and requirements..."
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full glass-input text-xs resize-none"
                />
              </div>

              {/* TIMING CONFIGURATION FIELDS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-b border-slate-100 py-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Scheduled Start Date & Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={taskStartTime}
                    onChange={(e) => setTaskStartTime(e.target.value)}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Scheduled End Date & Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={taskEndTime}
                    onChange={(e) => setTaskEndTime(e.target.value)}
                    className="w-full glass-input text-xs bg-slate-50 text-slate-700"
                  />
                </div>
              </div>

              {/* RENDER FORMS BASED ON TASK TYPE */}
              {taskType === 'quiz' && (
                <div className="border border-slate-100 rounded-lg p-4 space-y-4 bg-slate-50/20 max-h-[250px] overflow-y-auto">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Quiz Questions Manager</span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-600 font-semibold cursor-pointer hover:text-slate-900 transition-colors">
                        <Download className="h-3.5 w-3.5 rotate-180 text-slate-600" /> Import from CSV
                        <input
                          type="file"
                          accept=".csv"
                          onChange={handleQuizCSVImport}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={addQuizQuestion}
                        className="inline-flex items-center gap-1 text-[10.5px] text-indigo-600 font-semibold cursor-pointer hover:text-indigo-700 transition-colors"
                      >
                        <PlusCircle className="h-3.5 w-3.5" /> Add Question
                      </button>
                    </div>
                  </div>

                  {quizQuestions.map((q, qIdx) => (
                    <div key={q.id || qIdx} className="space-y-3 bg-slate-50/40 p-3 rounded border border-slate-100/60 relative">
                      <button
                        type="button"
                        onClick={() => removeQuizQuestion(qIdx)}
                        className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash className="h-4 w-4" />
                      </button>

                      <div className="space-y-1.5">
                        <label className="text-[9px] font-semibold uppercase text-slate-500">Question {qIdx + 1}</label>
                        <textarea
                          rows={2}
                          required
                          placeholder="Type the question. Press Enter for a new line, for example to add code."
                          value={q.question}
                          onChange={(e) => handleQuizQuestionChange(qIdx, 'question', e.target.value)}
                          className="w-full glass-input text-[11px] py-1.5"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {q.options.map((opt: string, optIdx: number) => (
                          <div key={optIdx} className="space-y-1">
                            <span className="text-[8.5px] font-medium text-slate-400">Option {optIdx + 1}</span>
                            <input
                              type="text"
                              required
                              placeholder={`Option ${optIdx + 1}`}
                              value={opt}
                              onChange={(e) => handleQuizOptionChange(qIdx, optIdx, e.target.value)}
                              className="w-full glass-input text-[11px] py-1"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="w-1/2 space-y-1">
                        <label className="text-[8.5px] font-medium text-slate-400">Correct Answer Option</label>
                        <select
                          value={q.correctOption}
                          onChange={(e) => handleQuizQuestionChange(qIdx, 'correctOption', Number(e.target.value))}
                          className="w-full glass-input text-[11px] py-1 bg-slate-50 text-slate-700"
                        >
                          <option value={0}>Option 1</option>
                          <option value={1}>Option 2</option>
                          <option value={2}>Option 3</option>
                          <option value={3}>Option 4</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {taskType === 'coding' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Starter {LANGUAGE_INFO[taskLanguage].name} Code
                    </label>
                    <textarea
                      rows={4}
                      placeholder={LANGUAGE_INFO[taskLanguage].starter}
                      value={taskStarter}
                      onChange={(e) => setTaskStarter(e.target.value)}
                      className="w-full glass-input font-mono text-[11px] resize-none leading-normal"
                    />
                  </div>

                  {/* MULTIPLE TEST CASES BUILDER */}
                  <div className="border border-slate-100 rounded-lg p-4 space-y-4 bg-slate-50/20 max-h-[250px] overflow-y-auto">
                    <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Coding Test Cases ({codingTestCases.length})</span>
                      <button
                        type="button"
                        onClick={addTestCase}
                        className="inline-flex items-center gap-1 text-[10.5px] text-indigo-600 font-semibold cursor-pointer hover:text-indigo-700"
                      >
                        <PlusCircle className="h-3.5 w-3.5" /> Add Test Case
                      </button>
                    </div>

                    {codingTestCases.length === 0 && (
                      <div className="text-center py-6 text-slate-500 italic text-[11px]">
                        No test cases configured. This exercise will be treated as open-ended practice (compilation/execution verification only).
                      </div>
                    )}

                    {codingTestCases.map((tc, tcIdx) => (
                      <div key={tcIdx} className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/40 p-3 rounded border border-slate-100/60 relative">
                        <button
                          type="button"
                          onClick={() => removeTestCase(tcIdx)}
                          className="absolute top-2 right-2 text-slate-650 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash className="h-3.5 w-3.5" />
                        </button>
                        
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-semibold uppercase text-slate-500">Test Input (stdin) #{tcIdx + 1}</label>
                          <textarea
                            rows={3}
                            placeholder="Stdin input parameters (one per line, leave blank if none)..."
                            value={tc.input}
                            onChange={(e) => handleTestCaseChange(tcIdx, 'input', e.target.value)}
                            className="w-full glass-input text-[11px] py-1.5 font-mono resize-y leading-normal"
                          />
                        </div>
 
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-semibold uppercase text-slate-500">Expected Output #{tcIdx + 1}</label>
                          <textarea
                            rows={3}
                            required
                            placeholder="Expected console output mismatch print..."
                            value={tc.expected}
                            onChange={(e) => handleTestCaseChange(tcIdx, 'expected', e.target.value)}
                            className="w-full glass-input text-[11px] py-1.5 font-mono text-emerald-600 resize-y leading-normal"
                          />
                        </div>
                        <div className="md:col-span-2 flex items-center gap-2 pt-1 border-t border-slate-100/40">
                          <input
                            type="checkbox"
                            id={`hidden-tc-${tcIdx}`}
                            checked={tc.isHidden || false}
                            onChange={(e) => handleTestCaseChange(tcIdx, 'isHidden', e.target.checked)}
                            className="rounded border-slate-805 bg-slate-50 text-indigo-650 focus:ring-indigo-650 h-3.5 w-3.5 cursor-pointer"
                          />
                          <label htmlFor={`hidden-tc-${tcIdx}`} className="text-[10px] font-semibold text-slate-500 hover:text-slate-600 cursor-pointer select-none">
                            Mark as Hidden Test Case (Hides inputs and expected outputs from students)
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {taskType === 'cloud_lab' && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Cloud IDE Configuration Template URL</label>
                  <input
                    type="text"
                    required
                    placeholder="https://github.com/codespaces/new?repo=username/project-template"
                    value={taskCloudUrl}
                    onChange={(e) => setTaskCloudUrl(e.target.value)}
                    className="w-full glass-input text-xs"
                  />
                  <span className="text-[9px] text-slate-500 leading-normal block">Provide a pre-configured template URL to spawn codespaces containing Tomcat configuration settings.</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3.5 border-t border-slate-150 pt-4 mt-3">
              <button
                type="button"
                onClick={() => setShowTaskModal(false)}
                className="px-4 py-2 text-xs font-semibold rounded bg-slate-100 hover:bg-slate-150 border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTask}
                className="inline-flex items-center gap-1 px-5 py-2 text-xs font-bold rounded bg-primary hover:bg-primary-hover text-on-primary cursor-pointer transition-all shadow"
              >
                <Check className="h-3.5 w-3.5" />
                {savingTask ? 'Saving...' : editingTask ? 'Update Task' : 'Create Task'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REVIEW WINDOW: student's code beside its output */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 bg-console/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl glass-card p-6 relative flex flex-col justify-between max-h-[92vh] overflow-y-auto">
            <div className="space-y-4">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-sans">Check student submission</h2>
                  <p className="text-[11px] text-slate-600 font-light mt-0.5">
                    Student: <span className="font-semibold text-slate-900">{(selectedSub.profiles || {}).full_name}</span> (Roll: {(selectedSub.profiles || {}).roll_number || 'N/A'} | Year: {(selectedSub.profiles || {}).year || 'N/A'})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedSub(null)}
                  className="text-slate-600 hover:text-slate-900 text-xs cursor-pointer"
                >
                  Close [X]
                </button>
              </div>

              <div className="p-3 bg-slate-100/40 rounded-lg border border-slate-200/80 text-xs">
                <span className="font-semibold text-indigo-600 uppercase tracking-wide text-[9px] block">
                  {(selectedSub.tasks || {}).type}
                </span>
                <h4 className="text-slate-900 font-bold mt-0.5">{(selectedSub.tasks || {}).title}</h4>
              </div>

              {/* Status and score overview banner */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border border-slate-100 text-xs items-center">
                <div>
                  <span className="text-[9px] text-slate-500 uppercase tracking-wide font-semibold block">Current score</span>
                  <span className="text-lg font-extrabold text-slate-900">{selectedSub.score}%</span>
                </div>
                <div>
                  <span className="text-[9px] text-slate-500 uppercase tracking-wide font-semibold block">Evaluation Status</span>
                  <span className="mt-1.5 block">{getStatusBadge(selectedSub.status)}</span>
                </div>
              </div>

              <div className={(selectedSub.tasks || {}).type === 'coding' ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : ''}>
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-xs font-bold text-slate-800">{(selectedSub.tasks || {}).type === 'coding' ? "Student's code" : 'Submitted answer'}</h3>
                {(selectedSub.tasks || {}).type === 'cloud_lab' ? (
                  <div className="p-4 bg-slate-50/80 rounded-lg border border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-700 break-all select-all">{selectedSub.submitted_content}</span>
                    <a
                      href={selectedSub.submitted_content}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 bg-primary hover:bg-primary-hover text-on-primary rounded px-3 py-1 font-semibold text-[10.5px]"
                    >
                      Open Link
                    </a>
                  </div>
                ) : (
                  <pre className="p-4 bg-inset border border-line rounded-lg font-mono text-xs text-slate-900 overflow-auto max-h-[420px] leading-relaxed whitespace-pre">
                    {selectedSub.submitted_content}
                  </pre>
                )}
              </div>
              {(selectedSub.tasks || {}).type === 'coding' && (
                <div className="space-y-1.5 min-w-0">
                  <h3 className="text-xs font-bold text-slate-800">Program output</h3>
                  <div className="max-h-[440px] overflow-y-auto pr-1">
                    {splitFeedback(selectedSub.feedback).runs.length > 0 ? (
                      <ProgramRuns runs={splitFeedback(selectedSub.feedback).runs} />
                    ) : (
                      <p className="p-4 bg-inset border border-line rounded-lg text-xs text-slate-600 whitespace-pre-wrap break-words">
                        {selectedSub.status === 'failed'
                          ? splitFeedback(selectedSub.feedback).message || 'No output was saved.'
                          : 'No output was saved. This program was submitted before outputs were recorded.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Comment for the student</label>
                <textarea
                  placeholder="Optional. The student can read this."
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  rows={2}
                  className="w-full glass-input text-xs resize-none"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 mt-6 flex flex-wrap justify-between items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                Marks out of 100
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={reviewMarks}
                  onChange={(e) => setReviewMarks(Number(e.target.value))}
                  className="glass-input w-20 py-1.5 text-xs"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => saveReview('hold')}
                  disabled={savingReview}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white hover:bg-slate-100 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Clock className="h-4 w-4" />
                  Decide later
                </button>
                <button
                  type="button"
                  onClick={() => saveReview('reject')}
                  disabled={savingReview}
                  className="rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Needs correction
                </button>
                <button
                  type="button"
                  onClick={() => saveReview('approve_delete')}
                  disabled={savingReview}
                  className="rounded-lg border border-line bg-white hover:bg-slate-100 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Approve and delete code
                </button>
                <button
                  type="button"
                  onClick={() => saveReview('approve')}
                  disabled={savingReview}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-pine hover:bg-pine-hover disabled:opacity-60 text-on-solid px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  {savingReview ? 'Saving...' : 'Approve'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
