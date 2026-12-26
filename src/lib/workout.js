// workout.js — routines: what to lift today, and the workout in progress.
//
// A routine item is { lift, sets, reps }. Weights aren't stored in the routine:
// they come from what was lifted last time, so they move up by themselves.
// The workout in progress lives on the device, so a reload, a phone call or a
// change of tab loses nothing. Each ticked row is an ordinary logged set
// (lib/liftLog.js), so History, records and Progress see it straight away.
import { useSyncExternalStore } from "react";
import { addSet, removeSet, loadSets, goodReps } from "./liftLog.js";
import { dayOf, todayStr } from "./calc.js";
import { oneRepMax, weightForReps } from "./progression.js";
import { recordIds } from "./records.js";

export const MAX_SETS = 10;
// 0 = Sunday … 6 = Saturday, for a "YYYY-MM-DD" day
export const weekday = (iso) => new Date(iso + "T12:00:00Z").getUTCDay();

/* The sets of a lift on the last day it was trained, oldest first. */
export function lastSession(sets, lift) {
  const mine = sets.filter((s) => s.lift === lift && goodReps(s) > 0);
  if (!mine.length) return [];
  const day = mine.reduce((m, s) => (dayOf(s.ts) > m ? dayOf(s.ts) : m), "");
  return mine.filter((s) => dayOf(s.ts) === day).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
}

/* Today's weight for an item, from its last session. Weights in the person's own unit.
     last: [{ w, reps }]   w = 0 for no weight
   -> { w, why } why: "new" (never done) | "bodyweight" | "up" | "same" | "lighter"
   Every planned set hit its reps at the top weight -> one step up.
   More than 2 reps short of the target          -> the weight that should give the target.
   Otherwise                                      -> same weight again. */
export function nextWeight(item, last, step, min) {
  if (!last.length) return { w: null, why: "new" };
  const top = Math.max(...last.map((s) => s.w));
  if (!(top > 0)) return { w: null, why: "bodyweight" };
  const at = last.filter((s) => s.w === top);
  if (at.filter((s) => s.reps >= item.reps).length >= item.sets) return { w: Math.round((top + step) * 100) / 100, why: "up" };
  const best = Math.max(...at.map((s) => s.reps));
  if (best < item.reps - 2) {
    const w = Math.max(min, Math.min(top - step, Math.round(weightForReps(oneRepMax(top, best), item.reps) / step) * step));
    if (w < top) return { w: Math.round(w * 100) / 100, why: "lighter" };
  }
  return { w: top, why: "same" };
}

/* ---- the workout in progress ---- */
let uid = null, state = null;
const subs = new Set();
const key = () => `fitcut_workout_v1:${uid || "anon"}`;
function put(next) {
  state = next;
  try { if (next) localStorage.setItem(key(), JSON.stringify(next)); else localStorage.removeItem(key()); } catch {}
  subs.forEach((f) => f());
}
export function setWorkoutUser(id) {
  if (id === uid) return;
  uid = id || null;
  try { state = JSON.parse(localStorage.getItem(key())); } catch { state = null; }
}
export const activeWorkout = () => state;
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useWorkout = () => useSyncExternalStore(subscribe, () => state, () => state);

let lastId = 0;
const newId = () => (lastId = Math.max(Date.now(), lastId + 1));

/* units: { out(lb), in(w), step, min(lift) } — see Workouts.jsx */
export function startWorkout(routine, units) {
  if (state) return state;                             // one at a time
  const sets = loadSets();
  put({
    routineId: routine.id, name: routine.name, startedAt: Date.now(),
    items: routine.items.map((it) => {
      const last = lastSession(sets, it.lift).map((s) => ({ w: s.weightLb > 0 ? units.out(s.weightLb) : 0, reps: goodReps(s) }));
      const n = nextWeight(it, last, units.step, units.min(it.lift));
      const weightLb = n.w == null ? null : units.in(n.w);
      return { lift: it.lift, reps: it.reps, why: n.why, last: lastSession(sets, it.lift).map((s) => ({ weightLb: s.weightLb, reps: goodReps(s) })),
        rows: Array.from({ length: it.sets }, () => ({ weightLb, reps: it.reps, setId: null })) };
    }),
  });
  return state;
}
const edit = (i, fn) => put({ ...state, items: state.items.map((it, k) => (k === i ? { ...it, rows: fn(it.rows) } : it)) });

