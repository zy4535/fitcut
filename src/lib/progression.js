// progression.js — what to load next, depending on what you are training for.
//
// The three goals and their rep ranges (the usual strength–endurance continuum):
//   strength       about 1–6 reps
//   muscle growth  about 8–12 reps
//   endurance      about 15 or more reps
//
// From one set (weight × reps) we estimate the heaviest single you could lift
// (Epley's formula) and from that the weight that fits each range. Rules:
//   - more reps than the range  -> heavier, but never more than +15% in one go
//   - inside the range          -> same weight, one more rep; at the top of the
//                                  range, the smallest step up
//   - a rep or two short        -> same weight, build up to the range
//   - well short of the range   -> lighter
// Pure functions, no units: pass weights in whatever unit the person uses,
// plus the smallest plate step for that unit (5 lb or 2.5 kg).

export const FOCI = [
  { id: "strength", lo: 1, hi: 6, aim: 5, restart: 3 },
  { id: "growth", lo: 8, hi: 12, aim: 10, restart: 8 },
  { id: "endurance", lo: 15, hi: 20, aim: 15, restart: 15 },
];
const MAX_JUMP = 0.15;

// Epley: 1RM = weight × (1 + reps / 30). One rep is simply the weight itself.
export function oneRepMax(weight, reps) {
  if (!(weight > 0) || !(reps > 0)) return 0;
  return reps === 1 ? weight : weight * (1 + Math.min(reps, 30) / 30);
}
export const weightForReps = (max, reps) => (reps <= 1 ? max : max / (1 + reps / 30));
const snap = (w, step) => Math.round(w / step) * step;
const tidy = (n) => Math.round(n * 100) / 100;

/* One suggestion per goal.
   Returns [{ id, lo, hi, kind, weight, delta, reps }]
     kind: "heavier" | "top" | "build" | "close" | "lighter"
     weight: what to load next · delta: change from this set · reps: what to aim for */
export function suggestLoads({ weight, reps, step = 5, min = 0 }) {
  if (!(weight > 0) || !(reps > 0)) return [];
  const max = oneRepMax(weight, reps);
  return FOCI.map((f) => {
    let kind, w = weight, target;
    if (reps > f.hi) {
      kind = "heavier";
      w = snap(Math.min(weightForReps(max, f.aim), weight * (1 + MAX_JUMP)), step);
      if (w <= weight) w = weight + step;
      target = f.aim;
    } else if (reps === f.hi) {
      kind = "top"; w = weight + step; target = f.restart;
    } else if (reps >= f.lo) {
      kind = "build"; target = reps + 1;
    } else if (reps >= f.lo - 2) {
      kind = "close"; target = f.lo;
    } else {
      kind = "lighter";
      w = snap(weightForReps(max, f.aim), step);
      if (w >= weight) w = weight - step;
      target = f.aim;
    }
    if (w < min) w = min;
    w = tidy(w);
    // nothing lighter to go to (already at the empty bar): build reps instead
    if (kind === "lighter" && w >= weight) { kind = "close"; w = weight; target = Math.min(f.lo, reps + 2); }
    return { id: f.id, lo: f.lo, hi: f.hi, kind, weight: w, delta: tidy(w - weight), reps: target };
  });
}

/* Bodyweight lifts (push-ups, pull-ups): there is no plate to change, so the
   advice is about reps, or making the movement harder or easier.
   Returns [{ id, lo, hi, kind, reps }], kind: "harder" | "build" | "close" | "easier". */
export function suggestBodyweight({ reps }) {
  if (!(reps > 0)) return [];
  return FOCI.map((f) => {
    let kind, target;
    if (reps >= f.hi) { kind = "harder"; target = f.aim; }
    else if (reps >= f.lo) { kind = "build"; target = reps + 1; }
    else if (reps >= f.lo - 4) { kind = "close"; target = f.lo; }
    else { kind = "easier"; target = f.lo; }
    return { id: f.id, lo: f.lo, hi: f.hi, kind, reps: target };
  });
}
