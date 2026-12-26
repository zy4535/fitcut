import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Download, Trash2, Check, LogOut, Pencil } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { C, FONT_DISPLAY, FONT_MONO, Card, Stat, Field, Label, Toggle, input, btnPrimary, btnGhost, rich } from "./ui.jsx";
import { ACTIVITY, deriveTargets, COMMON_TIMEZONES, deviceTimezone } from "../lib/calc.js";
import { fetchAllFood, fetchAllCardio, fetchWeighIns, fetchAllLiftSets, fetchFoodRange, fetchCardioRange, fetchAllWater, fetchSavedMeals, fetchRoutines, fetchReminders } from "../lib/db.js";
import { loadSets, clearSets } from "../lib/liftLog.js";
import RemindersCard from "./Reminders.jsx";
import { turnOff } from "../lib/push.js";
import { activeSession, pastSessions, previousSession, editWindow, planEditSession, goalChanged, newSessionWindow, planNewSession, sessionSummary, sessionExport } from "../lib/sessions.js";
import Legal from "./Legal.jsx";
import { t, tOr, dateLocale, LANG_OPTIONS } from "../lib/i18n.js";
import { usePrefs, choosePref } from "../lib/prefs.js";
import { isMetric, wOut, wIn, wUnit, hOut, hIn, hUnit, paceOut, paceUnit } from "../lib/units.js";

// Weight and height boxes: the form keeps the stored value (lb / in) and, next
// to it, the text shown in the person's units. Typing updates both; switching
// units only re-renders the text, so an untouched value is saved back exactly.
const showW = (lb) => (lb == null || lb === "" ? "" : String(wOut(+lb)));
const showH = (inch) => (inch == null || inch === "" ? "" : String(hOut(+inch)));
const boxes = (f) => ({ height: showH(f.heightIn), weight: showW(f.currentWeight), goal: showW(f.goalWeight) });

