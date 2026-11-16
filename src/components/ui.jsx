import React, { useEffect, useLayoutEffect, useState } from "react";
import { t } from "../lib/i18n.js";

// Colours. Surfaces are translucent so the ambient glow behind the app (index.css)
// shows through them; text and accent colours are solid.
export const C = {
  bg: "#0A0E13", panel: "rgba(255,255,255,0.045)", panel2: "rgba(255,255,255,0.065)", border: "rgba(255,255,255,0.09)",
  text: "#EEF3F8", muted: "#93A3B5", faint: "#617182",
  teal: "#3DD6C4", tealDim: "#2AA396", mint: "#7EE8B5", good: "#5FD38A", warn: "#F0B545", over: "#FF6B5E", protein: "#8FA8FF",
};
export const GRAD = "linear-gradient(135deg, #3DD6C4 0%, #7EE8B5 100%)";   // primary buttons, selected states
export const ON_GRAD = "#052620";                                          // text on that gradient
export const SHADOW = "inset 0 1px 0 rgba(255,255,255,0.05), 0 22px 44px -30px rgba(0,0,0,0.9)";
export const FONT_DISPLAY = "'Space Grotesk', system-ui, sans-serif";                      // wordmark + headings
export const FONT_NUM = "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif";       // big scoreboard numerals
// Small figures and data lines. (Named FONT_MONO from when this was a monospace face.)
export const FONT_MONO = "'Barlow Semi Condensed', system-ui, -apple-system, sans-serif";
export const FONT_BODY = "system-ui, -apple-system, 'Segoe UI', sans-serif";

