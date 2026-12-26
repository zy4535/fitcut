// History.jsx — everything logged in the Exercise tab, newest first: cardio and
// strength sets. Each entry can be deleted; the first tap asks, the second
// deletes. A set can also be typed in here (no camera) to get next-set advice.
// Three tabs keep it short: Today, Past week (the 7 days before today) and
// Earlier, which is shown ten entries to a page.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { HeartPulse, Dumbbell, Trash2, PencilLine, X, Trophy, ChevronLeft, ChevronRight } from "lucide-react";
import { C, FONT_DISPLAY, FONT_NUM, FONT_MONO, Card, Toggle, Empty, Field, Label, input, btnGhost, btnPrimary, iconBtn } from "./ui.jsx";
import { t, shortDate, dateLocale } from "../lib/i18n.js";
import { usePrefs } from "../lib/prefs.js";
import { fetchCardioHistory } from "../lib/db.js";
import { dayOf, todayStr } from "../lib/calc.js";
import { addDays } from "../lib/sessions.js";
import { showCardioActivity, showCardioDetail } from "../lib/display.js";
import { loadSets, addSet, removeSet, repCount, goodReps, lastSet, syncSets, liftSyncStatus } from "../lib/liftLog.js";
import { COACHED, MORE_LIFTS, liftLabel } from "../lib/lifts.js";
import { isMetric, wIn, wOut, wUnit } from "../lib/units.js";
import { NextSet, setLine } from "./LiftExtras.jsx";
import { recordIds } from "../lib/records.js";
import { startRest } from "../lib/restTimer.js";
import { RestPicker } from "./Rest.jsx";

const WEEK_DAYS = 7;     // "Past week" = the 7 days before today
const PER_PAGE = 10;     // entries per page under "Earlier"

function dayTitle(iso, today) {
  if (iso === today) return t("hist.today");
  const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() - 1);
  const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (iso === y) return t("hist.yesterday");
  return iso.slice(0, 4) === today.slice(0, 4) ? shortDate(iso) : `${shortDate(iso)}, ${iso.slice(0, 4)}`;
}

/* Type a set in by hand: exercise, weight, reps. The advice updates as you type;
   "Save to history" keeps the set. An empty weight box means bodyweight. */
