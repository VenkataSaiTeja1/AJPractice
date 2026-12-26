// The program's output is saved with the submission, after the feedback text,
// so that faculty can check it later without any database change.
export interface SavedRun {
  label: string;
  input?: string;
  expected?: string;
  output: string;
  error?: string;
  passed?: boolean;
}

const MARKER = '\n\n=====PROGRAM RUNS=====\n';
const MAX_TEXT = 6000;
const MAX_RUNS = 12;

const shorten = (text?: string) =>
  text && text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[... output shortened ...]` : text;

export function joinFeedback(message: string, runs: SavedRun[]): string {
  if (!runs.length) return message;
  const saved = runs.slice(0, MAX_RUNS).map((r) => ({
    ...r, input: shorten(r.input), expected: shorten(r.expected), output: shorten(r.output) || '', error: shorten(r.error),
  }));
  return `${message}${MARKER}${JSON.stringify(saved)}`;
}

export function splitFeedback(feedback?: string | null): { message: string; runs: SavedRun[] } {
  const text = feedback || '';
  const at = text.lastIndexOf(MARKER);
  if (at < 0) return { message: text, runs: [] };
  try {
    const runs = JSON.parse(text.slice(at + MARKER.length));
    return { message: text.slice(0, at), runs: Array.isArray(runs) ? runs : [] };
  } catch {
    return { message: text.slice(0, at), runs: [] };
  }
}

const hasText = (value: any) => String(value ?? '').trim() !== '';

/**
 * Which cases to run, and whether they can be graded automatically.
 * The task form adds an empty test case by default; empty ones are ignored.
 */
export function getGradingPlan(task: any): { needsReview: boolean; cases: any[] } {
  const cases = (task?.metadata?.testCases || []).filter((tc: any) => hasText(tc.input) || hasText(tc.expected));
  if (cases.some((tc: any) => hasText(tc.expected))) return { needsReview: false, cases };
  if (hasText(task?.expected_output)) return { needsReview: false, cases: [{ input: '', expected: task.expected_output }] };
  return { needsReview: true, cases };
}
