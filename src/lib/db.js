// All Supabase reads/writes. Rows come back in the camelCase shape the UI uses.
import { supabase } from "../supabaseClient.js";

const foodOut = (r) => ({ id: r.id, date: r.date, meal: r.meal, name: r.name, unit: r.unit,
  qty: Number(r.qty), kcal: Number(r.kcal), p: Number(r.protein), c: Number(r.carbs),
  f: Number(r.fat), fib: Number(r.fiber) });

const profileOut = (r) => r && ({ mode: r.mode, sex: r.sex, age: r.age, heightIn: r.height_in,
  currentWeight: r.current_weight, startWeight: r.start_weight, activity: r.activity,
  goalWeight: r.goal_weight, goalDate: r.goal_date, override: r.override_safety, timezone: r.timezone,
  goalSavedAt: r.updated_at || null });

export async function fetchProfile(uid) {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return profileOut(data);
}

export async function saveProfile(uid, p) {
  const row = { user_id: uid, mode: p.mode, sex: p.sex, age: p.age, height_in: p.heightIn,
    current_weight: p.currentWeight, start_weight: p.startWeight, activity: p.activity,
    goal_weight: p.goalWeight, goal_date: p.goalDate, override_safety: !!p.override, timezone: p.timezone || null,
    updated_at: new Date().toISOString() };
  const { data, error } = await supabase.from("profiles").upsert(row).select().single();
  if (error) throw error;
  return profileOut(data);
}

export async function fetchWeighIns(uid) {
  const { data, error } = await supabase.from("weigh_ins").select("*").eq("user_id", uid).order("date");
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, date: r.date, weight: Number(r.weight) }));
}

export async function addWeighIn(uid, w) {
  const { data, error } = await supabase.from("weigh_ins")
    .insert({ user_id: uid, date: w.date, weight: w.weight }).select().single();
  if (error) throw error;
  return { id: data.id, date: data.date, weight: Number(data.weight) };
}

export async function fetchFood(uid, date) {
  const { data, error } = await supabase.from("food_log").select("*")
    .eq("user_id", uid).eq("date", date).order("created_at");
  if (error) throw error;
  return (data || []).map(foodOut);
}

export async function addFood(uid, e) {
  const { data, error } = await supabase.from("food_log").insert({
    user_id: uid, date: e.date, meal: e.meal, name: e.name, unit: e.unit, qty: e.qty,
    kcal: e.kcal, protein: e.p, carbs: e.c, fat: e.f, fiber: e.fib,
  }).select().single();
  if (error) throw error;
  return foodOut(data);
}

// Several foods at once (a saved meal, or a copied day): all of them are saved, or none.
export async function addFoods(uid, list) {
  const { data, error } = await supabase.from("food_log").insert(list.map((e) => ({
    user_id: uid, date: e.date, meal: e.meal, name: e.name, unit: e.unit, qty: e.qty,
    kcal: e.kcal, protein: e.p, carbs: e.c, fat: e.f, fiber: e.fib,
  }))).select();
  if (error) throw error;
  return (data || []).map(foodOut);
}

export async function deleteFood(id) {
  const { error } = await supabase.from("food_log").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchCardio(uid, date) {
  const { data, error } = await supabase.from("cardio_log").select("*")
    .eq("user_id", uid).eq("date", date).order("created_at");
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, date: r.date, activity: r.activity,
    detail: r.detail, kcal: Number(r.kcal) }));
}

export async function addCardio(uid, e) {
  const { data, error } = await supabase.from("cardio_log").insert({
    user_id: uid, date: e.date, activity: e.activity, detail: e.detail, kcal: e.kcal,
  }).select().single();
  if (error) throw error;
  return { id: data.id, date: data.date, activity: data.activity, detail: data.detail, kcal: Number(data.kcal) };
}

