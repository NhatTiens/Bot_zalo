// Volatile per-listener work. The priority hint never decides whether an offer is valid.
// Count the in-flight entry against both budgets, preserve FIFO within each lane.
const hint =
  /(?:\b\d{2,5}\s*(?:k|ngh[iì]n|đ|vnđ|vnd)\b|[a-z]{1,5}\d{2,7}\b|h[oọ]c ph[ií]|gia s[uư]|l[oớ]p\s*\d|online|offline|[tT][2-7]\s*[,/])/iu;
export function intake({ limit = 100, capacity = 768 * 1024, onDrop = () => {} } = {}) {
  const fast = [],
    normal = [];
  let busy = false,
    bytes = 0,
    peak = 0,
    high = 0,
    dropped = 0,
    discarded = 0,
    admitted = 0,
    streak = 0,
    flight = 0;
  const waiters = [];
  const count = () => fast.length + normal.length + flight;
  const status = () => ({ pending: count(), bytes, peak, limit, capacity, high, dropped, discarded, admitted });
  async function drain() {
    if (busy) return;
    busy = true;
    let turns = 0;
    try {
      while (fast.length || normal.length) {
        const priority = fast.length && (!normal.length || streak < 4);
        const job = (priority ? fast : normal).shift();
        streak = priority ? streak + 1 : 0;
        flight = 1;
        try {
          job.resolve(await job.work());
        } catch (e) {
          job.reject(e);
        } finally {
          bytes -= job.size;
          flight = 0;
        }
        if (++turns % 16 === 0) await new Promise((resolve) => setImmediate(resolve));
      }
    } finally {
      busy = false;
      streak = 0;
      for (const done of waiters.splice(0)) done();
    }
  }
  function offer(input, work) {
    const text = input?.message;
    if (typeof text !== 'string' || text.length > 12000) return;
    const size = text.length * 2 + 512;
    if (count() >= limit || bytes + size > capacity) {
      dropped++;
      onDrop();
      return;
    }
    const priority = input.ocr === true || hint.test(text);
    if (priority) high++;
    admitted++;
    bytes += size;
    const done = new Promise((resolve, reject) =>
      (priority ? fast : normal).push({ work, resolve, reject, size })
    );
    peak = Math.max(peak, count());
    if (!busy) queueMicrotask(drain);
    return done;
  }
  function clear() {
    for (const job of [...fast.splice(0), ...normal.splice(0)]) {
      bytes -= job.size;
      discarded++;
      job.resolve();
    }
  }
  return {
    offer,
    status,
    clear,
    wait: () => (busy || count() ? new Promise((r) => waiters.push(r)) : Promise.resolve()),
  };
}

// Bound pending IPC writes in the personal SDK child as well as in the worker.
// Coalesce overflow reports while the IPC pipe is blocked. Never echo the dropped text.
export function sender(send) {
  let active = 0,
    missed = 0;
  return (data) => {
    if (data.kind !== 'text') return send(data);
    if (active >= 64) {
      missed++;
      return;
    }
    active++;
    const { epoch } = data;
    send(data, () => {
      active--;
      if (missed) {
        const count = missed;
        missed = 0;
        send({ kind: 'overload', count, epoch });
      }
    });
  };
}
