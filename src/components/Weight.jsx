import React, { useState } from "react";
import { C, FONT_MONO, FONT_NUM, Card, Stat, Label, input, btnPrimary, Empty } from "./ui.jsx";
import { todayStr } from "../lib/calc.js";
import { t, shortDate } from "../lib/i18n.js";
import { wOut, wIn, wUnit } from "../lib/units.js";
import { weightTrend } from "../lib/maintenance.js";
import MaintenanceCard from "./Maintenance.jsx";

// weighIns = the weigh-ins of the goal session in progress (all of them if sessions are off)
export default function Weight({ weighIns, profile, addWeigh, session = null, hasPast = false, maintenance = null, formula = 0 }) {
  const [w, setW] = useState("");
  const [date, setDate] = useState(todayStr());
  const bulk = profile?.mode === "bulk";

  const wu = wUnit();
  // typed in the person's units; always stored in pounds
  const submit = () => { if (!w) return; addWeigh({ date, weight: wIn(+w) }); setW(""); };

  const start = session?.startWeight ?? weighIns[0]?.weight ?? profile?.startWeight;
  const cur = weighIns[weighIns.length - 1]?.weight ?? profile?.currentWeight;
  const goal = profile?.goalWeight;
  const delta = start != null && cur != null ? cur - start : null;
  const onTrack = delta == null ? true : bulk ? delta >= 0 : delta <= 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <Label>{t("weight.logLabel")}</Label>
        <input type="number" inputMode="decimal" step="0.1" placeholder={t("weight.placeholder", { wu })} value={w}
          onChange={(e) => setW(e.target.value)} style={{ ...input, marginBottom: 8 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={input} />
          <button onClick={submit} style={{ ...btnPrimary, width: "auto", paddingLeft: 22, paddingRight: 22 }}>{t("weight.log")}</button>
        </div>
      </Card>

      {weighIns.length > 0 && (
        <Card>
          <TrendChart key={weighIns[0].id ?? weighIns[0].date} data={weighIns} goal={goal} bulk={bulk} />
          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <Stat label={t("stat.start")} value={start != null ? wOut(start) : "—"} unit={wu} />
            <Stat label={t("stat.current")} value={cur != null ? wOut(cur) : "—"} unit={wu} />
            <Stat label={t("stat.goal")} value={goal != null ? wOut(goal) : "—"} unit={wu} accent={C.good} />
          </div>
          {delta != null && (
            <div style={{ marginTop: 12, fontFamily: FONT_MONO, fontSize: 14, fontWeight: 500, color: onTrack ? C.good : C.warn }}>
              {t("weight.sinceStart", { arrow: delta >= 0 ? "▲" : "▼", n: wOut(Math.abs(delta)), wu })}
              {goal != null && (bulk ? (goal > cur ? t("weight.toGoal", { n: wOut(goal - cur), wu }) : t("weight.reached"))
                                     : (cur > goal ? t("weight.toGoal", { n: wOut(cur - goal), wu }) : t("weight.reached")))}
            </div>
          )}
          {session && (
            <div style={{ fontSize: 11, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>
              {t("weight.sessionSince", { date: shortDate(session.startDate) })}{hasPast ? " " + t("weight.pastHint") : ""}
            </div>
          )}
        </Card>
      )}

      {maintenance && formula > 0 && <MaintenanceCard m={maintenance} formula={formula} />}

      {weighIns.length === 0 && <Empty title={t("weight.empty.title")} body={t("weight.empty.body")} />}
    </div>
  );
}


function TrendChart({ data, goal, bulk }) {
  const [sel, setSel] = useState(data.length - 1);          // most recent selected by default
  const selIdx = Math.min(sel, data.length - 1);            // stays valid as new points arrive
  const W = 320, H = 120, pad = 12;
  const ws = data.map((d) => d.weight);
  // enough points for smoothing to mean something: the trend leads and the raw line steps back
  const trend = data.length >= 5 ? weightTrend(data) : null;
  const all = goal != null ? [...ws, goal] : ws;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
  const x = (i) => pad + (i / Math.max(1, data.length - 1)) * (W - 2 * pad);
  const y = (v) => pad + (1 - (v - min) / span) * (H - 2 * pad);
  const path = data.map((d, i) => `${i ? "L" : "M"} ${x(i)} ${y(d.weight)}`).join(" ");
  const area = `${path} L ${x(data.length - 1)} ${H - pad} L ${x(0)} ${H - pad} Z`;
  const dotR = data.length > 30 ? 2 : 3.2;

  const s = data[selIdx];
  const prev = selIdx > 0 ? data[selIdx - 1] : null;
  const chg = prev ? s.weight - prev.weight : null;
  const chgGood = chg == null ? true : bulk ? chg >= 0 : chg <= 0;

  // tap anywhere on the chart: select the nearest point
  const onTap = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0, bestD = Infinity;
    data.forEach((_, i) => { const d = Math.abs(x(i) - px); if (d < bestD) { bestD = d; best = i; } });
    setSel(best);
  };

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block", cursor: "pointer", touchAction: "manipulation" }}
        onClick={onTap} role="img" aria-label={t("weight.chartAria")}>
        <defs>
          <linearGradient id="wtFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.teal} stopOpacity="0.3" />
            <stop offset="100%" stopColor={C.teal} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wtLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={C.teal} />
            <stop offset="100%" stopColor={C.mint} />
          </linearGradient>
        </defs>
        {goal != null && (
          <>
            <line x1={pad} x2={W - pad} y1={y(goal)} y2={y(goal)} stroke={C.good} strokeWidth="1" strokeDasharray="3 5" opacity="0.75" />
            <text x={W - pad} y={y(goal) - 4} textAnchor="end" style={{ fontSize: 8.5, fill: C.good, opacity: 0.9 }}>{t("stat.goal")} {wOut(goal)}</text>
          </>
        )}
        <path className="fc-late" d={area} fill="url(#wtFill)" />
        {trend && <path className="fc-late" d={path} fill="none" stroke={C.teal} strokeWidth="1.2" opacity="0.4" strokeLinejoin="round" />}
        <path className="fc-draw" pathLength="1" fill="none" stroke="url(#wtLine)" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"
          d={trend ? trend.map((v, i) => `${i ? "L" : "M"} ${x(i)} ${y(v)}`).join(" ") : path}
          style={{ filter: "drop-shadow(0 3px 8px rgba(61,214,196,0.45))" }} />
        {/* selected-point crosshair */}
        <line x1={x(selIdx)} x2={x(selIdx)} y1={pad - 2} y2={H - pad + 2} stroke="rgba(255,255,255,0.16)" strokeWidth="1" strokeDasharray="2 3" />
        <g className="fc-late">
          {data.map((d, i) => i !== selIdx && (
            <circle key={i} cx={x(i)} cy={y(d.weight)} r={dotR} fill={C.bg} stroke={C.teal} strokeWidth="1.6" />
          ))}
          <circle className="fc-halo" cx={x(selIdx)} cy={y(s.weight)} r="5" fill={C.mint} />
          <circle cx={x(selIdx)} cy={y(s.weight)} r="5" fill="#fff" stroke={C.teal} strokeWidth="2.5" />
        </g>
      </svg>
      {/* readout for the selected weigh-in */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 10,
        background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: "8px 12px" }}>
        <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: C.muted }}>{shortDate(s.date)}</span>
        <span style={{ fontFamily: FONT_NUM, fontSize: 22, fontWeight: 600, color: C.text }}>{wOut(s.weight)} <span style={{ fontFamily: FONT_MONO, fontSize: 12, fontWeight: 500, color: C.muted }}>{wUnit()}</span></span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: chg == null ? C.faint : chgGood ? C.good : C.warn }}>
          {chg == null ? t("weight.first") : t("weight.vsPrev", { arrow: chg >= 0 ? "▲" : "▼", n: wOut(Math.abs(chg)) })}
        </span>
      </div>
      {trend && (
        <div data-trend style={{ fontSize: 13, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
          {t("weight.trend")} <b style={{ fontFamily: FONT_NUM, fontSize: 18, fontWeight: 600, color: C.mint }}>{wOut(trend[selIdx])} {wUnit()}</b>
          <span style={{ display: "block", fontSize: 11.5, color: C.faint }}>{t("weight.trendNote")}</span>
        </div>
      )}
      <div style={{ fontSize: 11, color: C.faint, marginTop: 6 }}>{t("weight.tapHint")}</div>
    </div>
  );
}
