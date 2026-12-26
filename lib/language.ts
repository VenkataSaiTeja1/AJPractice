export type Language = 'c' | 'java' | 'python';

export const LANGUAGE_INFO: Record<Language, { name: string; label: string; fileName: string; starter: string; placeholder: string }> = {
  c: {
    name: 'C', label: 'C (GCC)', fileName: 'main.c', placeholder: '// Enter your C code here...',
    starter: '#include <stdio.h>\n#include <stdlib.h>\n\nint main() {\n    // Write your C & DS program here\n    printf("Hello, World!\\n");\n    return 0;\n}',
  },
  java: {
    name: 'Java', label: 'Java 17', fileName: 'Main.java', placeholder: '// Enter your Java code here...',
    starter: 'public class Main {\n    public static void main(String[] args) {\n        // Write your Java code here\n        System.out.println("Hello, World!");\n    }\n}',
  },
  python: {
    name: 'Python', label: 'Python 3', fileName: 'main.py', placeholder: '# Enter your Python code here...',
    starter: '# Write your Python program here\nprint("Hello, World!")\n',
  },
};

/** The language chosen on the task; older tasks without one use the year's default. */
export function getTaskLanguage(task: any): Language {
  const chosen = task?.metadata?.language;
  if (chosen === 'c' || chosen === 'java' || chosen === 'python') return chosen;
  return Number(task?.metadata?.year ?? task?.year) === 1 ? 'c' : 'java';
}
