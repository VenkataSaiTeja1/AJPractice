// What each language needs to compile and run. "memory" is the RAM in MB we
// reserve for one process; "addressSpace" is the hard limit in MB (not usable for the JVM).
const UNBUFFER_OBJ = process.env.UNBUFFER_OBJ || '/opt/runner/unbuffer.o';
const JAVAC_CDS = process.env.JAVAC_CDS || '/opt/runner/javac.jsa';

export const LANGUAGES = {
  c: {
    source: 'main.c',
    compile: { cmd: ['gcc', '-O1', '-Wall', '-fdiagnostics-color=never',
      // Division by zero must stop the program on ARM servers too, not print 0.
      '-fsanitize=integer-divide-by-zero', '-fsanitize-undefined-trap-on-error',
      'main.c', UNBUFFER_OBJ, '-o', 'main', '-lm'], memory: 40, cpu: 10, nproc: 32 },
    run: { cmd: ['./main'], memory: 5, addressSpace: 64, cpu: 5, nproc: 16 },
  },
  java: {
    source: 'Main.java',
    compile: {
      cmd: ['javac', '-J-Xshare:auto', `-J-XX:SharedArchiveFile=${JAVAC_CDS}`, '-J-XX:TieredStopAtLevel=1', '-J-XX:+UseSerialGC', '-J-Xmx96m', '-J-XX:-UsePerfData', '-proc:none', 'Main.java'],
      memory: 90, cpu: 20, nproc: 64,
    },
    run: {
      cmd: ['java', '-XX:TieredStopAtLevel=1', '-XX:+UseSerialGC', '-Xms8m', '-Xmx64m', '-Xss512k', '-XX:MaxMetaspaceSize=48m', '-XX:ReservedCodeCacheSize=16m', '-XX:-UsePerfData', '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', '.', 'Main'],
      memory: 45, cpu: 8, nproc: 64,
    },
  },
  python: {
    source: 'main.py',
    compile: null,
    run: { cmd: ['python3', '-u', '-B', 'main.py'], memory: 11, addressSpace: 128, cpu: 5, nproc: 16 },
  },
};
