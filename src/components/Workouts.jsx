// Workouts.jsx — routines: the list, the editor, and the workout screen.
import React, { useEffect, useState } from "react";
import { Play, Pencil, Plus, Minus, Check, Trash2, ChevronUp, ChevronDown, Trophy, X } from "lucide-react";
import { C, FONT_DISPLAY, FONT_NUM, Card, Label, input, btnPrimary, btnGhost, iconBtn, GRAD, ON_GRAD, alpha } from "./ui.jsx";
import { t, shortDate, dateLocale } from "../lib/i18n.js";
import { usePrefs } from "../lib/prefs.js";
import { getLang } from "../lib/prefsStore.js";
import { wIn, wOut, wUnit } from "../lib/units.js";
import { COACHED, MORE_LIFTS, BARBELL_LIFTS, liftLabel } from "../lib/lifts.js";
import { loadSets, syncSets } from "../lib/liftLog.js";
import { recordIds } from "../lib/records.js";
import { startRest, stopRest } from "../lib/restTimer.js";
import { useWorkout, startWorkout, changeRow, addRow, dropRow, tickRow, doneCount, finishWorkout, cancelWorkout, weekday, TEMPLATES, MAX_SETS } from "../lib/workout.js";
import { RestPicker } from "./Rest.jsx";
import { plateStep, barWeight, setLine, PlateLine } from "./LiftExtras.jsx";

const num = (n) => String(Math.round(n * 10) / 10);
// what lib/workout.js needs to know about the person's units
const units = () => ({ out: (lb) => wOut(lb, 1), in: wIn, step: plateStep(), min: (lift) => (BARBELL_LIFTS.has(lift) ? barWeight() : plateStep()) });
// Sunday-first weekday names in the app's language (2023-01-01 was a Sunday)
const dayName = (d, style) => new Date(2023, 0, 1 + d, 12).toLocaleDateString(dateLocale(), { weekday: style });
export const itemsLine = (items) => items.map((x) => liftLabel(x.lift)).join(getLang() === "zh" ? "、" : ", ");