function ManualLog({ sets, onSaved, onClose }) {
  const [lift, setLift] = useState("squat");
  const [name, setName] = useState("");
  const [weight, setWeight] = useState(() => { const p = lastSet(sets, "squat", true); return p ? String(wOut(p.weightLb, 1)) : ""; });
  const [reps, setReps] = useState("8");
  const [saved, setSaved] = useState(false);
  const [record, setRecord] = useState(false);      // the set just saved beat every earlier one
  const other = lift === "__other";
  const liftName = other ? name.trim().slice(0, 40) : lift;
  const n = Math.max(0, Math.min(200, Math.round(+reps || 0)));
  const weightLb = +weight > 0 ? wIn(+weight) : null;
  const ready = n > 0 && liftName.length > 0;

  function pick(v) {
    setLift(v); setSaved(false);
    const p = v === "__other" ? null : lastSet(sets, v, true);   // start from the weight used last time
    setWeight(p ? String(wOut(p.weightLb, 1)) : "");
  }
  function save() {
    if (!ready) return;
    const id = Date.now();
    const next = addSet({ id, lift: liftName, ts: new Date().toISOString(), reps: null, n, ok: n, good: n, weightLb, source: "manual" });
    onSaved(next);
    setSaved(true); setRecord(recordIds(next).has(id));
    startRest();
  }
  const edit = (set) => (v) => { set(v); setSaved(false); };

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 15, color: C.text }}>{t("hist.logTitle")}</span>
        <button onClick={onClose} aria-label={t("common.close")} style={iconBtn}><X size={18} /></button>
      </div>
      <Label>{t("hist.exercise")}</Label>
      <select value={lift} onChange={(e) => pick(e.target.value)} style={{ ...input, marginBottom: 12 }}>
        {[...COACHED, ...MORE_LIFTS].map((k) => <option key={k} value={k}>{liftLabel(k)}</option>)}
        <option value="__other">{t("hist.other")}</option>
      </select>
      {other && (
        <input type="text" value={name} maxLength={40} placeholder={t("hist.otherName")} aria-label={t("hist.otherName")}
          onChange={(e) => edit(setName)(e.target.value)} style={{ ...input, marginBottom: 12 }} />
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Label>{t("hist.weight", { wu: wUnit() })}</Label>
          <input type="number" inputMode="decimal" min="0" value={weight} placeholder={t("hist.bodyweight")}
            onChange={(e) => edit(setWeight)(e.target.value)} style={input} />
        </div>
        <Field label={t("hist.reps")} value={reps} onChange={edit(setReps)} />
      </div>
      <div style={{ fontSize: 11.5, color: C.faint, lineHeight: 1.5, marginBottom: 14 }}>{t("hist.logHint")}</div>

      {ready && <div style={{ marginBottom: 14 }}><NextSet lift={liftName} weightLb={weightLb} reps={n} anyBodyweight /></div>}

      <button onClick={save} disabled={!ready || saved} style={{ ...btnPrimary, opacity: !ready || saved ? 0.55 : 1, cursor: !ready || saved ? "default" : "pointer" }}>
        {saved ? t("hist.saved") : t("hist.save")}
      </button>
      {saved && record && <NewRecord />}
      {saved && <button onClick={save} style={{ ...btnGhost, width: "100%", marginTop: 8 }}>{t("hist.again")}</button>}
      <div style={{ marginTop: 14 }}><RestPicker /></div>
    </Card>
  );
}

export function NewRecord() {
  return (
    <div role="status" className="fc-pop" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 10, fontSize: 13.5, fontWeight: 700, color: C.warn }}>
      <Trophy size={16} /> {t("rec.new")}
    </div>
  );
}

