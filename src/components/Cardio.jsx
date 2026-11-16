import React, { useState } from "react";
import { X } from "lucide-react";
import { C, FONT_DISPLAY, FONT_MONO, Card, Field, Label, input, btnPrimary, iconBtn } from "./ui.jsx";
import { acsmTreadmill, metCardio, CARDIO_METS, round, todayStr } from "../lib/calc.js";
import { t } from "../lib/i18n.js";
import { isMetric, spIn, spUnit, wOut, wUnit } from "../lib/units.js";
import { showCardioActivity, showCardioDetail } from "../lib/display.js";

export default function Cardio({ weightLb, todayCardio, addCardio, del }) {
  const [act, setAct] = useState("Treadmill");
  const [speed, setSpeed] = useState(() => (isMetric() ? "5.6" : "3.5"));   // typed in km/h or mph
  const [incline, setIncline] = useState("4");
  const [mins, setMins] = useState("30");
  const [manual, setManual] = useState(false);
  const [manualKcal, setManualKcal] = useState("");

  const mph = spIn(+speed || 0);            // the ACSM equations and the stored log use mph
  const auto = act === "Treadmill"
    ? acsmTreadmill(mph, +incline || 0, +mins || 0, weightLb)
    : metCardio(CARDIO_METS[act] ?? 6, +mins || 0, weightLb);
  const kcal = manual ? (+manualKcal || 0) : auto;

  const log = () => {
    if (kcal <= 0) return;
    // stored the same way in every language/unit setting; display.js re-formats it for the reader
    const mphText = isMetric() ? String(Math.round(mph * 100) / 100) : speed;
    const detail = act === "Treadmill" ? `${mphText} mph · ${incline}% · ${mins} min` : `${mins} min`;
    addCardio({ date: todayStr(), activity: act, kcal: round(kcal), detail });
    setManualKcal("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <Label>{t("cardio.activity")}</Label>
        <select value={act} onChange={(e) => setAct(e.target.value)} style={{ ...input, marginBottom: 12 }}>
          {["Treadmill", ...Object.keys(CARDIO_METS)].map((a) => <option key={a} value={a}>{showCardioActivity(a)}</option>)}
        </select>

        {act === "Treadmill" ? (
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <Field label={t("cardio.speed", { su: spUnit() })} value={speed} onChange={setSpeed} />
            <Field label={t("cardio.incline")} value={incline} onChange={setIncline} />
            <Field label={t("cardio.minutes")} value={mins} onChange={setMins} />
          </div>
        ) : (
          <div style={{ marginBottom: 12 }}><Field label={t("cardio.minutes")} value={mins} onChange={setMins} /></div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderRadius: 10, background: C.panel2, marginBottom: 12 }}>
          <span style={{ fontSize: 12, color: C.muted }}>{manual ? t("cardio.manual") : t("cardio.est")}</span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 24, fontWeight: 700, color: C.teal }}>{round(kcal)} <span style={{ fontSize: 12, color: C.muted }}>{t("u.kcal")}</span></span>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: C.muted, marginBottom: manual ? 10 : 14, cursor: "pointer" }}>
          <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
          {t("cardio.manualChk")}
        </label>
        {manual && <input type="number" placeholder={t("u.kcal")} value={manualKcal} onChange={(e) => setManualKcal(e.target.value)} style={{ ...input, marginBottom: 14 }} />}

        <button onClick={log} style={btnPrimary}>{t("cardio.log")}</button>
        {act === "Treadmill" && !manual && (
          <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>
            {t(mph < 4 ? "cardio.acsmWalk" : "cardio.acsmRun", { w: wOut(weightLb, 0), wu: wUnit() })}
          </div>
        )}
      </Card>

      {todayCardio.length > 0 && (
        <Card>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 8 }}>{t("cardio.today")}</div>
          {todayCardio.map((x) => (
            <div key={x.id} style={{ display: "flex", alignItems: "center", padding: "6px 0", borderTop: `1px solid ${C.panel2}` }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, color: C.text }}>{showCardioActivity(x.activity)}</div>
                <div style={{ fontSize: 12.5, color: C.faint, fontFamily: FONT_MONO }}>{showCardioDetail(x.detail)}</div>
              </div>
              <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: C.teal, marginRight: 10 }}>{x.kcal}</span>
              <button onClick={() => del(x.id)} style={iconBtn}><X size={14} /></button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
