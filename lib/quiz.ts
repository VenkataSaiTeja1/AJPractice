/**
 * Gives every quiz question its own key for storing answers. Older quizzes can
 * contain two questions with the same id; the second one then gets "q3#2".
 */
export function withAnswerKeys(questions: any[] | undefined | null): any[] {
  const seen: Record<string, number> = {};
  return (questions || []).map((q, index) => {
    const id = String(q.id ?? `q${index + 1}`);
    seen[id] = (seen[id] || 0) + 1;
    return { ...q, key: seen[id] === 1 ? id : `${id}#${seen[id]}` };
  });
}

/** The chosen option, also for answers saved before repeated ids were told apart. */
export function getAnswer(answers: any, question: any): number | undefined {
  const value = answers?.[question.key] ?? answers?.[question.id];
  return value === undefined || value === null ? undefined : Number(value);
}

export const isCorrectAnswer = (answers: any, question: any) => getAnswer(answers, question) === Number(question.correctOption);

/** Before saving a quiz: keep existing ids, and give new ones to repeated or missing ids. */
export function withUniqueIds(questions: any[]): any[] {
  const used = new Set<string>();
  let next = Math.max(0, ...questions.map((q) => Number(/^q(\d+)$/.exec(q.id || '')?.[1] || 0)));
  return questions.map((q) => {
    const id = q.id && !used.has(q.id) ? q.id : `q${++next}`;
    used.add(id);
    return { ...q, id };
  });
}