export default function History({ uid, delCardio }) {
  usePrefs();
  const [cardio, setCardio] = useState(null);       // null = still loading
  const [sets, setSets] = useState(() => loadSets());
  const [err, setErr] = useState("");
  const [show, setShow] = useState("all");
  const [range, setRange] = useState("today");      // "today" | "week" | "earlier"
  const [page, setPage] = useState(0);              // page within "earlier"
  const [armed, setArmed] = useState(null);         // key of the row waiting for a second tap
  const armTimer = useRef(0);
  const [logging, setLogging] = useState(false);    // the type-it-in form is open
  const [sync, setSync] = useState(() => liftSyncStatus());

  useEffect(() => {
    let live = true;
    fetchCardioHistory(uid)
      .then((rows) => { if (live) setCardio(rows); })
      .catch(() => { if (live) { setCardio([]); setErr(t("hist.loadErr")); } });
    // strength: show what this device has at once, then bring in the account's copy
    syncSets().then((r) => { if (live) { setSets(r.sets); setSync(r.status); } });
    return () => { live = false; clearTimeout(armTimer.current); };
  }, [uid]);

  const today = todayStr();
  const rows = useMemo(() => {
    const out = [];
    if (show !== "strength") for (const c of cardio || [])
      out.push({ key: "c" + c.id, kind: "cardio", date: c.date, ts: c.createdAt || "", c });
    if (show !== "cardio") for (const s of sets)
      out.push({ key: "s" + s.id, kind: "strength", date: dayOf(s.ts), ts: new Date(s.ts).toISOString(), s });
    // newest day first, and newest first within a day
    return out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.ts === b.ts ? 0 : a.ts < b.ts ? 1 : -1));
  }, [cardio, sets, show]);

  function ask(key) {
    setArmed(key);
    clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed(null), 4000);
  }
  async function remove(row) {
    setArmed(null); setErr("");
    if (row.kind === "strength") { setSets(removeSet(row.s.id)); return; }
    const before = cardio;
    setCardio((l) => l.filter((x) => x.id !== row.c.id));
    try { await delCardio(row.c.id); }
    catch { setCardio(before); setErr(t("hist.delErr")); }
  }

  const records = useMemo(() => recordIds(sets), [sets]);
  // split by age. Anything dated today or later (time-zone edge) counts as today.
  const weekStart = addDays(today, -WEEK_DAYS);
  const bucket = (r) => (r.date >= today ? "today" : r.date >= weekStart ? "week" : "earlier");
  const count = { today: 0, week: 0, earlier: 0 };
  for (const r of rows) count[bucket(r)]++;
  const inRange = rows.filter((r) => bucket(r) === range);
  const pages = Math.max(1, Math.ceil(inRange.length / PER_PAGE));
  const pageNow = Math.min(page, pages - 1);          // stays valid after deletes
  const shown = range === "earlier" ? inRange.slice(pageNow * PER_PAGE, (pageNow + 1) * PER_PAGE) : inRange;
  const groups = [];
  for (const r of shown) {
    if (!groups.length || groups[groups.length - 1].date !== r.date) groups.push({ date: r.date, items: [] });
    groups[groups.length - 1].items.push(r);
  }
  const loading = cardio === null;
  const nothing = !loading && rows.length === 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {logging
        ? <ManualLog sets={sets} onSaved={(next) => { setSets(next); setRange("today"); }} onClose={() => setLogging(false)} />
        : (
          <button onClick={() => setLogging(true)} style={{ ...btnGhost, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <PencilLine size={15} /> {t("hist.logBtn")}
          </button>
        )}

      <Toggle value={range} onChange={(v) => { setRange(v); setPage(0); setArmed(null); }}
        options={["today", "week", "earlier"].map((k) => [k, (
          <>{t("hist.tab." + k)}{!loading && count[k] > 0 && <span style={{ marginLeft: 6, fontWeight: 500, opacity: 0.6 }}>{count[k]}</span>}</>
        )])} />

      <div role="group" aria-label={t("hist.showLabel")} style={{ display: "flex", gap: 6 }}>
        {[["all", t("hist.all")], ["cardio", t("ex.cardio")], ["strength", t("ex.strength")]].map(([k, label]) => (
          <button key={k} onClick={() => { setShow(k); setPage(0); }} aria-pressed={show === k} style={{
            padding: "6px 13px", borderRadius: 99, cursor: "pointer", fontSize: 12.5, fontWeight: 600,
            border: `1px solid ${show === k ? "rgba(61,214,196,0.55)" : "rgba(255,255,255,0.1)"}`,
            background: show === k ? "rgba(61,214,196,0.12)" : "transparent", color: show === k ? C.teal : C.muted,
          }}>{label}</button>
        ))}
      </div>

      {err && <div role="alert" style={{ fontSize: 12.5, color: C.over }}>{err}</div>}
      {loading && show !== "strength" && <div style={{ fontSize: 12.5, color: C.faint }}>{t("hist.loading")}</div>}

      {nothing && (
        <Empty title={t("hist.emptyTitle")}
          body={show === "cardio" ? t("hist.emptyCardio") : show === "strength" ? t("hist.emptyStrength") : t("hist.emptyAll")} />
      )}

      {!loading && !nothing && inRange.length === 0 && (
        <div style={{ fontSize: 13, color: C.muted, textAlign: "center", padding: "22px 0" }}>{t("hist.none." + range)}</div>
      )}

      {groups.map((g) => (
        <Card key={g.date} pad={14}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 14, color: C.text }}>{dayTitle(g.date, today)}</span>
            {g.items.some((r) => r.kind === "cardio") && (
              <span style={{ fontSize: 12, color: C.faint }}>
                {t("hist.burned", { n: g.items.reduce((a, r) => a + (r.kind === "cardio" ? r.c.kcal : 0), 0) })}
              </span>
            )}
          </div>
          {g.items.map((r) => {
            const isArmed = armed === r.key;
            const cardioRow = r.kind === "cardio";
            const n = cardioRow ? 0 : goodReps(r.s), total = cardioRow ? 0 : repCount(r.s);
            const time = cardioRow ? "" : new Date(r.s.ts).toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" });
            return (
              <div key={r.key} data-row={r.kind} style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 0", borderTop: `1px solid ${C.panel2}` }}>
                <span style={{ width: 34, height: 34, borderRadius: 11, background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {cardioRow ? <HeartPulse size={17} color={C.over} /> : <Dumbbell size={17} color={C.teal} />}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: C.text, fontWeight: 600 }}>{cardioRow ? showCardioActivity(r.c.activity) : liftLabel(r.s.lift)}
                    {!cardioRow && records.has(r.s.id) && <span data-record title={t("rec.badgeTitle")} style={{ display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 7, fontSize: 11, fontWeight: 700, color: C.warn, verticalAlign: "1px" }}><Trophy size={12} />{t("rec.badge")}</span>}
                  </div>
                  <div style={{ fontSize: 12.5, color: C.faint, fontFamily: FONT_MONO, marginTop: 1 }}>
                    {cardioRow ? showCardioDetail(r.c.detail)
                      : `${time}${n !== total ? " · " + t("hist.counted", { n: total }) : ""}`}
                  </div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontFamily: FONT_NUM, fontSize: 19, fontWeight: 600, color: cardioRow ? C.teal : C.text, lineHeight: 1.1 }}>
                    {cardioRow ? r.c.kcal : setLine(r.s.weightLb, n)}
                  </div>
                  {cardioRow && <div style={{ fontSize: 11, color: C.faint }}>{t("u.kcal")}</div>}
                </div>
                {isArmed ? (
                  <button onClick={() => remove(r)} style={{ background: "rgba(255,107,94,0.14)", border: `1px solid ${C.over}`, color: C.over, borderRadius: 10, padding: "8px 10px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}>
                    {t("hist.confirm")}
                  </button>
                ) : (
                  <button onClick={() => ask(r.key)} aria-label={t("hist.delAria", { what: cardioRow ? showCardioActivity(r.c.activity) : liftLabel(r.s.lift) })}
                    style={{ background: "transparent", border: "none", color: C.faint, cursor: "pointer", padding: 9, display: "flex", flexShrink: 0 }}>
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
            );
          })}
        </Card>
      ))}

      {range === "earlier" && pages > 1 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <button onClick={() => { setPage(pageNow - 1); setArmed(null); }} disabled={pageNow === 0}
            style={{ ...btnGhost, width: "auto", padding: "9px 14px", display: "flex", alignItems: "center", gap: 4, opacity: pageNow === 0 ? 0.4 : 1, cursor: pageNow === 0 ? "default" : "pointer" }}>
            <ChevronLeft size={15} /> {t("hist.newer")}
          </button>
          <span data-page style={{ fontSize: 12.5, color: C.muted }}>{t("hist.page", { n: pageNow + 1, total: pages })}</span>
          <button onClick={() => { setPage(pageNow + 1); setArmed(null); }} disabled={pageNow >= pages - 1}
            style={{ ...btnGhost, width: "auto", padding: "9px 14px", display: "flex", alignItems: "center", gap: 4, opacity: pageNow >= pages - 1 ? 0.4 : 1, cursor: pageNow >= pages - 1 ? "default" : "pointer" }}>
            {t("hist.older")} <ChevronRight size={15} />
          </button>
        </div>
      )}
      {!nothing && show !== "cardio" && sets.length > 0 && (
        <div data-sync={sync} style={{ fontSize: 11.5, color: sync === "off" ? C.warn : C.faint, lineHeight: 1.5, textAlign: "center" }}>
          {sync === "ok" ? t("hist.whereSynced") : sync === "off" ? t("hist.whereOff") : t("hist.whereLocal")}
        </div>
      )}
    </div>
  );
}