// "Nov 14" (adds the year when it isn't this year)
const fmtDay = (iso) => {
  const d = new Date(iso + "T00:00");
  const opts = { month: "short", day: "numeric" };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString(dateLocale(), opts);
};
function downloadJson(obj, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Setup({ profile, save, editGoal, deleteGoal, latestWeighIn, targets, measured = null, extrasOn = true, routinesOn = true, sessionsOn = false, sessions = [], weighIns = [], today, uid, email }) {
  const [f, setF] = useState(() => {
    const base = profile ?? {
      mode: "cut", sex: "male", age: "", heightIn: "", currentWeight: "", activity: "light",
      goalWeight: "", goalDate: "", startWeight: "", override: false, timezone: deviceTimezone(),
    };
    // a profile without a goal (it was deleted) leaves the goal boxes empty
    const clean = { ...base, goalWeight: base.goalWeight ?? "", goalDate: base.goalDate ?? "" };
    return { ...clean, txt: boxes(clean) };
  });
  const { lang, units } = usePrefs();
  const shownUnits = useRef(units);
  useEffect(() => {                          // units switched: show the same values in the new units
    if (shownUnits.current === units) return;
    shownUnits.current = units;
    setF((cur) => ({ ...cur, txt: boxes(cur) }));
  }, [units]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k, v) => setF({ ...f, [k]: v });
  // a weight/height box changed: keep the typed text, store the value in lb / in
  const setBox = (box, key, v, toStored) => setF({ ...f, [key]: v === "" ? "" : toStored(+v), txt: { ...f.txt, [box]: v } });
  const wu = wUnit(), pu = paceUnit(), kcal = t("u.kcal");
  const ready = f.age && f.heightIn && f.currentWeight && f.goalWeight && f.goalDate;
  const bulk = f.mode === "bulk";

  // Goal sessions: saving a different goal offers to start a new session (see lib/sessions.js).
  const current = sessionsOn ? activeSession(sessions) : null;
  const win = newSessionWindow(current, today);
  const [ask, setAsk] = useState(null);            // null | "auto" (goal changed) | "manual" (asked for it)
  const [startOn, setStartOn] = useState(today);
  const [savedAt, setSavedAt] = useState(0);       // shows "Goal saved" briefly
  const [goalMsg, setGoalMsg] = useState("");      // result of editing / deleting the saved goal
  const hasGoal = !!profile && profile.goalWeight != null && !!profile.goalDate;
  // The saved goal was edited or deleted from its card: bring the form below into
  // line, so a later Save doesn't put the old numbers back.
  const goalChangedTo = (g, msg) => {
    setF((cur) => {
      const next = { ...cur, goalWeight: g ? g.goalWeight : "", goalDate: g ? g.goalDate : "", startWeight: g ? g.startWeight : cur.startWeight, mode: g?.mode || cur.mode };
      return { ...next, txt: { ...cur.txt, goal: showW(next.goalWeight) } };
    });
    setAsk(null); setGoalMsg(msg);
  };

  const doSave = async (opts) => {
    if (!ready || busy) return;
    setBusy(true); setErr(null);
    try {
      setGoalMsg("");
      await save({ mode: f.mode, sex: f.sex, age: +f.age, heightIn: +f.heightIn, currentWeight: +f.currentWeight,
        activity: f.activity, goalWeight: +f.goalWeight, goalDate: f.goalDate, override: !!f.override,
        timezone: f.timezone || null,
        startWeight: f.startWeight ? +f.startWeight : +f.currentWeight }, opts);
      setAsk(null);
      const stamp = Date.now(); setSavedAt(stamp);
      setTimeout(() => setSavedAt((v) => (v === stamp ? 0 : v)), 2600);
    } catch (e) {
      setErr(e?.message || t("setup.saveErr"));
    } finally { setBusy(false); }
  };
  const commit = () => {
    if (!ready || busy) return;
    if (current && win.ok && goalChanged(current, f)) { setStartOn(today); setAsk("auto"); return; }
    doSave();
  };
  const plan = ask ? planNewSession({ active: current, weighIns, form: f, startDate: startOn }) : null;

  // Anchor the preview to the latest weigh-in (same numbers as the Today page).
  // Without this, the form's stale start weight + a shrinking day count made the
  // estimate drift upward every day as if no weight had been lost.
  const preview = ready ? deriveTargets({ mode: f.mode, sex: f.sex, age: +f.age, heightIn: +f.heightIn,
    currentWeight: +f.currentWeight, activity: f.activity, goalWeight: +f.goalWeight, goalDate: f.goalDate,
    override: f.override }, latestWeighIn ?? null, measured) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <Label>{t("prefs.language")}</Label>
        <Toggle value={lang} onChange={(v) => choosePref("language", v)} options={LANG_OPTIONS} />
        <div style={{ marginTop: 12 }}>
          <Label>{t("prefs.units")}</Label>
          <Toggle value={units} onChange={(v) => choosePref("units", v)} options={[["imperial", t("prefs.imperial")], ["metric", t("prefs.metric")]]} />
        </div>
        <div style={{ fontSize: 11, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>{t("prefs.note")}</div>
        {!extrasOn && <div style={{ fontSize: 11.5, color: C.warn, marginTop: 8, lineHeight: 1.5 }}>{t("prefs.extrasOff")}</div>}
        {!routinesOn && <div style={{ fontSize: 11.5, color: C.warn, marginTop: 8, lineHeight: 1.5 }}>{t("wo.off")}</div>}
      </Card>

      {hasGoal && <SavedGoalCard {...{ profile, latestWeighIn, targets, session: current, sessions: sessionsOn ? sessions : [], weighIns, today, editGoal, deleteGoal, onChanged: goalChangedTo }} />}
      {goalMsg && (
        <div className="fc-pop" role="status" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12.5, color: C.good, textAlign: "center", lineHeight: 1.5 }}>
          <Check size={14} style={{ flexShrink: 0 }} /> {goalMsg}
        </div>
      )}

      <Card>
        <Label>{t("setup.goalType")}</Label>
        <Toggle value={f.mode} onChange={(v) => set("mode", v)} options={[["cut", t("setup.cut")], ["bulk", t("setup.bulk")]]} />
        <div style={{ fontSize: 11, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>
          {bulk ? t("setup.bulkHelp") : t("setup.cutHelp")}
        </div>
      </Card>

      <Card>
        <Label>{t("setup.sex")}</Label>
        <Toggle value={f.sex} onChange={(v) => set("sex", v)} options={[["male", t("setup.male")], ["female", t("setup.female")]]} />
        <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
          <Field label={t("setup.age")} value={f.age} onChange={(v) => set("age", v)} />
          <Field label={t("setup.height", { hu: hUnit() })} value={f.txt.height} onChange={(v) => setBox("height", "heightIn", v, hIn)} />
        </div>
        <Label>{t("setup.activity")}</Label>
        <select value={f.activity} onChange={(e) => set("activity", e.target.value)} style={input}>
          {ACTIVITY.map((a) => <option key={a.k} value={a.k}>{tOr("activity." + a.k, a.label)}</option>)}
        </select>
        <div style={{ marginTop: 12 }}>
          <Label>{t("setup.tz")}</Label>
          <select value={f.timezone || ""} onChange={(e) => set("timezone", e.target.value)} style={input}>
            <option value="">{t("setup.tzAuto")}</option>
            {(f.timezone && !COMMON_TIMEZONES.some((o) => o.tz === f.timezone)
              ? [{ label: f.timezone.replace(/_/g, " "), tz: f.timezone }, ...COMMON_TIMEZONES]
              : COMMON_TIMEZONES
            ).map((o) => <option key={o.tz} value={o.tz}>{tOr("tz." + o.tz, o.label)}</option>)}
          </select>
        </div>
      </Card>

      <Card>
        <div style={{ display: "flex", gap: 8 }}>
          <Field label={t("setup.current", { wu })} value={f.txt.weight} onChange={(v) => setBox("weight", "currentWeight", v, wIn)} />
          <Field label={t("setup.goal", { wu })} value={f.txt.goal} onChange={(v) => setBox("goal", "goalWeight", v, wIn)} />
        </div>
        <div style={{ marginTop: 12 }}>
          <Label>{t("setup.date")}</Label>
          <input type="date" value={f.goalDate} onChange={(e) => set("goalDate", e.target.value)} style={input} />
        </div>
      </Card>

      {preview && (
        <Card>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 10 }}>{t("setup.gives")}</div>
          <div style={{ display: "flex", gap: 10 }}>
            <Stat label={bulk ? t("stat.dailyTarget") : t("stat.dailyBudget")} value={preview.budget} unit={kcal} accent={C.teal} />
            <Stat label={t("macro.protein")} value={preview.proteinTarget} unit={t("u.g")} accent={C.protein} />
            <Stat label={t("stat.pace")} value={paceOut(preview.paceLbWk)} unit={t(bulk ? "stat.paceGain" : "stat.paceLoss", { pu })} />
          </div>
          {preview.aggressive && !f.override && (
            <div style={{ marginTop: 10, fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
              {rich(t("setup.capNote", { req: paceOut(preview.requestedPaceLbWk), cap: paceOut(preview.cappedPaceLbWk), pu, wu }))}
            </div>
          )}
        </Card>
      )}

      {preview && preview.aggressive && (
        bulk ? <BulkWarning pace={paceOut(preview.requestedPaceLbWk)} checked={!!f.override} onToggle={(v) => set("override", v)} />
             : <CutWarning pace={paceOut(preview.requestedPaceLbWk)} checked={!!f.override} onToggle={(v) => set("override", v)} />
      )}

      {err && (
        <div style={{ fontSize: 12, color: C.over, lineHeight: 1.5, padding: "0 2px" }}>{err}</div>
      )}
      {ask ? (
        <div className="fc-pop" style={{ background: "rgba(61,214,196,0.07)", border: "1px solid rgba(61,214,196,0.35)", borderRadius: 18, padding: 16 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 15, color: C.text, marginBottom: 6 }}>{t("sess.ask.title")}</div>
          <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6, marginBottom: 12 }}>
            {rich(t("sess.ask.body", { w: wOut(plan.create.startWeight), wu, range: `${fmtDay(current.startDate)} – ${t("sess.now")}` }))}
          </div>
          <Label>{t("sess.ask.date")}</Label>
          <input type="date" value={startOn} min={win.min || undefined} max={win.max}
            onChange={(e) => { const v = e.target.value; if (v && (!win.min || v >= win.min) && v <= win.max) setStartOn(v); }} style={input} />
          <div style={{ fontSize: 11, color: C.faint, margin: "6px 0 12px", lineHeight: 1.5 }}>
            {plan.addWeighIn ? t("sess.ask.willLog") : t("sess.ask.fromWeighIn")}
          </div>
          <button onClick={() => doSave({ newSessionOn: startOn })} style={{ ...btnPrimary, opacity: busy ? 0.5 : 1 }}>{busy ? t("setup.saving") : t("sess.ask.start")}</button>
          {ask === "auto" && (
            <button onClick={() => doSave()} style={{ ...btnGhost, width: "100%", marginTop: 8 }}>{t("sess.ask.keep")}</button>
          )}
          <button onClick={() => setAsk(null)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, background: "transparent", border: "none", color: C.muted, fontSize: 13, cursor: "pointer" }}>{t("common.cancel")}</button>
        </div>
      ) : (
        <>
          <button onClick={commit} style={{ ...btnPrimary, opacity: ready && !busy ? 1 : 0.5 }}>{busy ? t("setup.saving") : t("setup.save")}</button>
          {savedAt > 0 && (
            <div className="fc-pop" role="status" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12.5, color: C.good }}>
              <Check size={14} /> {t("setup.saved")}
            </div>
          )}
          {current && win.ok && ready && (
            <button onClick={() => { setStartOn(today); setAsk("manual"); }} style={{ ...btnGhost, width: "100%" }}>{t("sess.startNew")}</button>
          )}
        </>
      )}
      <SessionsCard {...{ sessionsOn, sessions, weighIns, today, uid, email }} />

      <RemindersCard uid={uid} timezone={profile?.timezone} />
      <AccountCard uid={uid} sessions={sessions} />

      <div style={{ fontSize: 10.5, color: C.faint, lineHeight: 1.6, padding: "0 2px 6px", textAlign: "center" }}>
        {t("setup.disclaimer")}
      </div>
    </div>
  );
}

