// DayViews.jsx — the cards under the dial on Today: water, and the last 7 days.
import React, { useState } from "react";
import { Droplet, Flame, Minus, Plus } from "lucide-react";
import { C, FONT_DISPLAY, FONT_NUM, Card, Bar, alpha } from "./ui.jsx";
import { t, dateLocale, shortDate } from "../lib/i18n.js";
import { isMetric } from "../lib/units.js";
import { usePrefs, choosePref } from "../lib/prefs.js";

const ML_PER_OZ = 29.5735;
const CYAN = "#5BB8FF";
export const waterOut = (ml) => (isMetric() ? Math.round(ml) : Math.round(ml / ML_PER_OZ));
const small = { width: 38, height: 38, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.055)", color: C.text, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

export function WaterCard({ ml, setMl }) {
  const { waterGoal } = usePrefs();
  const [editing, setEditing] = useState(false);
  const u = t(isMetric() ? "u.ml" : "u.floz");
  const glasses = isMetric() ? [250, 500] : [8 * ML_PER_OZ, 16 * ML_PER_OZ];
  const step = glasses[0];
  const hit = ml >= waterGoal - 1;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, color: C.text, fontWeight: 600 }}><Droplet size={15} color={CYAN} />{t("water.title")}</span>
        <button onClick={() => setEditing((v) => !v)} aria-expanded={editing} aria-label={t("water.changeGoal")}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: FONT_NUM, fontSize: 22, fontWeight: 600, color: C.text }}>
          {waterOut(ml)}<span style={{ color: C.faint, fontWeight: 500, textDecoration: "underline dotted", textUnderlineOffset: 4 }}> / {waterOut(waterGoal)} {u}</span>
        </button>
      </div>
      <Bar pct={ml / waterGoal} color={hit ? C.good : CYAN} />
      {editing && (
        <div className="fc-pop" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
          <span style={{ flex: 1, fontSize: 12.5, color: C.muted }}>{t("water.goal")}</span>
          <button style={small} aria-label={t("water.goalLess")} onClick={() => choosePref("waterGoal", Math.max(500, Math.round(waterGoal - step)))}><Minus size={15} /></button>
          <span style={{ fontFamily: FONT_NUM, fontSize: 20, fontWeight: 600, minWidth: 74, textAlign: "center" }}>{waterOut(waterGoal)} {u}</span>
          <button style={small} aria-label={t("water.goalMore")} onClick={() => choosePref("waterGoal", Math.min(6000, Math.round(waterGoal + step)))}><Plus size={15} /></button>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button style={{ ...small, opacity: ml > 0 ? 1 : 0.4 }} disabled={!(ml > 0)} aria-label={t("water.remove", { n: waterOut(step), u })} onClick={() => setMl(Math.max(0, Math.round(ml - step)))}><Minus size={15} /></button>
        {glasses.map((g) => (
          <button key={g} onClick={() => setMl(Math.round(ml + g))} style={{ ...small, flex: 1, width: "auto", gap: 5, fontSize: 13.5, fontWeight: 600 }}>
            <Plus size={14} color={CYAN} />{waterOut(g)} {u}
          </button>
        ))}
      </div>
    </Card>
  );
}

/* Seven bars, one per day, against the daily budget. Tapping a day opens it in Food. */
export function WeekCard({ week, streak, maxStreak, budget, bulk, today, openDay }) {
  const top = Math.max(budget * 1.15, ...week.days.map((d) => d.kcal), 1);
  const H = 84;
  const tone = (d) => {
    if (bulk) return d.kcal >= (budget + d.burned) * 0.95 ? C.good : C.teal;
    return d.kcal > budget + d.burned ? C.over : C.good;
  };
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 14, color: C.text, fontWeight: 600 }}>{t("week.title")}</span>
        {streak > 0 && (
          <span data-streak={streak} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: C.warn }}>
            <Flame size={14} />{t(streak === 1 ? "week.streak1" : "week.streak", { n: streak >= maxStreak ? `${maxStreak}+` : streak })}
          </span>
        )}
      </div>
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 20 + (budget / top) * H, borderTop: "1px dashed rgba(255,255,255,0.28)" }} />
        <div style={{ display: "flex", gap: 6 }}>
          {week.days.map((d) => {
            const isToday = d.date === today;
            const wd = new Date(d.date + "T12:00:00").toLocaleDateString(dateLocale(), { weekday: "narrow" });
            return (
              <button key={d.date} data-day={d.date} onClick={() => openDay(d.date)}
                aria-label={`${shortDate(d.date)}: ${d.logged ? `${d.kcal} ${t("u.kcal")}` : t("week.notLogged")}`}
                style={{ flex: 1, background: "none", border: "none", padding: 0, cursor: "pointer" }}>
                <span style={{ display: "flex", alignItems: "flex-end", height: H }}>
                  <span style={{ width: "100%", borderRadius: 7, height: d.logged ? Math.max(5, (d.kcal / top) * H) : 5,
                    background: d.logged ? `linear-gradient(180deg, ${tone(d)}, ${alpha(tone(d), 0.45)})` : "rgba(255,255,255,0.09)", opacity: isToday ? 0.6 : 1 }} />
                </span>
                <span style={{ display: "block", height: 20, lineHeight: "24px", fontSize: 11.5, color: isToday ? C.text : C.faint, fontWeight: isToday ? 700 : 400 }}>{wd}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <Fact label={t("week.avgKcal")} value={week.avgKcal ?? "—"} unit={t("u.kcal")} />
        <Fact label={t("week.avgProtein")} value={week.avgProtein ?? "—"} unit={t("u.g")} />
        <Fact label={t("week.proteinDays")} value={week.proteinDays ?? "—"} unit={t("week.ofLogged", { n: week.loggedDays })} />
      </div>
      <div style={{ fontSize: 11.5, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>{t("week.note")}</div>
    </Card>
  );
}
function Fact({ label, value, unit }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontFamily: FONT_NUM, fontSize: 24, fontWeight: 600, lineHeight: 1.1, color: C.text }}>{value} <span style={{ fontSize: 13, color: C.muted, fontWeight: 500 }}>{unit}</span></div>
      <div style={{ fontSize: 11.5, color: C.muted, marginTop: 2 }}>{label}</div>
    </div>
  );
}