export default function Workouts({ routines, saveRoutine, deleteRoutine, today, startId = null }) {
  usePrefs();
  const w = useWorkout();
  const [editing, setEditing] = useState(null);       // a routine being edited (id null = new)
  const [summary, setSummary] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  function begin(r) { setSummary(null); startWorkout(r, units()); }
  // opened from "Start" on Today
  useEffect(() => { const r = startId && routines.list.find((x) => x.id === startId); if (r) begin(r); }, []);
  // sets logged on another device decide today's weights too
  useEffect(() => { syncSets(); }, []);

  if (w) return <Run w={w} onFinish={() => {
    const s = finishWorkout();
    stopRest(); setSummary(s);
    const r = routines.list.find((x) => x.id === s.routineId);
    if (r && s.sets) saveRoutine({ ...r, lastDone: s.date }).catch(() => {});
  }} />;
  if (editing) return <Editor routine={editing} onClose={() => setEditing(null)} saveRoutine={saveRoutine} deleteRoutine={deleteRoutine} />;
  if (!routines.available)
    return <Card><div style={{ fontSize: 13, color: C.warn, lineHeight: 1.6 }}>{t("wo.off")}</div></Card>;

  const addTemplate = async (tpl) => {
    if (busy) return;
    setBusy(true); setErr("");
    try { for (const r of tpl.routines) await saveRoutine({ id: null, name: t("wo.tplName." + r.key), days: [], items: r.items }); }
    catch { setErr(t("wo.saveErr")); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {summary && <Summary s={summary} />}
      {err && <div role="alert" style={{ fontSize: 12.5, color: C.over }}>{err}</div>}
      {routines.list.map((r) => {
        const planned = r.days.includes(weekday(today)), done = r.lastDone === today;
        return (
          <Card key={r.id}>
            <div data-routine style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 16 }}>{r.name}</div>
                <div style={{ fontSize: 12.5, color: done ? C.good : planned ? C.teal : C.faint, marginTop: 2, fontWeight: planned || done ? 600 : 400 }}>
                  {done ? t("wo.doneToday") : planned ? t("wo.today") : r.days.length ? r.days.map((d) => dayName(d, "short")).join(" ") : t("wo.anyDay")}
                  {!done && r.lastDone ? ` · ${t("wo.last", { date: shortDate(r.lastDone) })}` : ""}
                </div>
              </div>
              <button onClick={() => { setSummary(null); setEditing(r); }} aria-label={t("wo.edit", { name: r.name })} style={{ ...iconBtn, padding: 8 }}><Pencil size={16} /></button>
            </div>
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, margin: "8px 0 12px" }}>{itemsLine(r.items)}</div>
            <button onClick={() => begin(r)} style={{ ...btnPrimary, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}><Play size={16} />{t("wo.start")}</button>
          </Card>
        );
      })}
      {routines.list.length === 0 && (
        <Card>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 16, marginBottom: 4 }}>{t("wo.emptyTitle")}</div>
          <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.55, marginBottom: 12 }}>{t("wo.emptyBody")}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {TEMPLATES.map((tpl) => (
              <button key={tpl.id} data-template={tpl.id} disabled={busy} onClick={() => addTemplate(tpl)} style={{ ...btnGhost, textAlign: "left", display: "flex", alignItems: "center", gap: 10, opacity: busy ? 0.6 : 1 }}>
                <span style={{ flex: 1 }}>
                  <span style={{ display: "block", color: C.text }}>{t("wo.tpl." + tpl.id)}</span>
                  <span style={{ display: "block", fontSize: 12, color: C.muted, fontWeight: 400, marginTop: 2 }}>{t("wo.tplNote." + tpl.id)}</span>
                </span>
                <Plus size={16} />
              </button>
            ))}
          </div>
        </Card>
      )}
      <button onClick={() => { setSummary(null); setEditing({ id: null, name: "", days: [], items: [{ lift: "squat", sets: 3, reps: 8 }] }); }} style={{ ...btnGhost, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
        <Plus size={16} />{t("wo.new")}
      </button>
    </div>
  );
}

