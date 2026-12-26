'use client';

import React, { useMemo, useState } from 'react';
import { Check, Clock, Download, X } from 'lucide-react';
import { getStudentAssignment, isInSection, isTaskAssignedToStudent, isTaskForSection } from '@/lib/task-assignment';

type Period = 'today' | 'week' | 'all';
type Group = 'everyone' | 'complete' | 'review' | 'progress' | 'none';

interface AllTasksProgressProps {
  year: number;
  section: string;
  students: any[];
  tasks: any[];
  submissions: any[];
  onOpenSubmission: (submission: any) => void;
}

const GROUP_LABEL: Record<Group, string> = {
  everyone: 'Students',
  complete: 'Completed all',
  review: 'All submitted, needs your review',
  progress: 'Partly done',
  none: 'Not started',
};
const GROUP_COLOR: Record<Group, string> = {
  everyone: 'text-slate-900', complete: 'text-emerald-600', review: 'text-amber-600', progress: 'text-indigo-600', none: 'text-rose-600',
};
const RANK: Record<string, number> = { passed: 2, pending: 1 };
const DAY = 24 * 60 * 60 * 1000;

const givenAt = (task: any) => new Date(task.start_time || task.created_at || 0).getTime();

function inPeriod(task: any, period: Period) {
  if (period === 'all') return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = period === 'today' ? today.getTime() : today.getTime() - 6 * DAY;
  return givenAt(task) >= from && givenAt(task) < today.getTime() + DAY;
}

