// First-come-first-served resource pool. Jobs wait here instead of
// overloading the server; every waiter is told its place in the queue.
export class Pool {
  constructor(capacity) { this.capacity = capacity; this.used = 0; this.queue = []; }

  acquire(weight, { onPosition, signal } = {}) {
    weight = Math.min(weight, this.capacity);
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new Error('cancelled'));
      const job = { weight, onPosition };
      const onAbort = () => {
        const i = this.queue.indexOf(job);
        if (i >= 0) { this.queue.splice(i, 1); this.pump(); reject(new Error('cancelled')); }
      };
      job.start = () => {
        signal?.removeEventListener('abort', onAbort);
        let released = false;
        resolve(() => { if (!released) { released = true; this.used -= weight; this.pump(); } });
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.queue.push(job);
      this.pump();
    });
  }

  pump() {
    while (this.queue.length && this.used + this.queue[0].weight <= this.capacity) {
      const job = this.queue.shift();
      this.used += job.weight;
      job.start();
    }
    this.queue.forEach((job, i) => job.onPosition?.(i));
  }
}
