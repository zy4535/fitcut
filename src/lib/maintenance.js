// maintenance.js — what your own logs say about your maintenance calories.
//
// The formula (Mifflin-St Jeor × an activity guess) can easily be a few hundred
// kcal off for one person. Food eaten and the change on the scale pin it down:
//     maintenance = calories eaten − calories stored
//     calories stored per day = weight change per day × 3500 kcal/lb
// FitCut adds logged cardio on top of the daily budget, so logged cardio is
// taken out here; otherwise it would be counted twice.
import { addDays, daysBetween } from "./sessions.js";

const KCAL_PER_LB = 3500;
export const WINDOW = 28;          // days looked at
export const MIN_SPAN = 14;        // days between the first and last weigh-in used
export const MIN_WEIGHINS = 5;
export const MIN_FOOD_DAYS = 10;
const MIN_COVER = 0.7;             // share of the days in between that need food logged
const PARTIAL = 0.4;               // a day under 40% of the formula was probably only half logged
const MAX_SE = 350;                // kcal; noisier than this isn't worth showing
const LIMIT = 0.2;                 // further than ±20% from the formula: the logs are probably incomplete

// One point per day (several weigh-ins on a day are averaged).
function perDay(weighIns) {
  const m = new Map();
  for (const w of weighIns) { const e = m.get(w.date) || [0, 0]; e[0] += w.weight; e[1]++; m.set(w.date, e); }
  return [...m].map(([date, [s, n]]) => ({ date, weight: s / n })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* totals: from diary.dayTotals · formula: the formula's maintenance (kcal).
   -> { ok: true, kcal, se, foodDays, weighIns, lbPerWeek, avgEaten, odd }
        odd = the logs and the formula disagree so much that some food probably wasn't
              logged; the number is shown but never used for the budget
   -> { ok: false, why: "data" | "noisy", foodDays, weighIns, span } */
export function measureMaintenance({ totals, weighIns, today, formula }) {
  const from = addDays(today, -WINDOW);
  const ws = perDay(weighIns.filter((w) => w.date >= from && w.date <= today));
  const span = ws.length > 1 ? daysBetween(ws[0].date, ws[ws.length - 1].date) : 0;

  // food that could have shown up between the first and last weigh-in (never today: it isn't over)
  const eaten = [], burned = [];
  const first = ws.length ? ws[0].date : from;
  for (let d = first; d < today; d = addDays(d, 1)) {
    const v = totals[d];
    if (v && v.foods > 0 && v.kcal >= PARTIAL * formula) { eaten.push(v.kcal); burned.push(v.burned); }
  }
  const possible = Math.max(1, daysBetween(first, today));
  const base = { foodDays: eaten.length, weighIns: ws.length, span };
  if (!(formula > 0) || span < MIN_SPAN || ws.length < MIN_WEIGHINS || eaten.length < MIN_FOOD_DAYS || eaten.length / possible < MIN_COVER)
    return { ok: false, why: "data", ...base };

  // straight line through the weigh-ins: slope in lb per day, and how sure we are of it
  const xs = ws.map((w) => daysBetween(ws[0].date, w.date)), ys = ws.map((w) => w.weight), n = ws.length;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const mx = mean(xs), my = mean(ys);
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
  const sse = ys.reduce((s, y, i) => s + (y - my - slope * (xs[i] - mx)) ** 2, 0);
  const seSlope = Math.sqrt(sse / (n - 2) / sxx);
  const mEat = mean(eaten);
  const seEat = Math.sqrt(eaten.reduce((s, v) => s + (v - mEat) ** 2, 0) / (eaten.length - 1) / eaten.length);
  const se = Math.hypot(seSlope * KCAL_PER_LB, seEat);
  if (se > MAX_SE) return { ok: false, why: "noisy", ...base };

  const kcal = mEat - slope * KCAL_PER_LB - mean(burned);
  const r10 = (v) => Math.round(v / 10) * 10;
  return { ok: true, kcal: r10(kcal), se: r10(se), lbPerWeek: slope * 7, avgEaten: Math.round(mEat),
    odd: Math.abs(kcal - formula) > formula * LIMIT, ...base };
}

/* A smoothed weight line, same length as the input. At each weigh-in we fit a
   straight line to the ones around it, counting nearby days most, and read that
   line's height there. Unlike a running average it doesn't lag behind while
   weight is steadily going down (or up). */
const TAU = 7;                     // days: a weigh-in this far away counts about a third as much
export function weightTrend(weighIns) {
  const x = weighIns.map((w) => daysBetween(weighIns[0].date, w.date));
  return weighIns.map((_, i) => {
    let s = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    weighIns.forEach((w, j) => {
      const d = x[j] - x[i], k = Math.exp(-Math.abs(d) / TAU);
      s += k; sx += k * d; sy += k * w.weight; sxx += k * d * d; sxy += k * d * w.weight;
    });
    const det = s * sxx - sx * sx;
    return det > 1e-6 ? (sxx * sy - sx * sxy) / det : sy / s;
  });
}