/* Change a row. A new weight also goes to the rows after it that aren't done yet
   and had the same weight, since that is almost always what is meant. */
export function changeRow(i, j, patch) {
  edit(i, (rows) => rows.map((r, k) => {
    if (k === j) return { ...r, ...patch };
    if ("weightLb" in patch && k > j && !r.setId && r.weightLb === rows[j].weightLb) return { ...r, weightLb: patch.weightLb };
    return r;
  }));
}
export const addRow = (i) => edit(i, (rows) => (rows.length >= MAX_SETS ? rows : [...rows, { ...rows[rows.length - 1], setId: null }]));
export const dropRow = (i) => edit(i, (rows) => (rows.length > 1 && !rows[rows.length - 1].setId ? rows.slice(0, -1) : rows));

/* Tick a row: log the set. Untick: take it back out. Returns true when it was logged. */
export function tickRow(i, j) {
  const it = state.items[i], r = it.rows[j];
  if (r.setId) { removeSet(r.setId); edit(i, (rows) => rows.map((x, k) => (k === j ? { ...x, setId: null } : x))); return false; }
  if (!(r.reps > 0)) return false;
  const id = newId();
  addSet({ id, lift: it.lift, ts: new Date(id).toISOString(), reps: null, n: r.reps, ok: r.reps, good: r.reps, weightLb: r.weightLb > 0 ? r.weightLb : null, source: "manual" });
  edit(i, (rows) => rows.map((x, k) => (k === j ? { ...x, setId: id } : x)));
  return true;
}
export const doneCount = (w) => (w ? w.items.reduce((s, it) => s + it.rows.filter((r) => r.setId).length, 0) : 0);

/* End the workout. Ticked sets are already logged; this returns the summary and clears it. */
export function finishWorkout() {
  const w = state, sets = loadSets(), records = recordIds(sets);
  const ids = new Set(w.items.flatMap((it) => it.rows.map((r) => r.setId).filter(Boolean)));
  const mine = sets.filter((s) => ids.has(s.id));
  put(null);
  return { routineId: w.routineId, name: w.name, date: todayStr(), minutes: Math.max(1, Math.round((Date.now() - w.startedAt) / 60000)), sets: mine.length,
    volumeLb: mine.reduce((s, x) => s + (x.weightLb > 0 ? x.weightLb * goodReps(x) : 0), 0),
    records: mine.filter((s) => records.has(s.id)).map((s) => ({ lift: s.lift, weightLb: s.weightLb, reps: goodReps(s) })) };
}
export const cancelWorkout = () => put(null);

/* Ready-made starting points. Days are left for the person to choose. */
const I = (lift, sets, reps) => ({ lift, sets, reps });
export const TEMPLATES = [
  { id: "full", routines: [
    { key: "fullA", items: [I("squat", 3, 5), I("bench", 3, 5), I("Barbell row", 3, 8), I("Dumbbell curl", 2, 12)] },
    { key: "fullB", items: [I("deadlift", 3, 5), I("Overhead press", 3, 5), I("pullup", 3, 8), I("Leg press", 2, 12)] } ] },
  { id: "ppl", routines: [
    { key: "push", items: [I("bench", 4, 6), I("Overhead press", 3, 8), I("Incline press", 3, 10), I("Lateral raise", 3, 15), I("Triceps pushdown", 3, 12)] },
    { key: "pull", items: [I("deadlift", 3, 5), I("pullup", 3, 8), I("Barbell row", 3, 8), I("Seated row", 3, 12), I("Dumbbell curl", 3, 12)] },
    { key: "legs", items: [I("squat", 4, 6), I("Romanian deadlift", 3, 8), I("Leg press", 3, 12), I("Leg curl", 3, 12), I("Calf raise", 4, 15)] } ] },
  { id: "ul", routines: [
    { key: "upper", items: [I("bench", 4, 6), I("Barbell row", 4, 8), I("Overhead press", 3, 8), I("Lat pulldown", 3, 10), I("Dumbbell curl", 2, 12)] },
    { key: "lower", items: [I("squat", 4, 6), I("Romanian deadlift", 3, 8), I("Leg press", 3, 10), I("Leg curl", 3, 12), I("Calf raise", 3, 15)] } ] },
];