// "#3DD6C4", 0.2 -> "rgba(61,214,196,0.2)"
export function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const page = { minHeight: "100vh", display: "flex", justifyContent: "center", fontFamily: FONT_BODY, color: C.text };
export const shell = { width: "100%", maxWidth: 440, minHeight: "100vh", display: "flex", flexDirection: "column", position: "relative" };
export const scroll = { flex: 1, overflowY: "auto", padding: "14px 16px 28px" };
export const input = { flex: 1, width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.055)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "12px 13px", color: C.text, fontSize: 16, fontFamily: FONT_BODY, outline: "none" };
export const btnPrimary = { background: GRAD, color: ON_GRAD, border: "none", borderRadius: 13, padding: "13px 16px", fontSize: 15, fontWeight: 700, fontFamily: FONT_BODY, cursor: "pointer", width: "100%", boxShadow: "0 12px 26px -14px rgba(61,214,196,0.85), inset 0 1px 0 rgba(255,255,255,0.35)" };
export const btnGhost = { background: "rgba(255,255,255,0.04)", color: C.teal, border: "1px solid rgba(255,255,255,0.12)", borderRadius: 13, padding: "12px 16px", fontSize: 14, fontWeight: 600, fontFamily: FONT_BODY, cursor: "pointer" };
export const foodRow = { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", background: "transparent", border: "none", borderRadius: 10, padding: "10px", cursor: "pointer", textAlign: "left" };
export const iconBtn = { background: "transparent", border: "none", color: C.faint, cursor: "pointer", padding: 4, display: "flex" };

export function Card({ children, pad = 16, glow }) {
  return (
    <div style={{
      position: "relative", overflow: "hidden", borderRadius: 20, padding: pad,
      background: glow
        ? `radial-gradient(90% 70% at 50% 108%, ${alpha(glow, 0.2)}, transparent 72%), linear-gradient(180deg, rgba(255,255,255,0.065), rgba(255,255,255,0.03))`
        : "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))",
      border: `1px solid ${C.border}`, boxShadow: SHADOW,
    }}>{children}</div>
  );
}
export function Stat({ label, value, unit, accent }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: "10px 12px 9px" }}>
      <div style={{ fontSize: 11.5, color: C.muted }}>{label}</div>
      <div style={{ fontFamily: FONT_NUM, fontSize: 28, fontWeight: 600, lineHeight: 1.1, color: accent ?? C.text, marginTop: 2 }}>{value}</div>
      <div style={{ fontSize: 11, color: C.faint }}>{unit}</div>
    </div>
  );
}
export function Mini({ label, value, target, color }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: "8px 10px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: C.muted }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, flexShrink: 0 }} />{label}
      </div>
      <div style={{ fontFamily: FONT_NUM, fontSize: 20, fontWeight: 600, lineHeight: 1.15, color: C.text, marginTop: 1 }}>
        {value}{target ? <span style={{ color: C.faint, fontWeight: 500 }}>/{target}</span> : ""}<span style={{ fontFamily: FONT_BODY, fontSize: 11, fontWeight: 400, color: C.faint }}> {t("u.g")}</span>
      </div>
    </div>
  );
}
// A labelled progress bar (cur of target).
export function Row({ label, cur, target, unit, color }) {
  const pct = Math.min(1, cur / (target || 1));
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 7 }}>
        <span style={{ fontSize: 13, color: C.muted }}>{label}</span>
        <span style={{ fontFamily: FONT_NUM, fontSize: 20, fontWeight: 600, color: C.text }}>{cur}<span style={{ color: C.faint, fontWeight: 500 }}> / {target} {unit}</span></span>
      </div>
      <Bar pct={pct} color={color} />
    </div>
  );
}
export function Bar({ pct, color, height = 10 }) {
  return (
    <div style={{ height, borderRadius: height, background: "rgba(255,255,255,0.07)", overflow: "hidden" }}>
      <div className="fc-bar-fill" style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, height: "100%", borderRadius: height,
        background: `linear-gradient(90deg, ${alpha(color, 0.65)}, ${color})`, boxShadow: `0 0 14px ${alpha(color, 0.55)}` }} />
    </div>
  );
}
export function Macro({ label, value, color, last }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: last ? 0 : 8 }}>
      <span style={{ fontSize: 12.5, color: C.muted }}><span style={{ color, marginRight: 6 }}>●</span>{label}</span>
      <span style={{ fontFamily: FONT_MONO, fontSize: 13, color: C.text }}>{value} {t("u.g")}</span>
    </div>
  );
}
// Translated text with emphasis: turns "<b>…</b>" inside a string into bold.
export function rich(str) {
  return String(str).split(/(<b>.*?<\/b>)/g).filter(Boolean).map((part, i) =>
    part.startsWith("<b>") ? <b key={i} style={{ color: C.text }}>{part.slice(3, -4)}</b> : <React.Fragment key={i}>{part}</React.Fragment>);
}
export function Label({ children }) {
  return <div style={{ fontSize: 12, color: C.muted, marginBottom: 6 }}>{children}</div>;
}
export function Field({ label, value, onChange }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <Label>{label}</Label>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} style={input} />
    </div>
  );
}
export function Toggle({ value, onChange, options }) {
  return (
    <div style={{ display: "flex", background: "rgba(255,255,255,0.055)", borderRadius: 14, padding: 4 }}>
      {options.map(([k, label]) => (
        <button key={k} onClick={() => onChange(k)} aria-pressed={value === k} style={{
          flex: 1, padding: "9px 0", border: "none", borderRadius: 11, cursor: "pointer",
          fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600,
          background: value === k ? GRAD : "transparent", color: value === k ? ON_GRAD : C.muted,
          boxShadow: value === k ? "0 8px 18px -10px rgba(61,214,196,0.8), inset 0 1px 0 rgba(255,255,255,0.3)" : "none",
        }}>{label}</button>
      ))}
    </div>
  );
}
export function Empty({ title, body, cta, onClick }) {
  return (
    <Card pad={22} glow={C.teal}>
      <BrandMark size={44} />
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 18, color: C.text, margin: "12px 0 8px" }}>{title}</div>
      <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.6, marginBottom: cta ? 18 : 0 }}>{body}</div>
      {cta && <button onClick={onClick} style={btnPrimary}>{cta}</button>}
    </Card>
  );
}
// The app's mark: its dial, reduced to a glyph. The lit part draws itself in.
export function BrandMark({ size = 40 }) {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 40 26" style={{ display: "block" }} aria-hidden="true">
      <defs><linearGradient id="fcMark" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={C.teal} /><stop offset="100%" stopColor={C.mint} /></linearGradient></defs>
      <path d="M 4 22 A 16 16 0 0 1 36 22" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" strokeLinecap="round" />
      <path className="fc-draw" pathLength="1" d="M 4 22 A 16 16 0 0 1 27 8.2" fill="none" stroke="url(#fcMark)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
export function Splash() {
  return (
    <div style={{ ...page, alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <BrandMark size={52} />
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 28, letterSpacing: "-0.02em", marginTop: 10 }}>
          Fit<span className="fc-accent-text">Cut</span>
        </div>
        <div style={{ color: C.faint, fontSize: 12, marginTop: 6 }}>{t("splash.loading")}</div>
      </div>
    </div>
  );
}
export function ConfigNotice() {
  return (
    <div style={{ ...page, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ maxWidth: 360 }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 20, marginBottom: 10 }}>FitCut isn’t configured yet</div>
        <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>
          Add your Supabase URL and anon key to a <code style={{ color: C.teal }}>.env</code> file
          (see <code style={{ color: C.teal }}>.env.example</code>), then restart the dev server.
        </div>
      </div>
    </div>
  );
}

// A number that counts up to its value when it first appears (and glides when it changes).
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
export function useCountUp(value, ms = 650) {
  const [shown, setShown] = useState(value);
  useIsoLayoutEffect(() => {
    if (typeof window === "undefined" || typeof requestAnimationFrame !== "function" || !Number.isFinite(value)) { setShown(value); return; }
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const from = shown === value ? 0 : shown;      // first appearance counts up from zero
    const t0 = performance.now();
    let raf;
    const step = (now) => {
      const k = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - Math.pow(1 - k, 3);   // a frame's timestamp can precede t0
      setShown(Math.round(from + (value - from) * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    setShown(from);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}
