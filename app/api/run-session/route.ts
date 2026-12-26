import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { isTaskAssignedToStudent } from '@/lib/task-assignment';
import { getTaskLanguage } from '@/lib/language';
import { createRunToken, getRunnerUrl } from '@/lib/runner';

export const dynamic = 'force-dynamic';

// Tells the browser where the runner is, so it can wake it before the first run.
export async function GET() {
  try {
    return NextResponse.json({ healthUrl: `${getRunnerUrl()}/api/health` });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
}

// Checks the student and task, records the run, and returns a pass for the live terminal.
export async function POST(req: Request) {
  try {
    const { studentId, taskId } = await req.json();
    if (!studentId || !taskId) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });

    const [{ data: task }, { data: profile }] = await Promise.all([
      supabase.from('tasks').select('*').eq('id', taskId).single(),
      supabase.from('profiles').select('*').eq('id', studentId).single(),
    ]);
    if (!task || task.type !== 'coding') return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    if (!profile) return NextResponse.json({ error: 'Student profile not found' }, { status: 404 });
    if (!isTaskAssignedToStudent(task, profile)) {
      return NextResponse.json({ error: 'This task is not assigned to your year or section.' }, { status: 403 });
    }

    const wsUrl = `${getRunnerUrl().replace(/^http/, 'ws')}/ws/run`;
    const token = createRunToken(getTaskLanguage(task), studentId);

    const { error: logError } = await supabase.from('submissions').insert({
      student_id: studentId,
      task_id: taskId,
      submitted_content: '[Run execution - code not saved]',
      status: 'failed', // Runs do not grade as passed
      score: 0,
      feedback: 'Console sandbox execution run.',
      is_run: true,
    });
    if (logError) console.error('Failed to log run execution:', logError.message);

    return NextResponse.json({ wsUrl, token });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Could not start the program.' }, { status: 500 });
  }
}
