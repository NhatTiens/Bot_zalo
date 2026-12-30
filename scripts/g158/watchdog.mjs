// Supervise only an opted-in managed Windows instance. Child-reported progress, not an open TCP port.
export const retryable = new Set([
  'START_DOCKER_DESKTOP',
  'DOCKER_CONTEXT_UNAVAILABLE',
  'DB_CONTAINER_NOT_READY',
  'DB_SHUTDOWN_FAILED',
  'DB_START_FAILED',
  'DB_CONTAINER_MISSING',
  'API_NOT_READY',
]);
export function budget(now = Date.now) {
  const times = [];
  return {
    request(reason) {
      const t = now();
      while (times.length && t - times[0] >= 900000) times.shift();
      if (
        !['HUNG', 'CRASH', 'WORKER_DOWN', 'API_DOWN', 'MEMORY', 'WAIT_DOCKER', 'STALLED'].includes(reason) ||
        times.length >= 3
      )
        return null;
      const wait = [5000, 15000, 45000][times.length];
      times.push(t);
      return wait;
    },
  };
}
export function watchdog({ now = Date.now } = {}) {
  let ready = false,
    last = 0,
    draining = false,
    reason = null,
    requested = 0,
    stopping = false;
  function message(m) {
    if (stopping || !m) return;
    if (m.kind === 'ready') {
      ready = true;
      last = now();
    }
    if (m.kind === 'pulse' && ready) last = now();
    if (m.kind === 'closing') draining = true;
    if (m.kind === 'recover' && ready && ['WORKER_DOWN', 'API_DOWN', 'MEMORY', 'STALLED'].includes(m.reason))
      reason = m.reason;
    if (m.kind === 'failed' && retryable.has(m.code) && !reason) reason = 'WAIT_DOCKER';
  }
  return {
    message,
    stop() {
      stopping = true;
    },
    check() {
      if (!ready || stopping || draining) return;
      const t = now();
      if (!requested && t - last >= 90000) {
        requested = t;
        reason = 'HUNG';
        return 'request';
      }
      if (requested && t - requested >= 60000) return 'terminate';
    },
    exit(code) {
      if (stopping) return null;
      if (reason) return reason;
      return ready && code !== 0 && !draining ? 'CRASH' : null;
    },
  };
}

// A disabled worker that is still responding is healthy. Pressure alone may only
// recycle an idle process, never one with a pending OCR review, push or backup.
export function recoveryReason({ failures, stalled, pressure, backup, load, phone }) {
  if (backup) return null;
  if (failures.WORKER >= 4) return 'WORKER_DOWN';
  if (failures.API >= 3) return 'API_DOWN';
  if (stalled) return 'STALLED';
  if (pressure && !load.pending && !load.ocr.busy && !load.ocr.pending && !phone?.pending && !phone?.busy)
    return 'MEMORY';
  return null;
}
