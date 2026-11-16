// liftLog.js — strength sets.
//
// The app always works from a copy on the device, so logging a set is instant
// and still works with no signal in the gym. The account (Supabase table
// lift_sets) is brought into step in the background:
//   - a new or edited set is sent as soon as it is saved, and again on the next
//     sync if that failed;
//   - a sync downloads the account's sets, so they show up on other devices;
//   - a delete that couldn't reach the account is remembered and retried.
// If the lift_sets table doesn't exist yet (migration not run), everything
// simply stays on the device until it does.
//
// One entry per set:
//   { id, lift, ts, reps: [per-rep details] | null, n, ok, good, weightLb, source, rid, rev, sent }
//   n        reps counted (for sets typed in by hand, where there are no per-rep details)
//   ok       reps the coach judged complete (full range / locked out / caught)
//   good     the number the person confirmed (defaults to ok)
//   weightLb weight in pounds, like every other weight in FitCut; null = bodyweight
//   source   "coach" (camera) or "manual" (typed in)
//   rid      the row's id in the account, once it has been saved there
//   rev/sent edit counters: rev > sent means the account hasn't got the latest edit
import { fetchLiftSets, addLiftSet, updateLiftSet, deleteLiftSet } from "./db.js";
export { BODYWEIGHT_LIFTS } from "./lifts.js";

const LEGACY = "fitcut_lift_sets_v1";      // earlier versions: one list, no owner
const KEEP = 500;          // sets kept on the device
const KEEP_PATHS = 20;     // newest sets that keep their bar-path drawings on the device

let _uid = null;
let _status = "local";     // "ok" | "offline" | "off" | "local" (not checked yet)
export function setLiftUser(uid) { if (uid !== _uid) { _uid = uid || null; _status = "local"; } }
export const liftSyncStatus = () => _status;

const key = () => `fitcut_lift_sets_v2:${_uid || "anon"}`;
const goneKey = () => `fitcut_lift_gone_v1:${_uid || "anon"}`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function loadSets() {
  const mine = read(key());
  if (Array.isArray(mine)) return mine;
  // first run of this version: take over the sets earlier versions saved
  const old = read(LEGACY);
  if (!Array.isArray(old)) return [];
  if (_uid) { write(key(), old); try { localStorage.removeItem(LEGACY); } catch {} }
  return old;
}
function saveSets(all) {
  const out = all.slice(0, KEEP).map((s, i) => (i < KEEP_PATHS || !Array.isArray(s.reps) ? s
    : { ...s, reps: s.reps.map((r) => (r && r.path ? { ...r, path: undefined } : r)) }));
  write(key(), out);
  return out;
}
export function clearSets() {
  try { localStorage.removeItem(key()); localStorage.removeItem(goneKey()); localStorage.removeItem(LEGACY); } catch {}
}

export const repCount = (s) => (Array.isArray(s.reps) ? s.reps.length : s.n ?? 0);
// the reps a suggestion should be based on
export const goodReps = (s) => (Number.isFinite(s.good) ? s.good : Number.isFinite(s.ok) ? s.ok : repCount(s));
// most recent set of a lift (newest first in storage); weighted = must have a weight
export function lastSet(all, lift, weighted = false) {
  return all.find((s) => s.lift === lift && (!weighted || s.weightLb > 0)) || null;
}

/* ---- keeping the account in step ---- */
const unsent = (e) => !e.rid || (e.rev || 0) > (e.sent || 0);
const chains = new Map();          // one queue per set, so its saves reach the account in order

function push(id) {
  const uid = _uid;
  if (!uid) return Promise.resolve();
  const run = async () => {
    if (uid !== _uid) return;
    const e = loadSets().find((x) => x.id === id);
    if (!e || !unsent(e)) return;
    const rev = e.rev || 0;
    if (!e.rid) {
      const row = await addLiftSet(uid, e);
      if (uid !== _uid) return;
      const now = loadSets();
      if (!now.some((x) => x.id === id)) { rememberGone(row.rid); await flushGone(); return; }   // deleted while it was being saved
      saveSets(now.map((x) => (x.id === id ? { ...x, rid: row.rid, sent: rev } : x)));
    } else {
      await updateLiftSet(e.rid, e);
      if (uid !== _uid) return;
      saveSets(loadSets().map((x) => (x.id === id ? { ...x, sent: rev } : x)));
    }
  };
  const p = (chains.get(id) || Promise.resolve()).then(run).catch(() => {});   // a failed save is retried by the next sync
  chains.set(id, p);
  return p;
}

const loadGone = () => { const g = read(goneKey()); return Array.isArray(g) ? g : []; };
function rememberGone(rid) { write(goneKey(), [...new Set([...loadGone(), rid])]); }
async function flushGone() {
  for (const rid of loadGone()) {
    try { await deleteLiftSet(rid); write(goneKey(), loadGone().filter((x) => x !== rid)); } catch {}
  }
}

export function addSet(entry) {
  const out = saveSets([entry, ...loadSets()]);
  push(entry.id);
  return out;
}
export function updateSet(id, patch) {
  const out = saveSets(loadSets().map((s) => (s.id === id ? { ...s, ...patch, rev: (s.rev || 0) + 1 } : s)));
  push(id);
  return out;
}
export function removeSet(id) {
  const all = loadSets(), e = all.find((s) => s.id === id);
  const out = saveSets(all.filter((s) => s.id !== id));
  if (e && e.rid) { rememberGone(e.rid); flushGone(); }
  return out;
}

const when = (s) => Date.parse(s.ts) || 0;
let syncing = null;
/* Bring the device and the account into step. Never throws.
   Returns { sets, status } — status as in liftSyncStatus(). */
export function syncSets() {
  if (syncing) return syncing;
  const uid = _uid;
  syncing = (async () => {
    if (!uid) return { sets: loadSets(), status: _status };
    await Promise.all([...chains.values()]);          // let saves already under way finish
    await flushGone();
    const res = await fetchLiftSets(uid);
    if (uid !== _uid) return { sets: loadSets(), status: _status };
    _status = res.status;
    if (res.status !== "ok") return { sets: loadSets(), status: _status };

    // send what this device has that the account doesn't (oldest first)
    const sentNow = new Set();
    for (const e of [...loadSets()].reverse()) if (unsent(e)) { sentNow.add(e.id); await push(e.id); }
    if (uid !== _uid) return { sets: loadSets(), status: _status };

    const local = loadSets(), gone = new Set(loadGone());
    const byRid = new Map(local.filter((x) => x.rid).map((x) => [x.rid, x]));
    const merged = [], seen = new Set();
    for (const r of res.sets) {
      if (gone.has(r.rid)) continue;
      seen.add(r.rid);
      const mine = byRid.get(r.rid);
      // this device's copy wins if it holds an edit the download didn't include yet
      merged.push(mine && (unsent(mine) || sentNow.has(mine.id)) ? mine
        : { ...r, id: mine ? mine.id : "r" + r.rid, reps: r.reps ?? mine?.reps ?? null, rev: mine?.rev, sent: mine?.sent });
    }
    for (const x of local) {
      if (x.rid && seen.has(x.rid)) continue;
      // keep what hasn't reached the account yet, and what was sent a moment ago
      // (after the download). Anything else was deleted on another device.
      if (!x.rid || sentNow.has(x.id)) merged.push(x);
    }
    merged.sort((a, b) => when(b) - when(a));
    if (merged.some(unsent)) _status = "offline";      // something still hasn't reached the account
    return { sets: saveSets(merged), status: _status };
  })().catch(() => ({ sets: loadSets(), status: _status })).finally(() => { syncing = null; });
  return syncing;
}