/* The saved plan, as it stands today. Start weight + saved date are frozen at
   save time; current weight, pounds to go, budget, and pace track the latest
   weigh-in — identical math to the Today page.
   "Edit goal" changes the goal in progress in place (it never starts a new
   session); "Delete goal" removes it, or goes back to the previous one. */
function SavedGoalCard({ profile, latestWeighIn, targets, session, sessions = [], weighIns = [], today, editGoal, deleteGoal, onChanged }) {
  const [panel, setPanel] = useState(null);          // null | "edit" | "delete"
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const bulk = (profile.mode || "cut") === "bulk";
  const current = latestWeighIn ?? profile.currentWeight;
  const start = session?.startWeight ?? profile.startWeight ?? profile.currentWeight;
  const toGo = Math.max(0, bulk ? profile.goalWeight - current : current - profile.goalWeight);
  const savedOn = profile.goalSavedAt
    ? new Date(profile.goalSavedAt).toLocaleDateString(dateLocale(), { month: "short", day: "numeric", year: "numeric" })
    : null;
  const fmt = (lb) => wOut(lb).toString();
  const wu = wUnit(), kcal = t("u.kcal");
  const before = previousSession(sessions);
  const win = editWindow(sessions, today);

  // edit form: weights are shown in the person's units; an untouched box keeps the stored value exactly
  const [e, setE] = useState(null);
  const openEdit = () => {
    setE({ startDate: session?.startDate || "", startTxt: showW(start), goalTxt: showW(profile.goalWeight), goalDate: profile.goalDate, fromWeighIn: false });
    setErr(""); setPanel("edit");
  };
  const pickStart = (v) => {
    // a weigh-in on the new start day is the natural start weight
    const onDay = weighIns.filter((w) => w.date === v).at(-1);
    setE((cur) => ({ ...cur, startDate: v, startTxt: onDay ? showW(onDay.weight) : cur.startTxt, fromWeighIn: !!onDay }));
  };
  const stored = (txt, orig) => (txt === showW(orig) ? Number(orig) : wIn(+txt));
  const run = async (work) => {
    if (busy) return;
    setBusy(true); setErr("");
    try { await work(); setPanel(null); }
    catch { setErr(t("goal.err")); }
    finally { setBusy(false); }
  };
  const saveEdit = () => {
    const onDay = e.fromWeighIn ? weighIns.filter((w) => w.date === e.startDate).at(-1) : null;
    const edit = {
      startDate: e.startDate, goalDate: e.goalDate,
      startWeight: onDay && e.startTxt === showW(onDay.weight) ? onDay.weight : stored(e.startTxt, start),
      goalWeight: stored(e.goalTxt, profile.goalWeight),
    };
    const plan = planEditSession({ sessions, weighIns, edit, today });
    if (!plan.ok) {
      setErr(plan.error === "start" ? t("goal.err.start", { min: plan.min ? fmtDay(plan.min) : "", max: fmtDay(plan.max) }) : t("goal.err.fields"));
      return;
    }
    run(async () => { await editGoal(edit); onChanged({ ...plan.profile, mode: profile.mode }, t("goal.updated")); });
  };
  const remove = (reopen) => run(async () => {
    await deleteGoal({ reopen });
    if (reopen) onChanged({ goalWeight: before.goalWeight, goalDate: before.goalDate, startWeight: before.startWeight, mode: before.mode }, t("goal.reopened"));
    else onChanged(null, t("goal.deleted"));
  });
  const small = { ...btnGhost, flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 10px", fontSize: 13 };

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted }}>{t("saved.title")}</div>
        {session
          ? <div style={{ fontSize: 11, color: C.faint }}>{t("saved.since", { date: fmtDay(session.startDate) })}</div>
          : savedOn && <div style={{ fontSize: 11, color: C.faint }}>{t("saved.on", { date: savedOn })}</div>}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
        <Stat label={t("stat.start")} value={fmt(start)} unit={wu} />
        <Stat label={t("stat.current")} value={fmt(current)} unit={wu} accent={C.teal} />
        <Stat label={t("saved.toGo")} value={fmt(toGo)} unit={wu} />
      </div>
      {targets && (
        <div style={{ display: "flex", gap: 10 }}>
          <Stat label={bulk ? t("stat.dailyTarget") : t("stat.dailyBudget")} value={targets.budget} unit={kcal} accent={C.teal} />
          <Stat label={t("stat.pace")} value={paceOut(targets.paceLbWk)} unit={t(bulk ? "stat.paceGain" : "stat.paceLoss", { pu: paceUnit() })} />
          <Stat label={t("saved.daysLeft")} value={targets.days} unit={t("saved.to", { date: new Date(profile.goalDate + "T00:00").toLocaleDateString(dateLocale(), { month: "short", day: "numeric" }) })} />
        </div>
      )}
      <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>
        {t("saved.note")}
      </div>

      {panel === null && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button onClick={openEdit} style={small}><Pencil size={14} /> {t("goal.edit")}</button>
          <button onClick={() => { setErr(""); setPanel("delete"); }} style={{ ...small, color: C.over }}><Trash2 size={14} /> {t("goal.delete")}</button>
        </div>
      )}

      {panel === "edit" && e && (
        <div className="fc-pop" data-panel="edit" style={{ marginTop: 12, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 15, color: C.text, marginBottom: 4 }}>{t("goal.editTitle")}</div>
          <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.55, marginBottom: 12 }}>{t("goal.editNote")}</div>
          {session && (
            <div style={{ marginBottom: 12 }}>
              <Label>{t("goal.startDate")}</Label>
              <input type="date" aria-label={t("goal.startDate")} value={e.startDate} min={win.min || undefined} max={win.max} onChange={(ev) => ev.target.value && pickStart(ev.target.value)} style={input} />
              {before && e.startDate !== session.startDate && (
                <div style={{ fontSize: 11, color: C.faint, marginTop: 6, lineHeight: 1.5 }}>{t("goal.prevMoves", { date: fmtDay(e.startDate) })}</div>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <Field label={t("goal.startWeight", { wu })} value={e.startTxt} onChange={(v) => setE({ ...e, startTxt: v, fromWeighIn: false })} />
            <Field label={t("setup.goal", { wu })} value={e.goalTxt} onChange={(v) => setE({ ...e, goalTxt: v })} />
          </div>
          {e.fromWeighIn && <div style={{ fontSize: 11, color: C.faint, marginTop: 6, lineHeight: 1.5 }}>{t("goal.fromWeighIn")}</div>}
          <div style={{ margin: "12px 0" }}>
            <Label>{t("setup.date")}</Label>
            <input type="date" aria-label={t("setup.date")} value={e.goalDate} onChange={(ev) => setE({ ...e, goalDate: ev.target.value })} style={input} />
          </div>
          {err && <div role="alert" style={{ fontSize: 12, color: C.over, lineHeight: 1.5, marginBottom: 10 }}>{err}</div>}
          <button onClick={saveEdit} style={{ ...btnPrimary, opacity: busy ? 0.5 : 1 }}>{busy ? t("setup.saving") : t("goal.saveEdit")}</button>
          <button onClick={() => setPanel(null)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, background: "transparent", border: "none", color: C.muted, fontSize: 13, cursor: "pointer" }}>{t("common.cancel")}</button>
        </div>
      )}

      {panel === "delete" && (
        <div className="fc-pop" data-panel="delete" style={{ marginTop: 12, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 15, color: C.text, marginBottom: 4 }}>{t("goal.delTitle")}</div>
          <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6, marginBottom: 12 }}>{t("goal.delBody")}</div>
          {err && <div role="alert" style={{ fontSize: 12, color: C.over, lineHeight: 1.5, marginBottom: 10 }}>{err}</div>}
          <button onClick={() => remove(false)} disabled={busy}
            style={{ width: "100%", padding: "12px 16px", borderRadius: 13, border: `1px solid ${C.over}`, background: "rgba(255,107,94,0.12)", color: C.over, fontSize: 14, fontWeight: 700, cursor: "pointer", opacity: busy ? 0.5 : 1 }}>
            {busy ? t("setup.saving") : t("goal.delConfirm")}
          </button>
          {before && (
            <>
              <button onClick={() => remove(true)} disabled={busy} style={{ ...btnGhost, width: "100%", marginTop: 8, opacity: busy ? 0.5 : 1 }}>
                {t("goal.delReopen", { range: `${fmtDay(before.startDate)} – ${fmtDay(before.endDate)}` })}
              </button>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 6, lineHeight: 1.5 }}>{t("goal.delReopenNote")}</div>
            </>
          )}
          <button onClick={() => setPanel(null)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, background: "transparent", border: "none", color: C.muted, fontSize: 13, cursor: "pointer" }}>{t("common.cancel")}</button>
        </div>
      )}
    </Card>
  );
}

