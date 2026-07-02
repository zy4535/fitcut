import React, { useState } from "react";
import { supabase } from "../supabaseClient.js";
import { C, FONT_DISPLAY, page, input, btnPrimary } from "./ui.jsx";
import Legal from "./Legal.jsx";

export default function Auth() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [legal, setLegal] = useState(null); // null | "privacy" | "terms"
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const canSubmit = email && pw && (mode === "signin" || agreed);

  const submit = async () => {
    if (!canSubmit) return;
    setMsg(null); setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password: pw });
        if (error) throw error;
        setMsg({ ok: true, text: "Account created. If email confirmation is on, check your inbox, then sign in." });
        setMode("signin");
      }
    } catch (e) {
      setMsg({ ok: false, text: e.message || "Something went wrong." });
    } finally { setBusy(false); }
  };

  const LegalLink = ({ tab, children }) => (
    <button onClick={() => setLegal(tab)} style={{ background: "transparent", border: "none", padding: 0, color: C.teal, fontSize: "inherit", fontFamily: "inherit", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 2 }}>
      {children}
    </button>
  );

  return (
    <div style={{ ...page, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Legal open={!!legal} initialTab={legal || "privacy"} onClose={() => setLegal(null)} key={legal || "closed"} />
      <div style={{ width: "100%", maxWidth: 360 }}>
        <Mark />
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 30, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Fit<span style={{ color: C.teal }}>Cut</span>
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginBottom: 22, lineHeight: 1.5 }}>
          {mode === "signin" ? "Sign in to your tracker." : "Calories, macros, and cardio — one simple daily budget."}
        </div>

        <input placeholder="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ ...input, marginBottom: 10 }} />
        <input placeholder="Password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={pw} onChange={(e) => setPw(e.target.value)} style={{ ...input, marginBottom: 14 }} />

        {mode === "signup" && (
          <label style={{ display: "flex", gap: 9, alignItems: "flex-start", cursor: "pointer", marginBottom: 14, fontSize: 12, color: C.muted, lineHeight: 1.55 }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 2 }} />
            <span>
              I agree to the <LegalLink tab="terms">Terms of Use</LegalLink> and <LegalLink tab="privacy">Privacy Policy</LegalLink>, and I understand FitCut is a tracking tool, not medical advice.
            </span>
          </label>
        )}

        <button onClick={submit} disabled={busy || !canSubmit} style={{ ...btnPrimary, opacity: busy || !canSubmit ? 0.5 : 1, marginBottom: 14 }}>
          {busy ? "…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>

        {msg && <div style={{ fontSize: 12, color: msg.ok ? C.good : C.over, marginBottom: 14, lineHeight: 1.5 }}>{msg.text}</div>}

        <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(null); }}
          style={{ background: "transparent", border: "none", color: C.teal, fontSize: 13, cursor: "pointer", padding: 0 }}>
          {mode === "signin" ? "Need an account? Sign up" : "Have an account? Sign in"}
        </button>

        <div style={{ marginTop: 26, fontSize: 11, color: C.faint }}>
          <LegalLink tab="privacy">Privacy</LegalLink>
          <span style={{ margin: "0 8px" }}>·</span>
          <LegalLink tab="terms">Terms</LegalLink>
        </div>
      </div>
    </div>
  );
}

// Small brand mark: the app's gauge, reduced to a glyph.
function Mark() {
  return (
    <svg width="40" height="26" viewBox="0 0 40 26" style={{ display: "block", marginBottom: 10 }} aria-hidden="true">
      <path d="M 4 22 A 16 16 0 0 1 36 22" fill="none" stroke={C.panel2} strokeWidth="6" strokeLinecap="round" />
      <path d="M 4 22 A 16 16 0 0 1 27 8.2" fill="none" stroke={C.teal} strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
