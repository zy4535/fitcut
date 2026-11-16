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

/* ---- Strength: logged lift sets (weight, reps, form quality, suggestion) ---- */
const liftSetOut = (r) => ({ id: r.id, at: r.created_at, lift: r.lift,
  weight: r.weight == null ? null : Number(r.weight), reps: r.reps, okReps: r.ok_reps,
  avgSec: r.avg_sec == null ? null : Number(r.avg_sec),
  suggestion: r.suggestion, nextWeight: r.next_weight == null ? null : Number(r.next_weight) });

export async function fetchLiftSets(uid, lift, limit = 12) {
  const { data, error } = await supabase.from("lift_sets").select("*")
    .eq("user_id", uid).eq("lift", lift)
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data || []).map(liftSetOut);
}

export async function addLiftSet(uid, s) {
  const { data, error } = await supabase.from("lift_sets").insert({
    user_id: uid, lift: s.lift, weight: s.weight ?? null, reps: s.reps, ok_reps: s.okReps,
    avg_sec: s.avgSec ?? null, suggestion: s.suggestion ?? null, next_weight: s.nextWeight ?? null,
  }).select().single();
  if (error) throw error;
  return liftSetOut(data);
}

// Full-history reads used by "Export my data".
export async function fetchAllLiftSets(uid) {
  const { data, error } = await supabase.from("lift_sets").select("*").eq("user_id", uid).order("created_at");
  if (error) throw error;
  return (data || []).map(liftSetOut);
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
// as it did before sessions existed instead of failing to load.
export async function fetchGoalSessions(uid) {
  try {
    const { data, error } = await supabase.from("goal_sessions").select("*").eq("user_id", uid).order("start_date");
    if (error) return { available: false, sessions: [] };
    return { available: true, sessions: (data || []).map(sessionOut) };
  } catch { return { available: false, sessions: [] }; }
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