/* Every goal session, newest first, each with its own export. */
function SessionsCard({ sessionsOn, sessions, weighIns, today, uid, email }) {
  const [msg, setMsg] = useState(null);            // { ok, text }
  const [busyId, setBusyId] = useState(null);
  const wu = wUnit();
  const title = <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 10 }}>{t("sess.title")}</div>;

  if (!sessionsOn) {
    return <Card>{title}<div style={{ fontSize: 12, color: C.faint, lineHeight: 1.55 }}>{t("sess.off")}</div></Card>;
  }
  const cur = activeSession(sessions);
  const rows = [cur, ...pastSessions(sessions)].filter(Boolean);

  const exportOne = async (s) => {
    setBusyId(s.id); setMsg(null);
    try {
      const [food, cardio] = await Promise.all([fetchFoodRange(uid, s.startDate, s.endDate), fetchCardioRange(uid, s.startDate, s.endDate)]);
      downloadJson(sessionExport({ session: s, weighIns, food, cardio, email, today }),
        `fitcut-session-${s.startDate}_to_${s.endDate || today}.json`);
      setMsg({ ok: true, text: t("sess.exported") });
    } catch (e) {
      setMsg({ ok: false, text: t("account.exportFail") });
    } finally { setBusyId(null); }
  };

  return (
    <Card>
      {title}
      {rows.length === 0 && <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.55 }}>{t("sess.none")}</div>}
      {rows.map((s, i) => {
        const sum = sessionSummary(s, weighIns, today);
        const down = sum.change < 0;
        const good = sum.change === 0 ? true : (s.mode === "bulk" ? !down : down);
        return (
          <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: i ? `1px solid ${C.border}` : "none" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: C.text }}>{fmtDay(s.startDate)} – {s.endDate ? fmtDay(s.endDate) : t("sess.now")}</span>
                {!s.endDate && <span className="fc-live-chip">{t("sess.active")}</span>}
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: C.muted, marginTop: 3 }}>
                {wOut(s.startWeight)} → {wOut(sum.endWeight)} {wu}
                <span style={{ color: good ? C.good : C.warn, marginLeft: 8 }}>{sum.change > 0 ? "▲" : "▼"} {wOut(Math.abs(sum.change))}</span>
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 2 }}>
                {s.goalWeight != null && <>{t("sess.goal", { w: wOut(s.goalWeight), wu })} · </>}{t("sess.days", { n: sum.days })} · {t("sess.weighIns", { n: sum.weighIns })}
              </div>
            </div>
            <button onClick={() => exportOne(s)} disabled={busyId === s.id} aria-label={t("sess.exportAria")}
              style={{ ...btnGhost, display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", opacity: busyId === s.id ? 0.5 : 1 }}>
              <Download size={14} /> {t("sess.export")}
            </button>
          </div>
        );
      })}
      {msg && <div style={{ fontSize: 12, color: msg.ok ? C.good : C.over, lineHeight: 1.5, marginTop: 6 }}>{msg.text}</div>}
    </Card>
  );
}