export async function deleteCardio(id) {
  const { error } = await supabase.from("cardio_log").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchRecentFoods(uid, limit = 8) {
  const { data, error } = await supabase.from("food_log").select("*")
    .eq("user_id", uid).order("created_at", { ascending: false }).limit(80);
  if (error) throw error;
  const seen = new Set(), out = [];
  for (const r of data || []) {
    const key = (r.name || "") + "|" + (r.unit || "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(foodOut(r));
    if (out.length >= limit) break;
  }
  return out;
}

/* ---- Strength sets. The app works from a copy on the device (lib/liftLog.js)
   and keeps the account in step with it through these calls. ---- */
const liftCount = (s) => (Array.isArray(s.reps) ? s.reps.length : s.n ?? 0);
const liftOut = (r) => ({
  rid: r.id, lift: r.lift, ts: r.performed_at || r.created_at,
  weightLb: r.weight == null ? null : Number(r.weight),
  n: r.reps ?? 0, ok: r.ok_reps ?? r.reps ?? 0, good: r.good_reps ?? r.ok_reps ?? r.reps ?? 0,
  source: r.source || "coach", reps: Array.isArray(r.details) ? r.details : null,
});
const liftIn = (s) => ({
  lift: s.lift, weight: s.weightLb > 0 ? s.weightLb : null,
  reps: liftCount(s), ok_reps: s.ok ?? liftCount(s), good_reps: s.good ?? s.ok ?? liftCount(s),
  source: s.source || "coach", details: Array.isArray(s.reps) ? s.reps : null, performed_at: s.ts,
});
// a table (or one of its newer columns) isn't there: its migration hasn't been run
const liftTableMissing = (e) => !!e && (e.code === "PGRST205" || e.code === "PGRST204" || e.code === "42P01" || e.code === "42703" || /schema cache|does not exist/i.test(e.message || ""));

// Never throws. status: "ok" | "off" (database not updated yet) | "offline" (couldn't reach it)
export async function fetchLiftSets(uid, limit = 500) {
  try {
    const { data, error } = await supabase.from("lift_sets").select("*").eq("user_id", uid)
      .order("performed_at", { ascending: false }).limit(limit);
    if (error) return { status: liftTableMissing(error) ? "off" : "offline", sets: [] };
    return { status: "ok", sets: (data || []).map(liftOut) };
  } catch { return { status: "offline", sets: [] }; }
}
export async function addLiftSet(uid, s) {
  const { data, error } = await supabase.from("lift_sets").insert({ user_id: uid, ...liftIn(s) }).select().single();
  if (error) throw error;
  return liftOut(data);
}
export async function updateLiftSet(rid, s) {
  const { error } = await supabase.from("lift_sets").update({ weight: s.weightLb > 0 ? s.weightLb : null, good_reps: s.good ?? null }).eq("id", rid);
  if (error) throw error;
}
export async function deleteLiftSet(rid) {
  const { error } = await supabase.from("lift_sets").delete().eq("id", rid);
  if (error) throw error;
}

// Full-history reads used by "Export my data".
export async function fetchAllLiftSets(uid) {
  const { data, error } = await supabase.from("lift_sets").select("*").eq("user_id", uid).order("created_at");
  if (error) throw error;
  return (data || []).map(liftOut);
}
export async function fetchAllFood(uid) {
  const { data, error } = await supabase.from("food_log").select("*").eq("user_id", uid).order("date");
  if (error) throw error;
  return (data || []).map(foodOut);
}
export async function fetchAllCardio(uid) {
  const { data, error } = await supabase.from("cardio_log").select("*").eq("user_id", uid).order("date");
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, date: r.date, activity: r.activity, detail: r.detail, kcal: Number(r.kcal) }));
}

