import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Home, Utensils, Activity, Scale, Settings, TrendingUp, TrendingDown, Dumbbell } from "lucide-react";
import { C, FONT_DISPLAY, FONT_MONO, FONT_BODY, page, shell, topbar, scroll, navbar, navBtn, Splash } from "./components/ui.jsx";
import { deriveTargets, todayStr, round, setTimezone } from "./lib/calc.js";
import * as db from "./lib/db.js";
import Today from "./components/Today.jsx";
import Food from "./components/Food.jsx";
import Cardio from "./components/Cardio.jsx";
import Weight from "./components/Weight.jsx";
import Setup from "./components/Setup.jsx";
import Exercise from "./components/Exercise.jsx"

export default function Tracker({ session }) {
  const uid = session.user.id;
  const [tab, setTab] = useState("today");
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState(null);
  const [weighIns, setWeighIns] = useState([]);
  const [food, setFood] = useState([]);
  const [cardio, setCardio] = useState([]);
  const [recentFoods, setRecentFoods] = useState([]);

  setTimezone(profile?.timezone || null);   // day resets in the user's chosen zone
  const today = todayStr();

  const reload = useCallback(async () => {
    const [p, w, fl, cl, rf] = await Promise.all([
      db.fetchProfile(uid), db.fetchWeighIns(uid), db.fetchFood(uid, today), db.fetchCardio(uid, today), db.fetchRecentFoods(uid),
    ]);
    setProfile(p); setWeighIns(w); setFood(fl); setCardio(cl); setRecentFoods(rf);
  }, [uid, today]);

  useEffect(() => { reload().finally(() => setLoaded(true)); }, [reload]);

  // Keep devices fresh: refetch when the tab/window regains focus.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") reload(); };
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

  // handlers
  const onSaveProfile = async (p) => setProfile(await db.saveProfile(uid, p));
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
        <header style={topbar}>
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, letterSpacing: "-0.02em", fontSize: 19 }}>
            Fit<span style={{ color: C.teal }}>Cut</span>
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {targets && <ModePill mode={targets.mode} />}
            <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: C.faint }}>
              {new Date().toLocaleDateString(undefined, { timeZone: profile?.timezone || undefined, weekday: "short", month: "short", day: "numeric" })}
            </span>
          </span>
        </header>

        <main style={scroll}>
          {tab === "today" && <Today {...{ profile, targets, eaten, burned, proteinEaten, carbsEaten, fatEaten, fiberEaten, setTab }} />}
          {tab === "food" && <Food {...{ todayFood: food, recentFoods, targets, burned, addFood: onAddFood, del: onDelFood }} />}
          {tab === "cardio" && <Cardio {...{ weightLb: latestWeight, todayCardio: cardio, addCardio: onAddCardio, del: onDelCardio }} />}
          {tab === "weight" && <Weight {...{ weighIns, profile, addWeigh: onAddWeigh }} />}
          {tab === "setup" && <Setup {...{ profile, save: onSaveProfile }} />}
          {tab === "exercise" && <Exercise />}
        </main>

        <nav style={navbar}>
          {[["today", Home, "Today"], ["food", Utensils, "Food"], ["cardio", Activity, "Cardio"], ["weight", Scale, "Weight"], ["setup", Settings, "Goal"], ["exercise", Dumbbell, "Exercise"]].map(([k, Icon, label]) => (
            <button key={k} onClick={() => setTab(k)} style={navBtn(tab === k)} aria-current={tab === k ? "page" : undefined}>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 26, borderRadius: 999,
                background: tab === k ? "rgba(61,214,196,0.14)" : "transparent", transition: "background-color 0.15s ease" }}>
                <Icon size={19} strokeWidth={tab === k ? 2.4 : 1.8} />
              </span>
              <span style={{ fontSize: 10, fontFamily: FONT_BODY, fontWeight: tab === k ? 600 : 400 }}>{label}{k === "exercise" && (
  <span style={{ fontSize: 8, fontWeight: 700, background: "#fbbf24",
    color: "#0b0e13", borderRadius: 4, padding: "0 3px", marginLeft: 3 }}>β</span>
)}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function ModePill({ mode }) {
  const bulk = mode === "bulk";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontFamily: FONT_MONO, fontSize: 10,
      fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", padding: "3px 8px", borderRadius: 999,
      color: bulk ? C.warn : C.good, background: bulk ? "rgba(232,179,57,0.14)" : "rgba(88,201,122,0.14)" }}>
      {bulk ? <TrendingUp size={11} /> : <TrendingDown size={11} />}{bulk ? "Bulk" : "Cut"}
    </span>
  );
}