function AccountCard({ uid, sessions = [] }) {
  const [legal, setLegal] = useState(null);          // null | "privacy" | "terms"
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busyMsg, setBusyMsg] = useState(null);      // { ok, text }
  const [working, setWorking] = useState(false);
  usePrefs();

  const exportData = async () => {
    setWorking(true); setBusyMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session.user.id;
      const [{ data: profile }, weighIns, food, cardio, liftSets, savedMeals, water, routines, reminders] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", uid).maybeSingle(),
        fetchWeighIns(uid), fetchAllFood(uid), fetchAllCardio(uid),
        fetchAllLiftSets(uid).catch(() => []),   // these tables may not exist yet on older deployments
        fetchSavedMeals(uid).catch(() => []), fetchAllWater(uid).catch(() => []),
        fetchRoutines(uid).then((r) => r.list).catch(() => []), fetchReminders(uid).catch(() => null),
      ]);
      // weights are in lb, heights in inches, treadmill speeds in mph — whatever the display setting
      const md = session.user.user_metadata || {};
      const preferences = { language: md.language ?? null, units: md.units ?? null };
      // strength sets live on this device (see lib/liftLog.js), so they are added from here
      downloadJson({ exported_at: new Date().toISOString(), email: session.user.email, preferences, profile, goalSessions: sessions, weighIns, food, cardio, liftSets, savedMeals, water, routines, reminders, liftSetsOnThisDevice: loadSets() },
        `fitcut-export-${new Date().toISOString().slice(0, 10)}.json`);
      setBusyMsg({ ok: true, text: t("account.exported") });
    } catch (e) {
      setBusyMsg({ ok: false, text: t("account.exportFail") });
    } finally { setWorking(false); }
  };

  const deleteAccount = async () => {
    if (confirmText !== "DELETE") return;
    setWorking(true); setBusyMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch("/api/delete-account", { method: "POST", headers: { Authorization: `Bearer ${session.access_token}` } });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setBusyMsg({ ok: false, text: body.error === "not_configured"
          ? t("account.notConfigured")
          : t("account.deleteFail") });
        return;
      }
      clearSets();                     // strength sets kept on this device go too
      await supabase.auth.signOut();   // back to the sign-in screen; the account is gone
    } catch (e) {
      setBusyMsg({ ok: false, text: t("account.deleteFail") });
    } finally { setWorking(false); }
  };

  return (
    <Card>
      <Legal open={!!legal} initialTab={legal || "privacy"} onClose={() => setLegal(null)} key={legal || "closed"} />
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 10 }}>{t("account.title")}</div>

      <button onClick={async () => { try { await Promise.race([turnOff(uid), new Promise((r) => setTimeout(r, 2500))]); } catch {} supabase.auth.signOut(); }} style={{ ...btnGhost, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginBottom: 8, color: C.text }}>
        <LogOut size={14} /> {t("setup.signOut")}
      </button>
      <button onClick={exportData} disabled={working} style={{ ...btnGhost, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginBottom: 8, opacity: working ? 0.6 : 1 }}>
        <Download size={14} /> {t("account.export")}
      </button>

      {!confirming ? (
        <button onClick={() => { setConfirming(true); setBusyMsg(null); }} style={{ ...btnGhost, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, color: C.over, borderColor: "rgba(229,96,77,0.4)" }}>
          <Trash2 size={14} /> {t("account.delete")}
        </button>
      ) : (
        <div style={{ background: "rgba(229,96,77,0.08)", border: "1px solid rgba(229,96,77,0.35)", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 12, color: C.text, lineHeight: 1.55, marginBottom: 10 }}>
            {rich(t("account.confirm"))}
          </div>
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={t("account.typeDelete")} style={{ ...input, marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => { setConfirming(false); setConfirmText(""); }} style={{ ...btnGhost, flex: 1 }}>{t("common.cancel")}</button>
            <button onClick={deleteAccount} disabled={confirmText !== "DELETE" || working}
              style={{ ...btnPrimary, flex: 1, background: C.over, color: "#fff", boxShadow: "none", opacity: confirmText !== "DELETE" || working ? 0.5 : 1 }}>
              {working ? t("account.deleting") : t("account.deleteForever")}
            </button>
          </div>
        </div>
      )}

      {busyMsg && <div style={{ fontSize: 12, color: busyMsg.ok ? C.good : C.over, lineHeight: 1.5, marginTop: 10 }}>{busyMsg.text}</div>}

      <div style={{ marginTop: 12, fontSize: 11, color: C.faint, textAlign: "center" }}>
        <button onClick={() => setLegal("privacy")} style={linkBtn}>{t("legal.privacy")}</button>
        <span style={{ margin: "0 8px" }}>·</span>
        <button onClick={() => setLegal("terms")} style={linkBtn}>{t("legal.terms")}</button>
      </div>
    </Card>
  );
}
const linkBtn = { background: "transparent", border: "none", padding: 0, color: C.teal, fontSize: 11, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 2 };

