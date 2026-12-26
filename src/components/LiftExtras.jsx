// LiftExtras.jsx — the parts of the Strength section that aren't the camera
// coach: logging the weight for a set, and the "next set" suggestions.
import React from "react";
import { Minus, Plus, ArrowUp, ArrowDown, Equal } from "lucide-react";
import { C, FONT_DISPLAY, FONT_NUM, Label, input } from "./ui.jsx";
import { t } from "../lib/i18n.js";
import { isMetric, wOut, wUnit } from "../lib/units.js";
import { suggestLoads, suggestBodyweight, oneRepMax } from "../lib/progression.js";
import { BODYWEIGHT_LIFTS, BARBELL_LIFTS, liftLabel } from "../lib/lifts.js";
import { platesPerSide, plateText } from "../lib/plates.js";
export { liftLabel };

// plates come in different sizes in each system
export const plateStep = () => (isMetric() ? 2.5 : 5);
export const barWeight = () => (isMetric() ? 20 : 45);
const num = (n) => String(Math.round(n * 10) / 10);

/* "135 lb × 8", "8 reps", or "60 kg × 5" for a logged set. */
export function setLine(weightLb, reps) {
  return weightLb > 0
    ? t("log.line", { w: num(wOut(weightLb, 1)), wu: wUnit(), n: reps })
    : t("co.reps", { n: reps, s: reps === 1 ? "" : "s" });
}

/* Weight + good reps for the set just finished. */
export function SetLogger({ lift, weightTxt, onWeight, good, onGood }) {
  const bodyweight = BODYWEIGHT_LIFTS.has(lift);
  const stepBtn = { width: 44, height: 46, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.055)", color: C.text, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
      {!bodyweight && (
        <div style={{ flex: 1, minWidth: 0 }}>
          <Label>{t("log.weight", { wu: wUnit() })}</Label>
          <input type="number" inputMode="decimal" min="0" value={weightTxt} placeholder={String(barWeight())}
            onChange={(e) => onWeight(e.target.value)} style={input} />
        </div>
      )}
      <div style={{ flex: bodyweight ? 1 : "0 0 auto" }}>
        <Label>{t("log.good")}</Label>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button onClick={() => onGood(Math.max(0, good - 1))} aria-label={t("log.fewer")} style={stepBtn}><Minus size={16} /></button>
          <div style={{ minWidth: 40, textAlign: "center", fontFamily: FONT_NUM, fontSize: 28, fontWeight: 600, color: C.text, lineHeight: 1 }}>{good}</div>
          <button onClick={() => onGood(good + 1)} aria-label={t("log.more")} style={stepBtn}><Plus size={16} /></button>
        </div>
      </div>
    </div>
  );
}

/* "Each side: 45 + 10" for a barbell weight (in the person's unit). */
export function PlateLine({ total }) {
  const p = platesPerSide(total, barWeight(), isMetric() ? "metric" : "imperial");
  if (!p) return null;
  return <div data-plates style={{ fontSize: 12.5, color: C.text, marginTop: 3 }}>{p.length ? t("plates.side", { p: plateText(p) }) : t("plates.empty")}</div>;
}

/* What to load next for each training goal, from one set.
   No weight means bodyweight advice for push-ups and pull-ups, and for any
   exercise when `anyBodyweight` is set (the type-it-in form, where an empty
   weight box means "no added weight"). */
export function NextSet({ lift, weightLb, reps, anyBodyweight = false }) {
  const bodyweight = !(weightLb > 0) && (anyBodyweight || BODYWEIGHT_LIFTS.has(lift));
  if (!(reps > 0)) return null;
  if (!bodyweight && !(weightLb > 0))
    return <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>{t("sg.needWeight")}</div>;

  const wu = wUnit();
  const w = bodyweight ? 0 : wOut(weightLb, 1);
  // a barbell can't go below the empty bar; dumbbells, machines and added weight can
  const least = BARBELL_LIFTS.has(lift) ? barWeight() : plateStep();
  const rows = bodyweight ? suggestBodyweight({ reps }) : suggestLoads({ weight: w, reps, step: plateStep(), min: least });
  const tone = { strength: C.over, growth: C.teal, endurance: C.protein };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, gap: 8 }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 14, color: C.text }}>{t("sg.title")}</span>
        <span style={{ fontSize: 12, color: C.faint }}>{t("sg.basedOn", { set: setLine(bodyweight ? null : weightLb, reps) })}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((r) => {
          const up = r.delta > 0, down = r.delta < 0;
          const Icon = up ? ArrowUp : down ? ArrowDown : Equal;
          const change = bodyweight ? null
            : r.delta === 0 ? t("sg.same") : `${up ? "+" : "−"}${num(Math.abs(r.delta))} ${wu}`;
          const target = r.kind === "top" ? `${r.reps}–${r.hi}` : String(r.reps);
          return (
            <div key={r.id} data-focus={r.id} style={{ background: C.panel2, borderRadius: 14, padding: "11px 13px" }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <div>
                  <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: 99, background: tone[r.id], marginRight: 7, verticalAlign: "middle" }} />
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: C.text }}>{t("sg.focus." + r.id)}</span>
                  <span style={{ fontSize: 12, color: C.faint, marginLeft: 8 }}>{r.id === "endurance" ? t("sg.rangePlus", { lo: r.lo }) : t("sg.range", { lo: r.lo, hi: r.hi })}</span>
                </div>
                {!bodyweight && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 600, color: up ? C.good : down ? C.warn : C.muted, whiteSpace: "nowrap" }}>
                    <Icon size={12} />{change}
                  </span>
                )}
              </div>
              {!bodyweight && (
                <div style={{ fontFamily: FONT_NUM, fontSize: 26, fontWeight: 600, color: C.text, lineHeight: 1.15, marginTop: 4 }}>
                  {num(r.weight)} <span style={{ fontSize: 14, color: C.muted, fontWeight: 500 }}>{wu}</span>
                  <span style={{ color: C.faint, margin: "0 7px", fontSize: 18 }}>×</span>
                  {target} <span style={{ fontSize: 14, color: C.muted, fontWeight: 500 }}>{t("sg.repsWord")}</span>
                </div>
              )}
              {!bodyweight && BARBELL_LIFTS.has(lift) && <PlateLine total={r.weight} />}
              <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginTop: 4 }}>
                {bodyweight ? t("sg.bw." + r.kind, { n: target }) : t("sg.why." + r.kind, { n: reps, lo: r.lo })}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11.5, color: C.faint, lineHeight: 1.5, marginTop: 10 }}>
        {!bodyweight && t("sg.est", { w: num(Math.round(oneRepMax(w, reps) / plateStep()) * plateStep()), wu })}
        {lift === "clean" && <> {t("sg.cleanNote")}</>}
        {bodyweight && t("sg.bwNote")}
      </div>
    </div>
  );
}
