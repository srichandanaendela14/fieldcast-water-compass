export async function api(path, body) {
  const res = await fetch(`/api${path}`, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : {});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Please try again.');
  return data;
}
export function deviceId() {
  let id = localStorage.getItem('agriclimate-flask-device');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('agriclimate-flask-device', id); }
  return id;
}
export const formatDay = (ms, tz) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz }).format(ms);
export const formatTime = (ms, tz) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(ms);