function WarnShell({ children }) {
  return (
    <div style={{ background: "rgba(229,96,77,0.08)", border: "1px solid rgba(229,96,77,0.35)", borderRadius: 14, padding: 14 }}>
      {children}
    </div>
  );
}
function Source({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer"
      style={{ display: "inline-flex", alignItems: "center", gap: 4, color: C.teal, fontSize: 12, textDecoration: "none" }}>
      {children} <ExternalLink size={11} />
    </a>
  );
}
function Ack({ checked, onToggle, text }) {
  return (
    <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer", marginTop: 14,
      fontSize: 12, color: C.text, lineHeight: 1.5 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onToggle(e.target.checked)} style={{ marginTop: 2 }} />
      <span>{text}</span>
    </label>
  );
}

function CutWarning({ pace, checked, onToggle }) {
  return (
    <WarnShell>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <AlertTriangle size={16} color={C.over} />
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: C.text }}>{t("warn.cut.title")}</span>
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6 }}>
        {rich(t("warn.cut.body", { range: t(isMetric() ? "warn.cut.rangeMetric" : "warn.cut.rangeImperial") }))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 10 }}>
        <Source href="https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html">{t("warn.cut.src1")}</Source>
        <Source href="https://www.niddk.nih.gov/health-information/digestive-diseases/gallstones/dieting">{t("warn.cut.src2")}</Source>
      </div>
      <Ack checked={checked} onToggle={onToggle}
        text={t("warn.cut.ack", { pace, pu: paceUnit(), wu: wUnit() })} />
    </WarnShell>
  );
}

function BulkWarning({ pace, checked, onToggle }) {
  return (
    <WarnShell>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <AlertTriangle size={16} color={C.warn} />
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: C.text }}>{t("warn.bulk.title")}</span>
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6 }}>
        {rich(t("warn.bulk.body", { range: t(isMetric() ? "warn.bulk.rangeMetric" : "warn.bulk.rangeImperial") }))}
      </div>
      <Ack checked={checked} onToggle={onToggle}
        text={t("warn.bulk.ack", { pace, pu: paceUnit(), wu: wUnit() })} />
    </WarnShell>
  );
}