/** Shows which students of a branch finished every chosen task. */
export default function AllTasksProgress({ year, section, students, tasks, submissions, onOpenSubmission }: AllTasksProgressProps) {
  const [chosenPeriod, setChosenPeriod] = useState<Period | null>(null);
  const [type, setType] = useState('all');
  const [hidden, setHidden] = useState<string[]>([]);
  const [group, setGroup] = useState<Group>('everyone');

  const branchTasks = useMemo(
    () => tasks.filter((t) => isTaskForSection(t, year, section) && (type === 'all' || t.type === type)).sort((a, b) => givenAt(a) - givenAt(b)),
    [tasks, year, section, type]
  );
  // Open on today's tasks when there are any
  const period = chosenPeriod ?? (branchTasks.some((t) => inPeriod(t, 'today')) ? 'today' : 'all');
  const listed = useMemo(() => branchTasks.filter((t) => inPeriod(t, period)), [branchTasks, period]);
  const chosen = useMemo(() => listed.filter((t) => !hidden.includes(t.id)), [listed, hidden]);

  const rows = useMemo(() => {
    const best = new Map<string, any>();
    for (const sub of submissions) {
      const key = `${sub.student_id}:${sub.task_id}`;
      const old = best.get(key);
      const better = old ? (RANK[sub.status] || 0) - (RANK[old.status] || 0) || sub.score - old.score : 1;
      if (better > 0) best.set(key, sub);
    }
    return students
      .filter((s) => getStudentAssignment(s).year === year && isInSection(s, year === 3 ? 'All' : section))
      .map((student) => {
        const cells = chosen.map((task) => ({
          task,
          sub: best.get(`${student.id}:${task.id}`),
          given: isTaskAssignedToStudent(task, student),
        })).map((c) => ({ ...c, given: c.given || !!c.sub }));
        const given = cells.filter((c) => c.given).length;
        const passed = cells.filter((c) => c.sub?.status === 'passed').length;
        const waiting = cells.filter((c) => c.sub?.status === 'pending').length;
        const tried = cells.some((c) => c.sub);
        const status: Group = passed === given ? 'complete' : passed + waiting === given ? 'review' : tried ? 'progress' : 'none';
        return { student, cells, given, passed, status };
      })
      .filter((r) => r.given > 0)
      .sort((a, b) => String(a.student.roll_number).localeCompare(String(b.student.roll_number)));
  }, [students, submissions, chosen, year, section]);

  const count = (g: Group) => (g === 'everyone' ? rows.length : rows.filter((r) => r.status === g).length);
  const visible = group === 'everyone' ? rows : rows.filter((r) => r.status === group);

  const downloadCsv = () => {
    const quote = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const cellText = (c: any) => !c.given ? 'Not given' : !c.sub ? 'Not submitted'
      : c.sub.status === 'passed' ? c.sub.score : c.sub.status === 'pending' ? 'Waiting for review' : 'Failed';
    const lines = [
      ['Roll number', 'Name', 'Section', ...chosen.map((t) => t.title), 'Completed', 'Out of', 'Status'],
      ...visible.map((r) => [
        r.student.roll_number, r.student.full_name, getStudentAssignment(r.student).section,
        ...r.cells.map(cellText), r.passed, r.given, GROUP_LABEL[r.status],
      ]),
    ].map((line) => line.map(quote).join(','));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `all_tasks_year${year}_${section.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pill = (on: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${on ? 'bg-primary text-on-primary border-transparent' : 'bg-white text-slate-700 border-line hover:bg-slate-100'}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="When the tasks were given">
          <span className="text-xs font-semibold text-slate-600">Tasks given</span>
          {([['today', 'Today'], ['week', 'Last 7 days'], ['all', 'All']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setChosenPeriod(value)} className={pill(period === value)}>{label}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          Type
          <select value={type} onChange={(e) => setType(e.target.value)} className="glass-input w-auto py-1.5 text-xs cursor-pointer">
            <option value="all">All types</option>
            <option value="coding">Coding</option>
            <option value="quiz">Quiz</option>
            <option value="cloud_lab">Cloud lab</option>
          </select>
        </label>
        <button
          type="button"
          onClick={downloadCsv}
          disabled={!visible.length || !chosen.length}
          className="sm:ml-auto inline-flex items-center gap-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          <Download className="h-4 w-4" /> Download this list
        </button>
      </div>

      {listed.length === 0 ? (
        <p className="rounded-lg border border-line bg-inset p-8 text-center text-sm text-slate-600">
          No tasks were given to this branch in this period. Choose &quot;All&quot; to see older tasks.
        </p>
      ) : (
        <>
          <fieldset className="rounded-lg border border-line bg-inset p-4">
            <legend className="px-1 text-xs font-semibold text-slate-600">Count these tasks ({chosen.length} of {listed.length})</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {listed.map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(t.id)}
                    onChange={() => setHidden((h) => (h.includes(t.id) ? h.filter((id) => id !== t.id) : [...h, t.id]))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t.title}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3" role="group" aria-label="Filter students">
            {(Object.keys(GROUP_LABEL) as Group[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => setGroup(g)}
                className={`rounded-lg border p-4 text-left cursor-pointer ${group === g ? 'border-primary bg-indigo-50' : 'border-line bg-inset hover:border-slate-300'}`}
              >
                <span className={`block text-2xl font-extrabold ${GROUP_COLOR[g]}`}>{count(g)}</span>
                <span className="block text-xs font-semibold text-slate-600">{GROUP_LABEL[g]}</span>
              </button>
            ))}
          </div>

          <div className="overflow-auto max-h-[560px] rounded-lg border border-line">
            <table className="min-w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  {chosen.map((t) => {
                    const cells = rows.map((r) => r.cells.find((c) => c.task.id === t.id)).filter((c) => c?.given);
                    return (
                      <th key={t.id} className="px-3 py-3 text-center align-top min-w-[120px]">
                        <span className="block max-w-[180px] mx-auto">{t.title}</span>
                        <span className="block font-normal text-slate-600">{cells.filter((c) => c?.sub?.status === 'passed').length} of {cells.length} completed</span>
                      </th>
                    );
                  })}
                  <th className="px-4 py-3 text-center">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visible.map((r) => (
                  <tr key={r.student.id}>
                    <td className="px-4 py-2.5">
                      <span className="block font-semibold text-slate-900">{r.student.full_name}</span>
                      <span className="block font-mono text-slate-600">{r.student.roll_number}</span>
                    </td>
                    {r.cells.map((c) => (
                      <td key={c.task.id} className="px-3 py-2.5 text-center">
                        {!c.given ? <span className="text-slate-500">Not given</span>
                          : !c.sub ? <span className="text-slate-500">Not submitted</span>
                          : (
                            <button
                              type="button"
                              onClick={() => onOpenSubmission(c.sub)}
                              title="Open this submission"
                              className={`inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer ${
                                c.sub.status === 'passed' ? 'text-emerald-700' : c.sub.status === 'pending' ? 'text-amber-700' : 'text-rose-700'
                              }`}
                            >
                              {c.sub.status === 'passed' ? <><Check className="h-3.5 w-3.5" /> {c.sub.score}%</>
                                : c.sub.status === 'pending' ? <><Clock className="h-3.5 w-3.5" /> Review</>
                                : <><X className="h-3.5 w-3.5" /> Failed</>}
                            </button>
                          )}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-center font-bold text-slate-900">{r.passed} of {r.given}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-600">{chosen.length ? 'No students in this group.' : 'Tick at least one task.'}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
