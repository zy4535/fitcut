// diary.js — day-by-day totals, the logging streak and the weekly numbers.
// Pure functions over the slim rows from db.fetchDayRows.
import { addDays } from "./sessions.js";

// { "2026-12-25": { kcal, p, c, f, fib, burned, foods } } — only days with something logged
export function dayTotals(food, cardio) {
  const out = {};
  const day = (d) => (out[d] ||= { kcal: 0, p: 0, c: 0, f: 0, fib: 0, burned: 0, foods: 0 });
  for (const x of food) {
    const d = day(x.date);
    d.kcal += x.kcal * x.qty; d.p += x.p * x.qty; d.c += x.c * x.qty; d.f += x.f * x.qty; d.fib += (x.fib || 0) * x.qty;
    d.foods++;
  }
  for (const x of cardio) day(x.date).burned += x.kcal;
  return out;
}

const logged = (totals, d) => (totals[d]?.foods || 0) > 0;

/* Days in a row with food logged. Today counts once something is logged; until
   then the streak is the one that ended yesterday, so it isn't "lost" at breakfast. */
export function streak(totals, today) {
  let d = logged(totals, today) ? today : addDays(today, -1), n = 0;
  while (logged(totals, d)) { n++; d = addDays(d, -1); }
  return n;
}

/* The last 7 days, oldest first, ending today. Averages leave today out (it isn't
   finished) and leave out days with no food logged (unknown, not zero). */
export function weekSummary(totals, today, proteinTarget) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6), v = totals[date];
    return { date, logged: logged(totals, date), kcal: Math.round(v?.kcal || 0), burned: Math.round(v?.burned || 0), p: Math.round(v?.p || 0) };
  });
  const done = days.filter((d) => d.logged && d.date !== today);
  const avg = (k) => (done.length ? Math.round(done.reduce((s, d) => s + d[k], 0) / done.length) : null);
  const inWeek = days.filter((d) => d.logged);
  return { days, loggedDays: inWeek.length, avgKcal: avg("kcal"), avgProtein: avg("p"), avgBurned: avg("burned"),
    proteinDays: proteinTarget ? inWeek.filter((d) => d.p >= proteinTarget).length : null };
}
