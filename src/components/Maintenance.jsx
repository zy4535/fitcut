// Maintenance.jsx — maintenance calories measured from the person's own logs
// (lib/maintenance.js), with a switch to base the daily budget on them.
import React from "react";
import { C, FONT_DISPLAY, FONT_NUM, Card, Bar } from "./ui.jsx";
import { t } from "../lib/i18n.js";
import { usePrefs, choosePref } from "../lib/prefs.js";
import { paceOut, paceUnit } from "../lib/units.js";
import { MIN_FOOD_DAYS, MIN_WEIGHINS, MIN_SPAN } from "../lib/maintenance.js";

export default function MaintenanceCard({ m, formula }) {
  const { measured } = usePrefs();
  const f = Math.round(formula / 10) * 10;
  const title = <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 14, color: C.text, marginBottom: 8 }}>{t("mt.title")}</div>;
  const para = { fontSize: 12.5, color: C.muted, lineHeight: 1.55 };
  if (!m.ok) {
    return (
      <Card>
        {title}
        <div style={para}>{t(m.why === "noisy" ? "mt.noisy" : "mt.need")}</div>
        {m.why !== "noisy" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
            {[[t("mt.foodDays"), m.foodDays, MIN_FOOD_DAYS], [t("mt.weighIns"), m.weighIns, MIN_WEIGHINS], [t("mt.span"), m.span, MIN_SPAN]].map(([label, n, need]) => (
              <div key={label}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: C.muted, marginBottom: 5 }}><span>{label}</span><b style={{ color: n >= need ? C.good : C.text }}>{Math.min(n, need)} / {need}</b></div>
                <Bar pct={n / need} color={n >= need ? C.good : C.teal} height={6} />
              </div>
            ))}
          </div>
        )}
        {m.why !== "noisy" && <div style={{ fontSize: 11.5, color: C.faint, lineHeight: 1.5, marginTop: 10 }}>{t("mt.cover")}</div>}
      </Card>
    );
  }
  const diff = m.kcal - f, inUse = measured && !m.odd;
  const rate = paceOut(Math.abs(m.lbPerWeek));
  return (
    <Card>
      {title}
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span data-measured style={{ fontFamily: FONT_NUM, fontSize: 40, fontWeight: 600, lineHeight: 1, color: m.odd ? C.warn : C.teal }}>{m.kcal}</span>
        <span style={{ fontSize: 13, color: C.muted }}>± {m.se} {t("mt.perDay")}</span>
      </div>
      <div style={{ ...para, marginTop: 8 }}>
        {t("mt.how", { eat: m.avgEaten, rate, pu: paceUnit(), dir: t(m.lbPerWeek > 0 ? "mt.gaining" : "mt.losing"), days: m.foodDays, w: m.weighIns })}{" "}
        {t(Math.abs(diff) < 50 ? "mt.same" : diff > 0 ? "mt.above" : "mt.below", { f, d: Math.abs(diff) })}
      </div>
      {m.odd ? <div role="note" style={{ ...para, color: C.warn, marginTop: 8 }}>{t("mt.odd")}</div> : (
        <label style={{ display: "flex", alignItems: "flex-start", gap: 9, marginTop: 12, cursor: "pointer", fontSize: 13.5, color: C.text, lineHeight: 1.45 }}>
          <input type="checkbox" checked={inUse} onChange={(e) => choosePref("measured", e.target.checked)} style={{ marginTop: 2 }} />
          <span>{t("mt.use")}<span style={{ display: "block", fontSize: 11.5, color: C.faint, marginTop: 2 }}>{t("mt.useNote")}</span></span>
        </label>
      )}
    </Card>
  );
}
