import React, { useState } from "react";
import { supabase } from "../supabaseClient.js";
import { C, FONT_DISPLAY, page, input, btnPrimary, BrandMark } from "./ui.jsx";
import Legal from "./Legal.jsx";
import { t, LANG_OPTIONS } from "../lib/i18n.js";
import { getLang } from "../lib/prefsStore.js";
import { usePrefs, choosePref, currentPrefs } from "../lib/prefs.js";

// Supabase sends its sign-in errors in English; translate the common ones.
function authErrorText(msg) {
  if (!msg) return t("auth.generic");
  if (getLang() === "en") return msg;
  if (/invalid login credentials/i.test(msg)) return t("auth.err.invalid");
  if (/already registered/i.test(msg)) return t("auth.err.exists");
  if (/email not confirmed/i.test(msg)) return t("auth.err.unconfirmed");
  const m = msg.match(/password should be at least (\d+) characters/i);
  if (m) return t("auth.err.pwShort", { n: m[1] });
  return msg;
}

export default function Auth() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [legal, setLegal] = useState(null); // null | "privacy" | "terms"
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const { lang } = usePrefs();

  const canSubmit = email && pw && (mode === "signin" || agreed);

  const submit = async () => {
    if (!canSubmit) return;
    setMsg(null); setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
      } else {
        // remember the language/units chosen here on the new account
        const { error } = await supabase.auth.signUp({ email, password: pw, options: { data: currentPrefs() } });
        if (error) throw error;
        setMsg({ ok: true, text: t("auth.created") });
        setMode("signin");
      }
    } catch (e) {
      setMsg({ ok: false, text: authErrorText(e.message) });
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
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, marginBottom: 18 }}>
          {LANG_OPTIONS.map(([code, label]) => (
            <button key={code} onClick={() => choosePref("language", code)} aria-pressed={lang === code} lang={code === "zh" ? "zh-CN" : "en"}
              style={{ background: lang === code ? "rgba(61,214,196,0.14)" : "transparent", border: `1px solid ${lang === code ? C.teal : C.border}`,
                color: lang === code ? C.teal : C.muted, borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              {label}
            </button>
          ))}
        </div>
        <div style={{ marginBottom: 10 }}><BrandMark size={44} /></div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 30, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Fit<span className="fc-accent-text">Cut</span>
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginBottom: 22, lineHeight: 1.5 }}>
          {mode === "signin" ? t("auth.signinSub") : t("auth.signupSub")}
        </div>

        <input placeholder={t("auth.email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ ...input, marginBottom: 10 }} />
        <input placeholder={t("auth.password")} type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={pw} onChange={(e) => setPw(e.target.value)} style={{ ...input, marginBottom: 14 }} />

        {mode === "signup" && (
          <label style={{ display: "flex", gap: 9, alignItems: "flex-start", cursor: "pointer", marginBottom: 14, fontSize: 12, color: C.muted, lineHeight: 1.55 }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 2 }} />
            <span>
              {t("auth.agree.pre")}<LegalLink tab="terms">{t("legal.terms")}</LegalLink>{t("auth.agree.mid")}<LegalLink tab="privacy">{t("legal.privacy")}</LegalLink>{t("auth.agree.post")}
            </span>
          </label>
        )}

        <button onClick={submit} disabled={busy || !canSubmit} style={{ ...btnPrimary, opacity: busy || !canSubmit ? 0.5 : 1, marginBottom: 14 }}>
          {busy ? "…" : mode === "signin" ? t("auth.signin") : t("auth.create")}
        </button>

        {msg && <div style={{ fontSize: 12, color: msg.ok ? C.good : C.over, marginBottom: 14, lineHeight: 1.5 }}>{msg.text}</div>}

        <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(null); }}
          style={{ background: "transparent", border: "none", color: C.teal, fontSize: 13, cursor: "pointer", padding: 0 }}>
          {mode === "signin" ? t("auth.toSignup") : t("auth.toSignin")}
        </button>

        <div style={{ marginTop: 26, fontSize: 11, color: C.faint }}>
          <LegalLink tab="privacy">{t("auth.privacy")}</LegalLink>
          <span style={{ margin: "0 8px" }}>·</span>
          <LegalLink tab="terms">{t("auth.terms")}</LegalLink>
        </div>
      </div>
    </div>
  );
}
