import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { isTaskAssignedToStudent } from '@/lib/task-assignment';
import { getTaskLanguage } from '@/lib/language';
import { isCorrectAnswer, withAnswerKeys } from '@/lib/quiz';
import { runOnRunner, RunnerUnavailableError } from '@/lib/runner';
import { getGradingPlan, joinFeedback, type SavedRun } from '@/lib/submission-output';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // grading may wait for its turn on the runner

// Helper to normalize strings for comparison
function normalizeString(str: string): string {
  return str.replace(/\r\n/g, '\n').trim();
}

export async function POST(req: Request) {
  try {
    const { studentId, taskId, submittedContent, isRun = false, stdin = '' } = await req.json();

    if (!studentId || !taskId || submittedContent === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 1. Fetch task details from database
    const { data: task, error: taskError } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', taskId)
      .single();

    if (taskError || !task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const { data: studentProfile, error: studentProfileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', studentId)
      .single();

    if (studentProfileError || !studentProfile) {
      return NextResponse.json({ error: 'Student profile not found' }, { status: 404 });
    }

    if (!isTaskAssignedToStudent(task, studentProfile)) {
      return NextResponse.json({ error: 'This task is not assigned to your year or section.' }, { status: 403 });
    }

    // 2. Enforce 1-attempt limit for quizzes
    if (task.type === 'quiz') {
      const { data: earlier, error: earlierError } = await supabase
        .from('submissions')
        .select('*')
        .eq('student_id', studentId)
        .eq('task_id', taskId)
        .order('submitted_at', { ascending: true })
        .limit(1);

      if (earlierError) {
        return NextResponse.json({ error: `Database error checking quiz limits: ${earlierError.message}` }, { status: 500 });
      }

      // Only the first attempt counts. Sending it back also helps a student whose
      // phone lost the connection after the quiz had already been saved.
      if (earlier && earlier.length > 0) {
        return NextResponse.json({ success: true, alreadySubmitted: true, submission: earlier[0] });
      }
    }

    // Handle Sandbox Runs (Console Execution only)
    if (isRun) {
      try {
        const graded = await runOnRunner(getTaskLanguage(task), submittedContent, [stdin]);
        const run = graded.compileError !== null
          ? { stdout: '', stderr: graded.compileError, code: graded.compileCode ?? 1 }
          : graded.results[0];
        const runResult = { run };

        // Save execution to submissions table as a run log to count towards the 7-execution limit
        const { error: runLogErr } = await supabase
          .from('submissions')
          .insert({
            student_id: studentId,
            task_id: taskId,
            submitted_content: '[Run execution - code not saved]',
            status: 'failed', // Runs do not grade as passed
            score: 0,
            feedback: 'Console sandbox execution run.',
            is_run: true
          });

        if (runLogErr) {
          console.error('Failed to log run execution:', runLogErr.message);
        }

        return NextResponse.json(runResult);

      } catch (err: any) {
        return NextResponse.json({ error: `Run execution compiler error: ${err.message}` }, { status: 500 });
      }
    }

    // Handle Submissions
    let status: 'passed' | 'failed' | 'pending' = 'pending';
    let score = 0;
    let feedback = '';

    // Grade based on Task Type
    if (task.type === 'quiz') {
      try {
        const studentAnswers = JSON.parse(submittedContent);
        const questions = withAnswerKeys(task.metadata?.questions);
        
        let correctCount = 0;
        const totalQuestions = questions.length;

        if (totalQuestions > 0) {
          questions.forEach((q: any) => {
            if (isCorrectAnswer(studentAnswers, q)) {
              correctCount++;
            }
          });
          score = Math.round((correctCount / totalQuestions) * 100);
          status = score >= 60 ? 'passed' : 'failed';
          feedback = `Auto-graded: ${correctCount}/${totalQuestions} questions correct (${score}%).`;
        } else {
          score = 100;
          status = 'passed';
          feedback = 'Auto-graded: No questions found in quiz.';
        }
      } catch (err: any) {
        return NextResponse.json({ error: `Malformed quiz submission: ${err.message}` }, { status: 400 });
      }
    } else if (task.type === 'coding') {
      // Execute code via dynamic local/cloud Java bridge for all test cases
      try {
        let allPassed = true;
        let gradingFeedback = '';

        // With nothing to compare against, the program is run once and its output goes to faculty.
        const { needsReview, cases } = getGradingPlan(task);
        const casesToRun = cases.length > 0 ? cases : [{ input: stdin || '' }];
        const runs: SavedRun[] = [];

        // Compiled once; every test case runs in a single request.
        const graded = await runOnRunner(
          getTaskLanguage(task),
          submittedContent,
          casesToRun.map((tc: any) => tc.input || '')
        );

        if (graded.compileError !== null) {
          allPassed = false;
          gradingFeedback = `Compilation Error:\n${graded.compileError}`;
        } else {
          for (let i = 0; i < casesToRun.length; i++) {
            const tc = casesToRun[i];
            const { stdout, stderr, code } = graded.results[i];
            const testCaseIndex = i + 1;
            const matches = code === 0 && !stderr && normalizeString(tc.expected || '') === normalizeString(stdout);
            // Students can read their own feedback, so hidden cases save only the result.
            runs.push(tc.isHidden
              ? { label: `Hidden test case #${testCaseIndex}`, output: '(Hidden from students)', passed: matches }
              : {
                  label: needsReview ? `Run #${testCaseIndex}` : `Test case #${testCaseIndex}`,
                  input: tc.input || '',
                  output: stdout,
                  error: stderr || undefined,
                  ...(needsReview ? {} : { expected: tc.expected || '', passed: matches }),
                });

            if (code !== 0 || stderr) {
              allPassed = false;
              if (needsReview) {
                gradingFeedback = `Execution Error:\n${stderr || stdout}`;
              } else if (tc.isHidden) {
                gradingFeedback = `Hidden Test Case #${testCaseIndex} Execution Error: The program crashed during execution.`;
              } else {
                gradingFeedback = `Test Case #${testCaseIndex} Execution Error:\n${stderr || stdout}`;
              }
              break;
            }
            if (needsReview) continue;

            const expected = normalizeString(tc.expected || '');
            const actual = normalizeString(stdout);
            if (expected !== actual) {
              allPassed = false;
              if (tc.isHidden) {
                gradingFeedback = `Hidden Test Case #${testCaseIndex} Output Mismatch: The program output did not match expectations.`;
              } else {
                gradingFeedback = `Test Case #${testCaseIndex} Output Mismatch.\n\nInput parameters:\n"${tc.input || '(none)'}"\n\nExpected:\n"${expected}"\n\nActual:\n"${actual}"`;
              }
              break;
            }
          }
        }

        if (!allPassed) {
          status = 'failed';
          score = 0;
          feedback = gradingFeedback;
        } else if (needsReview) {
          status = 'pending';
          score = 0;
          feedback = 'Your program ran successfully. Your faculty will check the code and output and give marks.';
        } else {
          status = 'passed';
          score = 100;
          feedback = 'All checks passed successfully!';
        }
        feedback = joinFeedback(feedback, runs);

      } catch (err: any) {
        // A busy or sleeping server must not cost a student marks.
        if (err instanceof RunnerUnavailableError) {
          return NextResponse.json({ error: `Your program was NOT graded and no marks were lost. ${err.message}` }, { status: 503 });
        }
        status = 'failed';
        score = 0;
        feedback = `Auto-grading failed due to compiler execution error: ${err.message}`;
      }
    } else if (task.type === 'cloud_lab') {
      // Cloud Labs require manual review by teacher
      status = 'pending';
      score = 0;
      feedback = 'Submitted Git repository/deployment link. Awaiting teacher review.';
    }

    // 3. Save submission to Database
    const { data: submission, error: submitError } = await supabase
      .from('submissions')
      .insert({
        student_id: studentId,
        task_id: taskId,
        submitted_content: submittedContent,
        status,
        score,
        feedback,
        is_run: false
      })
      .select()
      .single();

    if (submitError) {
      return NextResponse.json({ error: `Failed to save submission: ${submitError.message}` }, { status: 500 });
    }

    // 4. Update student's overall quiz and coding scores in profiles table
    try {
      await updateStudentOverallGrades(studentId);
    } catch (gradeUpdateErr: any) {
      console.error('Error updating overall grades:', gradeUpdateErr.message);
    }

    return NextResponse.json({
      success: true,
      submission,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// Recalculates a student's overall scores after faculty review a submission.
export async function PATCH(req: Request) {
  try {
    const { studentId } = await req.json();
    if (!studentId) return NextResponse.json({ error: 'Missing studentId' }, { status: 400 });
    await updateStudentOverallGrades(studentId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Could not update scores' }, { status: 500 });
  }
}

async function updateStudentOverallGrades(studentId: string) {
  // 1. Fetch student profile to get their target year and section
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', studentId)
    .single();

  if (profileErr || !profile) {
    throw new Error(`Profile not found for student ${studentId}: ${profileErr?.message}`);
  }

  // 2. Fetch all tasks
  const { data: allTasks, error: tasksErr } = await supabase
    .from('tasks')
    .select('*');

  if (tasksErr) {
    throw new Error(`Failed to fetch tasks: ${tasksErr.message}`);
  }

  // 3. Filter tasks assigned to this student
  const studentTasks = (allTasks || []).filter(t => isTaskAssignedToStudent(t, profile));

  // 4. Fetch all real submissions by this student
  const { data: allSubmissions, error: subsErr } = await supabase
    .from('submissions')
    .select('*')
    .eq('student_id', studentId)
    .eq('is_run', false);

  if (subsErr) {
    throw new Error(`Failed to fetch submissions: ${subsErr.message}`);
  }

  // 5. Find highest score per task
  const bestSubmissions: { [key: string]: any } = {};
  (allSubmissions || []).forEach(sub => {
    if (!bestSubmissions[sub.task_id] || sub.score > bestSubmissions[sub.task_id].score) {
      bestSubmissions[sub.task_id] = sub;
    }
  });

  // Work still waiting for faculty review must not pull the average down.
  const waitingForReview = new Set(
    (allSubmissions || [])
      .filter(sub => sub.status === 'pending' && bestSubmissions[sub.task_id].status !== 'passed')
      .map(sub => sub.task_id)
  );

  const now = new Date();

  // --- QUIZ SCORE CALCULATION ---
  // Quiz tasks assigned to the student that have started
  const scheduledQuizzes = studentTasks.filter(t => {
    if (t.type !== 'quiz') return false;
    return !t.start_time || new Date(t.start_time) <= now;
  });

  const attemptedQuizzes = scheduledQuizzes.filter(t => !!bestSubmissions[t.id]);
  const attemptedQuizCount = attemptedQuizzes.length;
  const missedQuizCount = scheduledQuizzes.length - attemptedQuizCount;

  let finalQuizScore = 0;
  if (attemptedQuizCount > 0) {
    const totalQuizScoreSum = attemptedQuizzes.reduce((sum, t) => sum + (bestSubmissions[t.id].score || 0), 0);
    const averageQuizPercent = totalQuizScoreSum / attemptedQuizCount; // 0 to 100
    const averageQuizOutOf10 = averageQuizPercent / 10; // 0 to 10
    finalQuizScore = Math.max(0, averageQuizOutOf10 - missedQuizCount);
  }

  // --- CODING SCORE CALCULATION ---
  // Coding tasks assigned to the student that have started
  const scheduledCoding = studentTasks.filter(t => {
    if (t.type !== 'coding') return false;
    return !t.start_time || new Date(t.start_time) <= now;
  });

  const attemptedCoding = scheduledCoding.filter(t => !!bestSubmissions[t.id] && !waitingForReview.has(t.id));
  const attemptedCodingCount = attemptedCoding.length;

  let finalCodingScore = 0;
  if (attemptedCodingCount > 0) {
    // Average of attempted coding tasks, normalized to 10
    const totalCodingScoreSum = attemptedCoding.reduce((sum, t) => sum + (bestSubmissions[t.id].score || 0), 0);
    const averageCodingPercent = totalCodingScoreSum / attemptedCodingCount;
    finalCodingScore = averageCodingPercent / 10;
  }

  // 6. Save computed scores to profiles table
  const { error: updateErr } = await supabase
    .from('profiles')
    .update({
      overall_quiz_score: finalQuizScore,
      overall_coding_score: finalCodingScore
    })
    .eq('id', studentId);

  if (updateErr) {
    throw new Error(`Failed to update student profile scores: ${updateErr.message}`);
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get('studentId');
    const taskId = searchParams.get('taskId');
    const includeRuns = searchParams.get('includeRuns') === 'true';

    let query = supabase.from('submissions').select('*, profiles(full_name, roll_number), tasks(title, unit_number, type)');

    if (studentId) {
      query = query.eq('student_id', studentId);
    }
    if (taskId) {
      query = query.eq('task_id', taskId);
    }
    // Filter runs out by default to keep logs clean
    if (!includeRuns) {
      query = query.eq('is_run', false);
    }

    const { data, error } = await query.order('submitted_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
