# =========================================================================
# CODE RUNNER FOR RENDER: C (GCC), JAVA 17 and PYTHON 3
# The website itself runs on Vercel. This image holds only the runner, so
# all of Render's memory is available for student programs.
# =========================================================================
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libc6-dev \
    openjdk-17-jdk-headless \
    python3 \
    tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/runner
COPY runner/package.json runner/package-lock.json ./
RUN npm ci --omit=dev
COPY runner/*.mjs runner/unbuffer.c ./

# Prepare the C helper, and a cache that makes javac start faster.
RUN gcc -O1 -c unbuffer.c -o unbuffer.o \
    && mkdir -p /tmp/warm && cd /tmp/warm \
    && echo 'import java.util.*; public class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); List<Integer> l = new ArrayList<>(); for (int i = 0; i < 3; i++) l.add(i); System.out.println("ok " + l); } }' > Main.java \
    && javac -J-XX:ArchiveClassesAtExit=/opt/runner/javac.jsa -J-XX:TieredStopAtLevel=1 -J-XX:+UseSerialGC -J-Xmx96m -J-XX:-UsePerfData -proc:none Main.java \
    && cd / && rm -rf /tmp/warm && chmod a+r /opt/runner/javac.jsa \
    # Student programs may write only inside their own private folder.
    && chmod 755 /tmp /var/tmp

ENV NODE_ENV=production WORK_ROOT=/runs NODE_OPTIONS=--max-old-space-size=96
EXPOSE 4000

# The runner starts as root only so that it can give every student program its
# own unprivileged Linux user. Student code itself never runs as root.
# tini removes finished child processes.
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.mjs"]
