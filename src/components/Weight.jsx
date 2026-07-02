import React, { useState } from "react";
import { C, FONT_MONO, Card, Stat, Label, input, btnPrimary, Empty } from "./ui.jsx";
import { r1, todayStr } from "../lib/calc.js";

export default function Weight({ weighIns, profile, addWeigh }) {
  const [w, setW] = useState("");
  const [date, setDate] = useState(todayStr());
  const bulk = profile?.mode === "bulk";

  const submit = () => { if (!w) return; addWeigh({ date, weight: +w }); setW(""); };

  const start = weighIns[0]?.weight ?? profile?.startWeight;
  const cur = weighIns[weighIns.length - 1]?.weight ?? profile?.currentWeight;
  const goal = profile?.goalWeight;
  const delta = start != null && cur != null ? cur - start : null;
  const onTrack = delta == null ? true : bulk ? delta >= 0 : delta <= 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <Label>Log today’s weight</Label>
        <input type="number" inputMode="decimal" step="0.1" placeholder="Weight (lb)" value={w}
          onChange={(e) => setW(e.target.value)} style={{ ...input, marginBottom: 8 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={input} />
          <button onClick={submit} style={{ ...btnPrimary, width: "auto", paddingLeft: 22, paddingRight: 22 }}>Log</button>
        </div>
      </Card>

      {weighIns.length > 0 && (
        <Card>
          <TrendChart data={weighIns} goal={goal} bulk={bulk} />
          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <Stat label="Start" value={start != null ? r1(start) : "—"} unit="lb" />
            <Stat label="Current" value={cur != null ? r1(cur) : "—"} unit="lb" />
            <Stat label="Goal" value={goal != null ? r1(goal) : "—"} unit="lb" accent={C.good} />
          </div>
          {delta != null && (
            <div style={{ marginTop: 12, fontFamily: FONT_MONO, fontSize: 13, color: onTrack ? C.good : C.warn }}>
              {delta >= 0 ? "▲" : "▼"} {r1(Math.abs(delta))} lb since start
              {goal != null && (bulk ? (goal > cur ? ` · ${r1(goal - cur)} lb to goal` : " · goal reached 🎉")
                                     : (cur > goal ? ` · ${r1(cur - goal)} lb to goal` : " · goal reached 🎉"))}
            </div>
          )}
        </Card>
      )}

      {weighIns.length === 0 && <Empty title="No weigh-ins yet"
        body="Step on the scale each morning and log it here. FitCut plots the trend so day-to-day water-weight noise doesn’t spook you." />}
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso) => { const [, m, d] = iso.split("-"); return `${MONTHS[+m - 1]} ${+d}`; };

function TrendChart({ data, goal, bulk }) {
  const [sel, setSel] = useState(data.length - 1);          // most recent selected by default
  const selIdx = Math.min(sel, data.length - 1);            // stays valid as new points arrive
  const W = 320, H = 104, pad = 10;
  const ws = data.map((d) => d.weight);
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
        onClick={onTap} role="img" aria-label="Weight trend — tap a point for details">
        <defs>
          <linearGradient id="wtFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.teal} stopOpacity="0.22" />
            <stop offset="100%" stopColor={C.teal} stopOpacity="0" />
          </linearGradient>
        </defs>
        {goal != null && <line x1={pad} x2={W - pad} y1={y(goal)} y2={y(goal)} stroke={C.good} strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />}
        <path d={area} fill="url(#wtFill)" />
        <path d={path} fill="none" stroke={C.teal} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {/* selected-point crosshair */}
        <line x1={x(selIdx)} x2={x(selIdx)} y1={pad - 2} y2={H - pad + 2} stroke={C.border} strokeWidth="1" />
        {data.map((d, i) => (
          <circle key={i} cx={x(i)} cy={y(d.weight)} r={i === selIdx ? 5 : dotR}
            fill={i === selIdx ? C.text : C.teal}
            stroke={i === selIdx ? C.teal : "none"} strokeWidth={i === selIdx ? 2.5 : 0} />
        ))}
      </svg>
      {/* readout for the selected weigh-in */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 10,
        background: C.panel2, borderRadius: 10, padding: "8px 12px" }}>
        <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: C.muted }}>{fmtDate(s.date)}</span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 15, fontWeight: 700, color: C.text }}>{r1(s.weight)} lb</span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: chg == null ? C.faint : chgGood ? C.good : C.warn }}>
          {chg == null ? "first entry" : `${chg >= 0 ? "▲" : "▼"} ${r1(Math.abs(chg))} vs prev`}
        </span>
      </div>
      <div style={{ fontSize: 10, color: C.faint, marginTop: 6 }}>Tap any point on the chart to inspect it.</div>
    </div>
  );
}
