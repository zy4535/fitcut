import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Home, Utensils, Scale, Settings, TrendingUp, TrendingDown, Dumbbell } from "lucide-react";
import { C, FONT_DISPLAY, FONT_BODY, page, shell, scroll, Splash } from "./components/ui.jsx";
import { deriveTargets, todayStr, setTimezone } from "./lib/calc.js";
import * as db from "./lib/db.js";
import { t, dateLocale } from "./lib/i18n.js";
import { usePrefs } from "./lib/prefs.js";
import { activeSession, pastSessions, previousSession, sessionWeighIns, planNewSession, planBackfill, planEditSession } from "./lib/sessions.js";
import Today from "./components/Today.jsx";
import Food from "./components/Food.jsx";
import Weight from "./components/Weight.jsx";
import Setup from "./components/Setup.jsx";
import Exercise from "./components/Exercise.jsx"
import { setLiftUser, syncSets } from "./lib/liftLog.js"

export default function Tracker({ session }) {
  const uid = session.user.id;
  usePrefs();
  const [tab, setTab] = useState("today");
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState(null);
  const [weighIns, setWeighIns] = useState([]);
  const [food, setFood] = useState([]);
  const [cardio, setCardio] = useState([]);
  const [recentFoods, setRecentFoods] = useState([]);
  const [sessions, setSessions] = useState([]);        // goal sessions (lib/sessions.js)
  const [sessionsOn, setSessionsOn] = useState(false); // false until the goal_sessions table exists
  const backfilling = useRef(false);

  setTimezone(profile?.timezone || null);   // day resets in the user's chosen zone
  setLiftUser(uid);                         // strength sets on this device belong to this account
  useEffect(() => { syncSets(); }, [uid]);  // ...and are copied to it in the background
  const today = todayStr();

  const reload = useCallback(async () => {
    const [p, w, fl, cl, rf, gs] = await Promise.all([
      db.fetchProfile(uid), db.fetchWeighIns(uid), db.fetchFood(uid, today), db.fetchCardio(uid, today), db.fetchRecentFoods(uid),
      db.fetchGoalSessions(uid),
    ]);
    let list = gs.sessions;
    // Sessions just switched on for someone who already has a goal: everything so
    // far becomes their first session, so nothing changes until they start a new one.
    if (gs.available && list.length === 0 && !backfilling.current) {
      const first = planBackfill({ profile: p, weighIns: w, today });
      if (first) {
        backfilling.current = true;
        try { list = [await db.createGoalSession(uid, first)]; }
        catch { list = (await db.fetchGoalSessions(uid)).sessions; }   // another device got there first
        finally { backfilling.current = false; }
      }
    }
    setProfile(p); setWeighIns(w); setFood(fl); setCardio(cl); setRecentFoods(rf);
    setSessions(list); setSessionsOn(gs.available);
  }, [uid, today]);

  useEffect(() => { reload().catch(() => {}).finally(() => setLoaded(true)); }, [reload]);

  // Keep devices fresh: refetch when the tab/window regains focus.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") reload().catch(() => {}); };   // offline: keep what is on screen
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [reload]);

  const latestWeighIn = weighIns.length ? weighIns[weighIns.length - 1].weight : null;
  const targets = useMemo(() => deriveTargets(profile, latestWeighIn), [profile, latestWeighIn]);
  const eaten = food.reduce((s, x) => s + x.kcal * x.qty, 0);
  const burned = cardio.reduce((s, x) => s + x.kcal, 0);
  const proteinEaten = food.reduce((s, x) => s + x.p * x.qty, 0);
  const carbsEaten = food.reduce((s, x) => s + x.c * x.qty, 0);
  const fatEaten = food.reduce((s, x) => s + x.f * x.qty, 0);
  const fiberEaten = food.reduce((s, x) => s + (x.fib || 0) * x.qty, 0);
  const latestWeight = latestWeighIn ?? profile?.currentWeight ?? 160;

  const current = sessionsOn ? activeSession(sessions) : null;                 // the session in progress
  const shownWeighIns = useMemo(() => sessionWeighIns(weighIns, current), [weighIns, current]);

  // The whole app takes its colour temperature from the phase: cool for a cut, warm for a bulk.
  const mode = targets?.mode || profile?.mode || "cut";
  useEffect(() => { document.documentElement.dataset.mode = mode; }, [mode]);

  // handlers
  // Saving the goal. opts.newSessionOn (a date) starts a new goal session from that day;
  // without it the session in progress is kept and only its goal is updated.
  const onSaveProfile = async (p, opts = {}) => {
    if (!sessionsOn) { setProfile(await db.saveProfile(uid, p)); return; }
    if (current && !opts.newSessionOn) {
      const saved = await db.saveProfile(uid, { ...p, startWeight: current.startWeight });
      const updated = await db.updateGoalSession(current.id, { mode: p.mode, goalWeight: p.goalWeight, goalDate: p.goalDate });
      setProfile(saved);
      setSessions((l) => l.map((s) => (s.id === updated.id ? updated : s)));
      return;
    }
    const plan = planNewSession({ active: current, weighIns, form: p, startDate: opts.newSessionOn || today });
    let list = sessions;
    if (plan.close) {
      const closed = await db.updateGoalSession(plan.close.id, { endDate: plan.close.endDate, endWeight: plan.close.endWeight });
      list = list.map((s) => (s.id === closed.id ? closed : s));
    }
    const created = await db.createGoalSession(uid, plan.create);
    list = [...list, created];
    const saved = await db.saveProfile(uid, { ...p, startWeight: plan.create.startWeight });
    let ws = weighIns;
    if (plan.addWeighIn) {
      const w = await db.addWeighIn(uid, plan.addWeighIn);
      ws = [...weighIns, w].sort((a, b) => a.date.localeCompare(b.date));
    }
    setSessions(list); setProfile(saved); setWeighIns(ws);
  };
  // Change the goal in progress in place: start date / start weight / goal weight /
  // target date. No new session; a moved start date also moves where the previous one ends.
  const onEditGoal = async (edit) => {
    const plan = planEditSession({ sessions: sessionsOn ? sessions : [], weighIns, edit, today });
    if (!plan.ok) throw new Error(plan.error);
    try {
      let list = sessions;
      if (plan.prev) {
        const before = await db.updateGoalSession(plan.prev.id, plan.prev.patch);
        list = list.map((s) => (s.id === before.id ? before : s));
      }
      if (plan.patch) {
        const updated = await db.updateGoalSession(current.id, plan.patch);
        list = list.map((s) => (s.id === updated.id ? updated : s));
      }
      const saved = await db.saveProfile(uid, { ...profile, ...plan.profile });
      setSessions(list); setProfile(saved);
    } catch (e) { reload().catch(() => {}); throw e; }
  };
  // Delete the goal in progress. Logs are never touched.
  //   reopen: true  -> the previous session becomes the one in progress again
  //   otherwise     -> there is no goal until a new one is saved
  const onDeleteGoal = async ({ reopen = false } = {}) => {
    const before = sessionsOn ? previousSession(sessions) : null;
    try {
      let list = sessions;
      // the current session goes first: only one session may be in progress at a time
      if (current) { await db.deleteGoalSession(current.id); list = list.filter((s) => s.id !== current.id); }
      let saved;
      if (reopen && before) {
        const again = await db.updateGoalSession(before.id, { endDate: null, endWeight: null });
        list = list.map((s) => (s.id === again.id ? again : s));
        saved = await db.saveProfile(uid, { ...profile, mode: before.mode, goalWeight: before.goalWeight, goalDate: before.goalDate, startWeight: before.startWeight });
      } else {
        saved = await db.saveProfile(uid, { ...profile, goalWeight: null, goalDate: null });
      }
      setSessions(list); setProfile(saved);
      return saved;
    } catch (e) { reload().catch(() => {}); throw e; }
  };
  const onAddFood = async (e) => {
    const saved = await db.addFood(uid, e);
    setFood((l) => [...l, saved]);
    db.fetchRecentFoods(uid).then(setRecentFoods).catch(() => {});
    return saved;
  };
  const onDelFood = async (id) => { setFood((l) => l.filter((x) => x.id !== id)); await db.deleteFood(id); };
  const onAddCardio = async (e) => { const saved = await db.addCardio(uid, e); setCardio((l) => [...l, saved]); };
  const onDelCardio = async (id) => { setCardio((l) => l.filter((x) => x.id !== id)); await db.deleteCardio(id); };
  const onAddWeigh = async (w) => {
    const saved = await db.addWeighIn(uid, w);
    setWeighIns((l) => [...l, saved].sort((a, b) => a.date.localeCompare(b.date)));
  };

  if (!loaded) return <Splash />;

  return (
    <div style={page}>
      <div style={shell}>
        <header className="fc-top">
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, letterSpacing: "-0.02em", fontSize: 20 }}>
            Fit<span className="fc-accent-text">Cut</span>
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {targets && <ModePill mode={targets.mode} />}
            <span style={{ fontFamily: FONT_BODY, fontSize: 12, color: C.muted }}>
              {new Date().toLocaleDateString(dateLocale(), { timeZone: profile?.timezone || undefined, weekday: "short", month: "short", day: "numeric" })}
            </span>
          </span>
        </header>

        <main style={scroll}>
          <div key={tab} className="fc-enter">
            {tab === "today" && <Today {...{ profile, targets, eaten, burned, proteinEaten, carbsEaten, fatEaten, fiberEaten, setTab, session: current, today }} />}
            {tab === "food" && <Food {...{ todayFood: food, recentFoods, targets, burned, addFood: onAddFood, del: onDelFood }} />}
            {tab === "weight" && <Weight {...{ weighIns: shownWeighIns, profile, addWeigh: onAddWeigh, session: current, hasPast: pastSessions(sessions).length > 0 }} />}
            {tab === "setup" && <Setup {...{ profile, save: onSaveProfile, editGoal: onEditGoal, deleteGoal: onDeleteGoal, latestWeighIn, targets, sessionsOn, sessions, weighIns, today, uid, email: session.user.email }} />}
            {tab === "exercise" && <Exercise {...{ uid, weightLb: latestWeight, todayCardio: cardio, addCardio: onAddCardio, delCardio: onDelCardio }} />}
          </div>
        </main>

        <nav className="fc-nav">
          <div className="fc-nav-pill">
            {[["today", Home, t("nav.today")], ["food", Utensils, t("nav.food")], ["exercise", Dumbbell, t("nav.exercise")], ["weight", Scale, t("nav.weight")], ["setup", Settings, t("nav.goal")]].map(([k, Icon, label]) => (
              <button key={k} onClick={() => setTab(k)} className={"fc-tab" + (tab === k ? " is-active" : "")} aria-current={tab === k ? "page" : undefined}>
                <span className="fc-tab-icon"><Icon size={19} strokeWidth={tab === k ? 2.4 : 1.8} /></span>
                <span className="fc-tab-label">{label}{k === "exercise" && <span className="fc-beta-dot">β</span>}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

function ModePill({ mode }) {
  const bulk = mode === "bulk";
  return (
    <span className="fc-mode-pill">
      {bulk ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{bulk ? t("mode.bulk") : t("mode.cut")}
    </span>
  );
}