// Every cardio entry, newest first, for the Exercise tab's History page.
export async function fetchCardioHistory(uid) {
  const { data, error } = await supabase.from("cardio_log").select("*").eq("user_id", uid)
    .order("date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, date: r.date, activity: r.activity, detail: r.detail, kcal: Number(r.kcal), createdAt: r.created_at || "" }));
}

/* ---- Day-by-day numbers for the week view, streak and measured maintenance ---- */
// Supabase returns at most 1000 rows per request, so long logs are read in pages.
async function allPages(make) {
  const out = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await make().range(at, at + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}
export async function fetchDayRows(uid, from) {
  const [food, cardio] = await Promise.all([
    allPages(() => supabase.from("food_log").select("id,date,qty,kcal,protein,carbs,fat,fiber").eq("user_id", uid).gte("date", from).order("date").order("id")),
    allPages(() => supabase.from("cardio_log").select("id,date,kcal").eq("user_id", uid).gte("date", from).order("date").order("id")),
  ]);
  return { food: food.map(foodOut), cardio: cardio.map((r) => ({ id: r.id, date: r.date, kcal: Number(r.kcal) })) };
}

/* ---- Saved meals + water (migration_add_meals_water.sql) ---- */
const mealOut = (r) => ({ id: r.id, name: r.name, items: Array.isArray(r.items) ? r.items : [] });
// available is false until the two tables exist; the app then hides both features.
export async function fetchExtras(uid, date) {
  const [m, w] = await Promise.all([
    supabase.from("saved_meals").select("*").eq("user_id", uid).order("created_at"),
    supabase.from("water_log").select("*").eq("user_id", uid).eq("date", date).maybeSingle(),
  ]);
  const bad = m.error || w.error;
  if (bad) {
    if (m.status === 404 || w.status === 404 || liftTableMissing(m.error) || liftTableMissing(w.error)) return { available: false, meals: [], waterMl: 0 };
    throw bad;
  }
  return { available: true, meals: (m.data || []).map(mealOut), waterMl: Number(w.data?.ml) || 0 };
}
export async function addSavedMeal(uid, name, items) {
  const { data, error } = await supabase.from("saved_meals").insert({ user_id: uid, name, items }).select().single();
  if (error) throw error;
  return mealOut(data);
}
export async function deleteSavedMeal(id) {
  const { error } = await supabase.from("saved_meals").delete().eq("id", id);
  if (error) throw error;
}
export async function saveWater(uid, date, ml) {
  const { error } = await supabase.from("water_log").upsert({ user_id: uid, date, ml });
  if (error) throw error;
}
export async function fetchAllWater(uid) {
  const { data, error } = await supabase.from("water_log").select("date,ml").eq("user_id", uid).order("date");
  if (error) throw error;
  return data || [];
}
export async function fetchSavedMeals(uid) {
  const { data, error } = await supabase.from("saved_meals").select("*").eq("user_id", uid).order("created_at");
  if (error) throw error;
  return (data || []).map(mealOut);
}

/* ---- Workout routines (migration_add_routines_reminders.sql) ---- */
const routineOut = (r) => ({ id: r.id, name: r.name, days: r.days || [], items: Array.isArray(r.items) ? r.items : [], lastDone: r.last_done || null });
export async function fetchRoutines(uid) {
  const { data, error, status } = await supabase.from("routines").select("*").eq("user_id", uid).order("created_at");
  if (error) {
    if (status === 404 || liftTableMissing(error)) return { available: false, list: [] };
    throw error;
  }
  return { available: true, list: (data || []).map(routineOut) };
}
// r.id null = a new one
export async function saveRoutine(uid, r) {
  const row = { name: r.name, days: r.days, items: r.items, last_done: r.lastDone || null };
  const q = r.id ? supabase.from("routines").update(row).eq("id", r.id) : supabase.from("routines").insert({ user_id: uid, ...row });
  const { data, error } = await q.select().single();
  if (error) throw error;
  return routineOut(data);
}
export async function deleteRoutine(id) {
  const { error } = await supabase.from("routines").delete().eq("id", id);
  if (error) throw error;
}

/* ---- Reminders: times + the devices to notify ---- */
export async function fetchReminders(uid) {
  const { data, error, status } = await supabase.from("reminders").select("*").eq("user_id", uid).maybeSingle();
  if (error) { if (status === 404 || liftTableMissing(error)) return { available: false }; throw error; }
  return { available: true, weigh: data?.weigh_at || "", food: data?.food_at || "", workout: data?.workout_at || "" };
}
export async function saveReminders(uid, { weigh, food, workout, tz, lang }) {
  const { error } = await supabase.from("reminders").upsert({ user_id: uid, tz, lang, weigh_at: weigh || null, food_at: food || null, workout_at: workout || null });
  if (error) throw error;
}
export async function savePushSub(uid, sub) {
  const { error } = await supabase.from("push_subs").upsert({ user_id: uid, endpoint: sub.endpoint, keys: sub.keys });
  if (error) throw error;
}
export async function deletePushSub(uid, endpoint) {
  const { error } = await supabase.from("push_subs").delete().eq("user_id", uid).eq("endpoint", endpoint);
  if (error) throw error;
}

/* ---- Goal sessions (see lib/sessions.js) ---- */
const sessionOut = (r) => ({ id: r.id, mode: r.mode, startDate: r.start_date, startWeight: Number(r.start_weight),
  goalWeight: r.goal_weight == null ? null : Number(r.goal_weight), goalDate: r.goal_date,
  endDate: r.end_date, endWeight: r.end_weight == null ? null : Number(r.end_weight) });
const sessionIn = (s) => {
  const row = {};
  if ("mode" in s) row.mode = s.mode;
  if ("startDate" in s) row.start_date = s.startDate;
  if ("startWeight" in s) row.start_weight = s.startWeight;
  if ("goalWeight" in s) row.goal_weight = s.goalWeight;
  if ("goalDate" in s) row.goal_date = s.goalDate;
  if ("endDate" in s) row.end_date = s.endDate;
  if ("endWeight" in s) row.end_weight = s.endWeight;
  return row;
};

// { available, sessions }. available is false when the goal_sessions table has
// not been created yet (migration_add_goal_sessions.sql) — the app then behaves
// as it did before sessions existed instead of failing to load. Any other
// failure (no signal, server hiccup) throws like every other read, so a passing
// glitch can't make the app think sessions are switched off.
export async function fetchGoalSessions(uid) {
  const { data, error, status } = await supabase.from("goal_sessions").select("*").eq("user_id", uid).order("start_date");
  if (error) {
    if (status === 404 || liftTableMissing(error)) return { available: false, sessions: [] };
    throw error;
  }
  return { available: true, sessions: (data || []).map(sessionOut) };
}
export async function createGoalSession(uid, s) {
  const { data, error } = await supabase.from("goal_sessions").insert({ user_id: uid, ...sessionIn(s) }).select().single();
  if (error) throw error;
  return sessionOut(data);
}
export async function updateGoalSession(id, patch) {
  const { data, error } = await supabase.from("goal_sessions").update(sessionIn(patch)).eq("id", id).select().single();
  if (error) throw error;
  return sessionOut(data);
}

export async function deleteGoalSession(id) {
  const { error } = await supabase.from("goal_sessions").delete().eq("id", id);
  if (error) throw error;
}

// Date-range reads used by a session export (to = null means "up to now").
export async function fetchFoodRange(uid, from, to) {
  let q = supabase.from("food_log").select("*").eq("user_id", uid).gte("date", from);
  if (to) q = q.lte("date", to);
  const { data, error } = await q.order("date").order("created_at");
  if (error) throw error;
  return (data || []).map(foodOut);
}
export async function fetchCardioRange(uid, from, to) {
  let q = supabase.from("cardio_log").select("*").eq("user_id", uid).gte("date", from);
  if (to) q = q.lte("date", to);
  const { data, error } = await q.order("date").order("created_at");
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, date: r.date, activity: r.activity, detail: r.detail, kcal: Number(r.kcal) }));
}
