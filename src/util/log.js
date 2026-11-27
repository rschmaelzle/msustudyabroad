// log.js — research logging from day one: every scene entry, hotspot, chat turn and goal, timestamped.
// Download as JSON from the top bar (⬇ log). Later: POST to a study backend instead.
export function createLog() {
  const t0 = performance.now();
  const session = (crypto.randomUUID?.() || String(Math.random()).slice(2)).slice(0, 8);
  const startedAt = new Date().toISOString();
  const events = [];
  const params = Object.fromEntries(new URLSearchParams(location.search)); // e.g. ?pid=P012&cond=A

  function event(type, data = {}) {
    events.push({ t: +((performance.now() - t0) / 1000).toFixed(2), type, ...data });
  }

  function download() {
    const blob = new Blob([JSON.stringify({ session, startedAt, params, ua: navigator.userAgent, events }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `studyabroad-${params.pid || session}-${startedAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { event, download, events, session };
}
