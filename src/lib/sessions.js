// Goal sessions: one stretch of working toward one goal (a cut, a bulk, a new target).
// Starting a new session never deletes anything: weigh-ins, food and cardio stay in
// the database, and belong to a session simply by their date. The Weight page shows
// only the session in progress; past sessions stay listed in the Goal tab for export.
//
// Everything here is plain logic with no network, so it can be tested on its own.
// A session looks like:
//   { id, mode, startDate, startWeight, goalWeight, goalDate, endDate, endWeight }
// Dates are YYYY-MM-DD, weights are pounds, and endDate is null while in progress.

const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);

const byStart = (a, b) => a.startDate.localeCompare(b.startDate);
export const activeSession = (sessions) => (sessions || []).filter((s) => !s.endDate).sort(byStart).at(-1) || null;
export const pastSessions = (sessions) => (sessions || []).filter((s) => s.endDate).sort(byStart).reverse();

export const inSession = (date, s) => date >= s.startDate && (!s.endDate || date <= s.endDate);
// Weigh-ins that belong to a session (all of them when there is no session yet).
export const sessionWeighIns = (weighIns, s) => (s ? weighIns.filter((w) => inSession(w.date, s)) : weighIns);

// Did the goal itself change (as opposed to age, activity, time zone…)?
export function goalChanged(session, form) {
  if (!session) return false;
  return (form.mode || "cut") !== (session.mode || "cut")
    || form.goalDate !== session.goalDate
    || Math.abs(Number(form.goalWeight) - Number(session.goalWeight)) > 0.05;
}

// A new session must start after the current one did, and not in the future.
export function newSessionWindow(active, today) {
  const min = active ? addDays(active.startDate, 1) : null;
  return { ok: !min || min <= today, min, max: today };
}

// Work out what starting a new session on `startDate` involves. Nothing is saved here.
//   close      -> how to end the session in progress (or null if there is none)
//   create     -> the new session
//   addWeighIn -> a weigh-in to log so the chart has its first point (or null)
// If the person already weighed in that day, that measurement is the start weight;
// otherwise the "current weight" from the form is, and it gets logged as a weigh-in.
export function planNewSession({ active, weighIns, form, startDate }) {
  const onDay = weighIns.filter((w) => w.date === startDate).at(-1) || null;
  const startWeight = onDay ? onDay.weight : Number(form.currentWeight);
  let close = null;
  if (active) {
    const endDate = addDays(startDate, -1);
    const last = weighIns.filter((w) => w.date >= active.startDate && w.date <= endDate).at(-1);
    close = { id: active.id, endDate, endWeight: last ? last.weight : active.startWeight };
  }
  return {
    close,
    create: { mode: form.mode || "cut", startDate, startWeight, goalWeight: Number(form.goalWeight), goalDate: form.goalDate },
    addWeighIn: onDay ? null : { date: startDate, weight: startWeight },
  };
}

// The session that finished most recently (the one before the session in progress), or null.
export const previousSession = (sessions) => pastSessions(sessions)[0] || null;

// The earliest and latest day the session in progress may be moved to start on:
// after the previous session began, and not in the future.
export function editWindow(sessions, today) {
  const before = previousSession(sessions);
  return { min: before ? addDays(before.startDate, 1) : null, max: today };
}

// Work out an edit to the goal in progress (start date, start weight, goal weight,
// target date). Nothing is saved here, and no new session is started.
//   patch   -> changes to the session in progress (null when there are no sessions)
//   prev    -> { id, patch } for the previous session when the start date moved, so
//              the two stay back to back (it ends the day before this one starts)
//   profile -> the goal fields to store on the profile
// { ok: false, error: "fields" | "start" } when the edit can't be applied.
export function planEditSession({ sessions, weighIns, edit, today }) {
  const startWeight = Number(edit.startWeight), goalWeight = Number(edit.goalWeight);
  if (!(startWeight > 0) || !(goalWeight > 0) || !edit.goalDate) return { ok: false, error: "fields" };
  const profile = { startWeight, goalWeight, goalDate: edit.goalDate };
  const active = activeSession(sessions);
  if (!active) return { ok: true, patch: null, prev: null, profile };
  const startDate = edit.startDate || active.startDate;
  const win = editWindow(sessions, today);
  if (startDate > win.max || (win.min && startDate < win.min)) return { ok: false, error: "start", min: win.min, max: win.max };
  let prev = null;
  const before = previousSession(sessions);
  if (before && startDate !== active.startDate) {
    const endDate = addDays(startDate, -1);
    const last = weighIns.filter((w) => w.date >= before.startDate && w.date <= endDate).at(-1);
    prev = { id: before.id, patch: { endDate, endWeight: last ? last.weight : before.startWeight } };
  }
  return { ok: true, patch: { startDate, startWeight, goalWeight, goalDate: edit.goalDate }, prev, profile };
}

// First time the feature is switched on for someone who already has a goal:
// everything so far becomes one session in progress, so nothing looks different.
export function planBackfill({ profile, weighIns, today }) {
  if (!profile || profile.goalWeight == null || !profile.goalDate) return null;
  const first = weighIns[0] || null;
  return {
    mode: profile.mode || "cut",
    startDate: first ? first.date : today,
    startWeight: first ? first.weight : Number(profile.startWeight ?? profile.currentWeight),
    goalWeight: Number(profile.goalWeight),
    goalDate: profile.goalDate,
  };
}

// Numbers for listing a session.
export function sessionSummary(s, weighIns, today) {
  const mine = sessionWeighIns(weighIns, s);
  const last = mine.at(-1);
  const endWeight = s.endDate ? (s.endWeight ?? (last ? last.weight : s.startWeight)) : (last ? last.weight : s.startWeight);
  return {
    endWeight,
    change: endWeight - s.startWeight,
    days: daysBetween(s.startDate, s.endDate || today) + 1,
    weighIns: mine.length,
  };
}

// The file a session export contains. Weights in lb, as stored.
export function sessionExport({ session, weighIns, food, cardio, email, today }) {
  const sum = sessionSummary(session, weighIns, today);
  return {
    exported_at: new Date().toISOString(),
    email: email || null,
    units: { weight: "lb", note: "Weights are in pounds, as stored, whatever the app's display setting." },
    session: {
      status: session.endDate ? "finished" : "in progress",
      mode: session.mode,
      start_date: session.startDate,
      end_date: session.endDate,
      start_weight: session.startWeight,
      end_weight: sum.endWeight,
      change: Math.round(sum.change * 100) / 100,
      goal_weight: session.goalWeight,
      goal_date: session.goalDate,
      days: sum.days,
    },
    weighIns: sessionWeighIns(weighIns, session),
    food,
    cardio,
  };
}