/* ---- the workout screen ---- */
function Run({ w, onFinish }) {
  const [, tick] = useState(0);
  const [asking, setAsking] = useState(false);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 20000); return () => clearInterval(id); }, []);
  const records = recordIds(loadSets());
  const done = doneCount(w), total = w.items.reduce((s, it) => s + it.rows.length, 0);
  const mins = Math.floor((Date.now() - w.startedAt) / 60000);
  return (
    <div data-run style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 17 }}>{w.name}</span>
          <span style={{ fontSize: 13, color: C.muted }}>{t("wo.progress", { a: done, b: total, m: mins })}</span>
        </div>
        <div style={{ height: 6, borderRadius: 6, background: "rgba(255,255,255,0.07)", marginTop: 10, overflow: "hidden" }}><div style={{ width: `${(done / total) * 100}%`, height: "100%", background: GRAD, transition: "width 0.3s" }} /></div>
      </Card>
      {w.items.map((it, i) => <RunItem key={i} {...{ it, i, records }} />)}
      <Card><RestPicker /></Card>
      {done > 0 && done < total && asking && <div role="status" style={{ fontSize: 13, color: C.warn, textAlign: "center" }}>{t("wo.leftover", { n: total - done })}</div>}
      {done > 0
        ? <button onClick={() => (done < total && !asking ? setAsking(true) : onFinish())} style={btnPrimary}>{asking && done < total ? t("wo.finishAnyway") : t("wo.finish")}</button>
        : <button onClick={() => { cancelWorkout(); stopRest(); }} style={btnGhost}>{t("wo.cancel")}</button>}
    </div>
  );
}
function RunItem({ it, i, records }) {
  const wu = wUnit(), next = it.rows.find((r) => !r.setId);
  const lastLine = it.last.map((s) => setLine(s.weightLb, s.reps)).slice(0, 4).join(", ");
  const all = !next;
  return (
    <Card>
      <div data-item={it.lift} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 15.5, color: all ? C.good : C.text }}>{liftLabel(it.lift)}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: it.why === "up" ? C.good : it.why === "lighter" ? C.warn : C.faint, textAlign: "right" }}>{t("wo.why." + it.why)}</span>
      </div>
      {lastLine && <div style={{ fontSize: 12, color: C.faint, marginTop: 2 }}>{t("wo.lastTime", { sets: lastLine })}</div>}
      {next && next.weightLb > 0 && BARBELL_LIFTS.has(it.lift) && <PlateLine total={wOut(next.weightLb, 1)} />}
      <div style={{ display: "flex", gap: 8, fontSize: 11.5, color: C.muted, margin: "10px 0 4px" }}>
        <span style={{ width: 20 }} /><span style={{ flex: 1 }}>{t("hist.weight", { wu })}</span><span style={{ flex: 1 }}>{t("hist.reps")}</span><span style={{ width: 46 }} />
      </div>
      {it.rows.map((r, j) => <Row key={`${j}-${wu}`} {...{ r, i, j, needsWeight: BARBELL_LIFTS.has(it.lift), record: r.setId && records.has(r.setId) }} />)}
      <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
        {it.rows.length < MAX_SETS && <button onClick={() => addRow(i)} style={linkBtn}><Plus size={13} />{t("wo.addSet")}</button>}
        {it.rows.length > 1 && !it.rows[it.rows.length - 1].setId && <button onClick={() => dropRow(i)} style={{ ...linkBtn, color: C.muted }}><Minus size={13} />{t("wo.dropSet")}</button>}
      </div>
    </Card>
  );
}
const linkBtn = { display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: "4px 0", color: C.teal, fontSize: 12.5, fontWeight: 600, cursor: "pointer" };

function Row({ r, i, j, needsWeight, record }) {
  const show = (lb) => (lb > 0 ? num(wOut(lb, 1)) : "");
  const [wt, setWt] = useState(show(r.weightLb));
  const [rp, setRp] = useState(String(r.reps));
  // a weight changed in an earlier row flows down to this one
  useEffect(() => { if ((+wt > 0 ? num(+wt) : "") !== show(r.weightLb)) setWt(show(r.weightLb)); }, [r.weightLb]);
  const done = !!r.setId, can = r.reps > 0 && (!needsWeight || r.weightLb > 0);   // a barbell set always has a weight
  const box = { ...input, padding: "9px 10px", textAlign: "center", opacity: done ? 0.6 : 1 };
  return (
    <div data-setrow={done ? "done" : "todo"} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
      <span style={{ width: 20, textAlign: "center", fontFamily: FONT_NUM, fontSize: 17, fontWeight: 600, color: C.muted }}>{record ? <Trophy size={15} color={C.warn} aria-label={t("rec.new")} /> : j + 1}</span>
      <input type="number" inputMode="decimal" min="0" disabled={done} value={wt} placeholder="–" aria-label={t("wo.weightAria", { n: j + 1 })}
        onChange={(e) => { setWt(e.target.value); changeRow(i, j, { weightLb: +e.target.value > 0 ? wIn(+e.target.value) : null }); }} style={box} />
      <input type="number" inputMode="numeric" min="0" disabled={done} value={rp} aria-label={t("wo.repsAria", { n: j + 1 })}
        onChange={(e) => { setRp(e.target.value); changeRow(i, j, { reps: Math.max(0, Math.min(200, Math.round(+e.target.value || 0))) }); }} style={box} />
      <button onClick={() => { if (tickRow(i, j)) startRest(); }} disabled={!done && !can} aria-pressed={done} aria-label={t(done ? "wo.undoSet" : "wo.doSet", { n: j + 1 })}
        style={{ width: 46, height: 42, flexShrink: 0, opacity: done || can ? 1 : 0.35, borderRadius: 12, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          background: done ? GRAD : "rgba(255,255,255,0.05)", border: `1px solid ${done ? "transparent" : alpha(C.teal, 0.5)}`, color: done ? ON_GRAD : C.teal }}><Check size={19} strokeWidth={2.6} /></button>
    </div>
  );
}

