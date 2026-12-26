// Rest.jsx — the rest countdown (floats above the tab bar on every tab) and the
// row of buttons that sets how long to rest after each set.
import React from "react";
import { Timer, X } from "lucide-react";
import { C, FONT_NUM, Label } from "./ui.jsx";
import { t } from "../lib/i18n.js";
import { useRest, chooseRest, addRest, stopRest, clock, REST_CHOICES } from "../lib/restTimer.js";

export function RestBar() {
  const r = useRest();
  if (r.phase === "off") return null;
  const done = r.phase === "done";
  const btn = { background: "rgba(255,255,255,0.09)", border: "none", borderRadius: 10, color: C.text, height: 32, padding: "0 10px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center" };
  return (
    <div role="timer" aria-live={done ? "assertive" : "off"} data-rest={r.phase} className="fc-pop" style={{ pointerEvents: "auto", position: "relative", overflow: "hidden", display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 8px 14px", marginBottom: 8, borderRadius: 18, background: done ? "#123B2C" : "#17202A", border: `1px solid ${done ? "rgba(95,211,138,0.5)" : "rgba(255,255,255,0.12)"}`, boxShadow: "0 14px 30px -16px rgba(0,0,0,0.95)" }}>
      {!done && r.total > 0 && <span style={{ position: "absolute", left: 0, bottom: 0, height: 3, width: `${Math.min(100, (r.left / r.total) * 100)}%`, background: C.teal, transition: "width 0.25s linear" }} />}
      <Timer size={17} color={done ? C.good : C.teal} />
      <span style={{ flex: 1, fontSize: 13, color: done ? C.good : C.muted, fontWeight: 600 }}>{done ? t("rest.over") : t("rest.title")}</span>
      {!done && <span style={{ fontFamily: FONT_NUM, fontSize: 26, fontWeight: 600, color: C.text, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{clock(r.left)}</span>}
      {!done && <button onClick={() => addRest(15)} style={btn}>{t("rest.add")}</button>}
      <button onClick={stopRest} aria-label={t("rest.stop")} style={{ ...btn, padding: "0 8px" }}><X size={16} /></button>
    </div>
  );
}

export function RestPicker() {
  const { sec } = useRest();
  return (
    <div>
      <Label>{t("rest.after")}</Label>
      <div role="group" aria-label={t("rest.after")} style={{ display: "flex", gap: 5 }}>
        {REST_CHOICES.map((s) => (
          <button key={s} onClick={() => chooseRest(s)} aria-pressed={sec === s} style={{
            flex: 1, padding: "8px 0", borderRadius: 10, cursor: "pointer", fontSize: 12.5, fontWeight: 600,
            border: `1px solid ${sec === s ? "rgba(61,214,196,0.55)" : "rgba(255,255,255,0.1)"}`,
            background: sec === s ? "rgba(61,214,196,0.12)" : "transparent", color: sec === s ? C.teal : C.muted,
          }}>{s === 0 ? t("rest.off") : clock(s)}</button>
        ))}
      </div>
    </div>
  );
}
