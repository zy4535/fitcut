// records.js — personal records and strength progress, worked out from the logged
// sets. Nothing extra is stored: delete a set and its record goes with it.
import { oneRepMax } from "./progression.js";
import { goodReps } from "./liftLog.js";
import { dayOf } from "./calc.js";

// Estimated one-rep maxes get unreliable at high reps, so only sets of up to 12 count.
const MAX_E1_REPS = 12;
export function e1rm(s) {
  const r = goodReps(s);
  return s.weightLb > 0 && r >= 1 && r <= MAX_E1_REPS ? oneRepMax(s.weightLb, r) : 0;
}
const oldestFirst = (sets) => [...sets].sort((a, b) => (Date.parse(a.ts) || 0) - (Date.parse(b.ts) || 0));

/* Ids of sets that beat everything before them for that lift: a higher estimated
   one-rep max, or for bodyweight sets more reps. A first set is a starting point,
   not a record. */
export function recordIds(sets) {
  const best = {}, out = new Set();
  for (const s of oldestFirst(sets)) {
    const weighted = s.weightLb > 0;
    const v = weighted ? e1rm(s) : goodReps(s);
    if (!(v > 0)) continue;
    const k = s.lift + (weighted ? "|w" : "|bw");
    if (best[k] == null) { best[k] = v; continue; }
    if (v > best[k] + 0.01) { best[k] = v; out.add(s.id); }
  }
  return out;
}

/* Everything the Progress page shows for one lift.
   kind "weight": points are the best estimated one-rep max of each day (lb)
   kind "reps":   points are the most reps of each day (never logged with weight) */
export function liftProgress(sets, lift) {
  const mine = oldestFirst(sets.filter((s) => s.lift === lift && goodReps(s) > 0));
  const weighted = mine.filter((s) => s.weightLb > 0);
  const kind = weighted.length ? "weight" : "reps";
  const byDay = new Map();
  for (const s of kind === "weight" ? weighted : mine) {
    const v = kind === "weight" ? e1rm(s) : goodReps(s);
    if (!(v > 0)) continue;
    const d = dayOf(s.ts);
    if (!byDay.has(d) || v > byDay.get(d).value) byDay.set(d, { date: d, value: v, set: s });
  }
  const points = [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const top = (list, f) => list.reduce((b, s) => (!b || f(s) > f(b) ? s : b), null);
  return { kind, points, sets: mine.length,
    best: top(points, (p) => p.value),
    heaviest: top(weighted, (s) => s.weightLb + goodReps(s) / 1000),
    mostReps: top(mine, (s) => goodReps(s)) };
}
// Lifts with something logged, most-trained first.
export function liftsLogged(sets) {
  const n = {};
  for (const s of sets) if (goodReps(s) > 0) n[s.lift] = (n[s.lift] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
