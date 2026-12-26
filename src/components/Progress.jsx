// Progress.jsx — strength over time for one lift at a time, with its records.
import React, { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { C, FONT_DISPLAY, FONT_NUM, Card, Empty, input } from "./ui.jsx";
import { t, shortDate } from "../lib/i18n.js";
import { usePrefs } from "../lib/prefs.js";
import { wOut, wUnit } from "../lib/units.js";
import { loadSets, syncSets, goodReps } from "../lib/liftLog.js";
import { liftLabel } from "../lib/lifts.js";
import { liftProgress, liftsLogged } from "../lib/records.js";
import { dayOf } from "../lib/calc.js";
import { setLine } from "./LiftExtras.jsx";

export default function Progress() {
  usePrefs();
  const [sets, setSets] = useState(() => loadSets());
  const [picked, setPicked] = useState(null);
  useEffect(() => { let live = true; syncSets().then((r) => { if (live) setSets(r.sets); }); return () => { live = false; }; }, []);

  const lifts = liftsLogged(sets);
  if (!lifts.length) return <Empty title={t("prog.emptyTitle")} body={t("prog.emptyBody")} />;
  const lift = picked && lifts.includes(picked) ? picked : lifts[0];
  const p = liftProgress(sets, lift);
  const weighted = p.kind === "weight";
  const show = (v) => (weighted ? Math.round(wOut(v, 1)) : v);
  const unit = weighted ? wUnit() : t("sg.repsWord");
  const first = p.points[0], last = p.points[p.points.length - 1];
  const change = p.points.length > 1 ? show(last.value) - show(first.value) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <select value={lift} onChange={(e) => setPicked(e.target.value)} aria-label={t("hist.exercise")} style={input}>
        {lifts.map((k) => <option key={k} value={k}>{liftLabel(k)}</option>)}
      </select>
      <Card>
        <div style={{ fontSize: 13, color: C.muted }}>{t(weighted ? "prog.e1" : "prog.reps")}</div>
        {last ? (
          <>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <span style={{ fontFamily: FONT_NUM, fontSize: 38, fontWeight: 600, lineHeight: 1.1 }}>{show(last.value)} <span style={{ fontSize: 16, color: C.muted, fontWeight: 500 }}>{unit}</span></span>
              {change != null && <span style={{ fontSize: 13, fontWeight: 600, color: change > 0 ? C.good : change < 0 ? C.warn : C.muted }}>{t("prog.since", { n: `${change > 0 ? "+" : change < 0 ? "−" : "±"}${Math.abs(change)} ${unit}`, date: shortDate(first.date) })}</span>}
            </div>
            {p.points.length > 1 ? <Chart points={p.points} show={show} /> : <div style={{ fontSize: 12.5, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>{t("prog.oneDay")}</div>}
          </>
        ) : <div style={{ fontSize: 12.5, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>{t("prog.highReps")}</div>}
      </Card>
      <Card>
        <div style={{ display: "flex", alignItems: "center", gap: 7, fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 14, marginBottom: 4 }}><Trophy size={15} color={C.warn} />{t("prog.records")}</div>
        {weighted && p.best && <Rec label={t("prog.bestE1")} value={`${show(p.best.value)} ${unit}`} note={`${setLine(p.best.set.weightLb, goodReps(p.best.set))} · ${shortDate(p.best.date)}`} />}
        {p.heaviest && <Rec label={t("prog.heaviest")} value={setLine(p.heaviest.weightLb, goodReps(p.heaviest))} note={shortDate(dayOf(p.heaviest.ts))} />}
        {p.mostReps && <Rec label={t("prog.mostReps")} value={setLine(p.mostReps.weightLb, goodReps(p.mostReps))} note={shortDate(dayOf(p.mostReps.ts))} />}
        <div style={{ fontSize: 11.5, color: C.faint, lineHeight: 1.5, marginTop: 10 }}>{t("prog.count", { n: p.sets })}{weighted ? " " + t("prog.e1Note") : ""}</div>
      </Card>
    </div>
  );
}
function Rec({ label, value, note }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, padding: "9px 0", borderBottom: `1px solid ${C.panel2}` }}>
      <span style={{ fontSize: 13, color: C.muted }}>{label}</span>
      <span style={{ textAlign: "right" }}>
        <span style={{ fontFamily: FONT_NUM, fontSize: 19, fontWeight: 600 }}>{value}</span>
        <span style={{ display: "block", fontSize: 11.5, color: C.faint }}>{note}</span>
      </span>
    </div>
  );
}
function Chart({ points, show }) {
  const W = 320, H = 130, pl = 30, pr = 10, pt = 10, pb = 20;
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points[points.length - 1].date);
  const vs = points.map((p) => show(p.value));
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const x = (p) => pl + ((Date.parse(p.date) - t0) / (t1 - t0 || 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const d = points.map((p, i) => `${i ? "L" : "M"} ${x(p).toFixed(1)} ${y(vs[i]).toFixed(1)}`).join(" ");
  const tx = { fontSize: 9.5, fill: C.muted };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("prog.chartAria", { a: vs[0], b: vs[vs.length - 1] })} style={{ width: "100%", display: "block", marginTop: 10 }}>
      {[lo, (lo + hi) / 2, hi].map((v, i) => (
        <g key={i}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" /><text x={pl - 5} y={y(v) + 3} textAnchor="end" style={tx}>{Math.round(v)}</text></g>
      ))}
      <path className="fc-draw" pathLength="1" d={d} fill="none" stroke={C.teal} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <g className="fc-late">{points.map((p, i) => <circle key={p.date} cx={x(p)} cy={y(vs[i])} r={points.length > 30 ? 2 : 3.4} fill={C.bg} stroke={C.teal} strokeWidth="1.8" />)}</g>
      <text x={pl} y={H - 5} style={tx}>{shortDate(points[0].date)}</text>
      <text x={W - pr} y={H - 5} textAnchor="end" style={tx}>{shortDate(points[points.length - 1].date)}</text>
    </svg>
  );
}
