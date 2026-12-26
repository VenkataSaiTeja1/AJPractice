// Server-only helpers for talking to the code runner (see /runner).
import crypto from 'crypto';
import type { Language } from '@/lib/language';

export interface RunResult { stdout: string; stderr: string; code: number }
export interface GradeResult { compileError: string | null; compileCode?: number; results: RunResult[] }

/** The runner is busy or unreachable. This is never the student's fault. */
export class RunnerUnavailableError extends Error {}

export function getRunnerUrl(): string {
  const url = (process.env.COMPILER_SERVICE_URL || '').trim().replace(/\/$/, '');
  if (!url) throw new RunnerUnavailableError('COMPILER_SERVICE_URL is not configured.');
  return url;
}

/** Compiles once and runs the program for each input, stopping at the first crash. */
export async function runOnRunner(language: Language, code: string, inputs: string[]): Promise<GradeResult> {
  let res: Response;
  try {
    res = await fetch(`${getRunnerUrl()}/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-runner-key': process.env.RUNNER_SECRET || '' },
      body: JSON.stringify({ language, code, inputs }),
      signal: AbortSignal.timeout(52_000),
    });
  } catch (err) {
    if (err instanceof RunnerUnavailableError) throw err;
    throw new RunnerUnavailableError('The code runner is busy or starting up. Please try again in a minute.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 400) throw new Error(data.error || 'The program could not be run.');
  if (!res.ok) throw new RunnerUnavailableError(data.error || `The code runner returned status ${res.status}.`);
  return data;
}

/** A short-lived pass that lets one student's browser open one live terminal. */
export function createRunToken(language: Language, studentId: string): string {
  const payload = Buffer.from(JSON.stringify({ lang: language, sid: studentId, exp: Date.now() + 3 * 60_000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', process.env.RUNNER_SECRET || '').update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
