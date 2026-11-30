const IDLE_MS = 30 * 60 * 1000;

export function watchStudentIdle(userId: string, onExpire: () => void): () => void {
  const key = `tasmee3-activity:${userId}`;
  let lastActivity = Date.now();
  try { lastActivity = Number(sessionStorage.getItem(key)) || lastActivity; } catch { /* Memory fallback. */ }
  let expired = false;
  const check = () => {
    if (!expired && Date.now() - lastActivity >= IDLE_MS) {
      expired = true;
      onExpire();
    }
  };
  const activity = () => {
    check();
    if (expired) return;
    lastActivity = Date.now();
    try { sessionStorage.setItem(key, String(lastActivity)); } catch { /* Memory fallback. */ }
  };
  const timer = window.setInterval(check, 10000);
  const events = ['pointerdown', 'keydown'] as const;
  events.forEach(event => window.addEventListener(event, activity));
  document.addEventListener('visibilitychange', check);
  check();
  return () => {
    clearInterval(timer);
    events.forEach(event => window.removeEventListener(event, activity));
    document.removeEventListener('visibilitychange', check);
  };
}