function Summary({ s }) {
  const fact = (v, l) => <div style={{ flex: 1 }}><div style={{ fontFamily: FONT_NUM, fontSize: 30, fontWeight: 600, lineHeight: 1.1 }}>{v}</div><div style={{ fontSize: 12, color: C.muted }}>{l}</div></div>;
  return (
    <Card glow={C.good}>
      <div role="status" style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 17, marginBottom: 12 }}>{t("wo.sumTitle", { name: s.name })}</div>
      <div style={{ display: "flex", gap: 10 }}>
        {fact(s.minutes, t("wo.sumMin"))}{fact(s.sets, t("wo.sumSets"))}{s.volumeLb > 0 && fact(Math.round(wOut(s.volumeLb, 0)).toLocaleString(), t("wo.sumVol", { wu: wUnit() }))}
      </div>
      {s.records.map((r, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 10, fontSize: 13.5, fontWeight: 600, color: C.warn }}><Trophy size={15} />{t("wo.sumRecord", { lift: liftLabel(r.lift), set: setLine(r.weightLb, r.reps) })}</div>
      ))}
    </Card>
  );
}

/* ---- the editor ---- */
function Editor({ routine, onClose, saveRoutine, deleteRoutine }) {
  const known = [...COACHED, ...MORE_LIFTS];
  const [name, setName] = useState(routine.name);
  const [days, setDays] = useState(routine.days);
  const [items, setItems] = useState(() => routine.items.map((x, k) => ({ ...x, k, other: !known.includes(x.lift) })));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [asking, setAsking] = useState(false);
  const nextK = () => items.reduce((m, x) => Math.max(m, x.k), 0) + 1;
  const set = (k, p) => setItems((l) => l.map((x) => (x.k === k ? { ...x, ...p } : x)));
  const move = (n, by) => setItems((l) => { const c = [...l]; [c[n], c[n + by]] = [c[n + by], c[n]]; return c; });
  const clean = items.map((x) => ({ lift: x.lift.trim().slice(0, 40), sets: Math.max(1, Math.min(MAX_SETS, Math.round(+x.sets || 0))), reps: Math.max(1, Math.min(100, Math.round(+x.reps || 0))) }));
  const ready = name.trim() && items.length > 0 && clean.every((x) => x.lift) && items.every((x) => +x.sets > 0 && +x.reps > 0);
  const run = async (fn) => { setBusy(true); setErr(""); try { await fn(); onClose(); } catch { setErr(t("wo.saveErr")); setBusy(false); } };
  const tiny = { ...iconBtn, padding: 7 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 16 }}>{t(routine.id ? "wo.editTitle" : "wo.new")}</span>
          <button onClick={onClose} aria-label={t("common.close")} style={iconBtn}><X size={18} /></button>
        </div>
        <Label>{t("wo.name")}</Label>
        <input value={name} maxLength={40} aria-label={t("wo.name")} placeholder={t("wo.namePh")} onChange={(e) => setName(e.target.value)} style={{ ...input, marginBottom: 14 }} />
        <Label>{t("wo.days")}</Label>
        <div role="group" aria-label={t("wo.days")} style={{ display: "flex", gap: 5 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => {
            const on = days.includes(d);
            return <button key={d} aria-pressed={on} aria-label={dayName(d, "long")} onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d].sort())} style={{ flex: 1, height: 38, borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, border: `1px solid ${on ? alpha(C.teal, 0.55) : "rgba(255,255,255,0.1)"}`, background: on ? alpha(C.teal, 0.12) : "transparent", color: on ? C.teal : C.muted }}>{dayName(d, "narrow")}</button>;
          })}
        </div>
      </Card>
      {items.map((x, n) => (
        <Card key={x.k} pad={12}>
          <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
            <select value={x.other ? "__other" : x.lift} aria-label={t("hist.exercise")} onChange={(e) => (e.target.value === "__other" ? set(x.k, { other: true, lift: "" }) : set(x.k, { other: false, lift: e.target.value }))} style={{ ...input, padding: "10px 11px" }}>
              {known.map((k) => <option key={k} value={k}>{liftLabel(k)}</option>)}
              <option value="__other">{t("hist.other")}</option>
            </select>
            <button onClick={() => move(n, -1)} disabled={n === 0} aria-label={t("wo.up")} style={{ ...tiny, opacity: n === 0 ? 0.3 : 1 }}><ChevronUp size={17} /></button>
            <button onClick={() => move(n, 1)} disabled={n === items.length - 1} aria-label={t("wo.down")} style={{ ...tiny, opacity: n === items.length - 1 ? 0.3 : 1 }}><ChevronDown size={17} /></button>
            <button onClick={() => setItems((l) => l.filter((y) => y.k !== x.k))} aria-label={t("wo.remove")} style={tiny}><Trash2 size={16} /></button>
          </div>
          {x.other && <input value={x.lift} maxLength={40} placeholder={t("hist.otherName")} aria-label={t("hist.otherName")} onChange={(e) => set(x.k, { lift: e.target.value })} style={{ ...input, marginTop: 8 }} />}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {[["sets", t("wo.sets")], ["reps", t("wo.repsEach")]].map(([f, label]) => (
              <label key={f} style={{ flex: 1, fontSize: 12, color: C.muted }}>{label}<input type="number" inputMode="numeric" min="1" value={x[f]} onChange={(e) => set(x.k, { [f]: e.target.value })} style={{ ...input, padding: "9px 11px", marginTop: 4 }} /></label>
            ))}
          </div>
        </Card>
      ))}
      <button onClick={() => setItems((l) => [...l, { k: nextK(), lift: "bench", sets: 3, reps: 8, other: false }])} style={{ ...btnGhost, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}><Plus size={16} />{t("wo.addExercise")}</button>
      <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>{t("wo.editNote")}</div>
      {err && <div role="alert" style={{ fontSize: 12.5, color: C.over }}>{err}</div>}
      <button disabled={!ready || busy} onClick={() => run(() => saveRoutine({ ...routine, name: name.trim(), days, items: clean }))} style={{ ...btnPrimary, opacity: ready && !busy ? 1 : 0.5 }}>{t("wo.save")}</button>
      {routine.id && <button disabled={busy} onClick={() => (asking ? run(() => deleteRoutine(routine.id)) : setAsking(true))} style={{ ...btnGhost, color: C.over, borderColor: asking ? C.over : "rgba(255,255,255,0.12)" }}>{t(asking ? "wo.deleteSure" : "wo.delete")}</button>}
    </div>
  );
}

/* On Today: the workout planned for today, or the one in progress. */
export function TodayWorkout({ routines, today, open }) {
  const w = useWorkout();
  const planned = routines.list.filter((r) => r.days.includes(weekday(today)));
  if (!w && !planned.length) return null;
  const line = (key, title, sub, btn, onClick, done) => (
    <div key={key} data-planned style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: done ? C.good : C.teal, fontWeight: 600 }}>{sub}</div>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 600, marginTop: 1 }}>{title}</div>
      </div>
      {done ? <Check size={20} color={C.good} /> : <button onClick={onClick} style={{ ...btnPrimary, width: "auto", padding: "10px 16px", fontSize: 14 }}>{btn}</button>}
    </div>
  );
  return (
    <Card>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {w ? line("run", w.name, t("wo.inProgress", { n: doneCount(w) }), t("wo.continue"), () => open(null))
          : planned.map((r) => line(r.id, r.name, r.lastDone === today ? t("wo.doneToday") : t("wo.today"), t("wo.start"), () => open(r.id), r.lastDone === today))}
      </div>
    </Card>
  );
}
