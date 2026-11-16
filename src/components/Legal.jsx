import React, { useState } from "react";
import { X } from "lucide-react";
import { C, FONT_DISPLAY, Card, Toggle } from "./ui.jsx";

// ─── Edit these before going public ─────────────────────────────────────────
// NOTE: these documents are a solid plain-language starting point written to
// match how FitCut actually works, but they are NOT legal advice. If you take
// this app truly public (especially outside the US), have a professional
// review them.
export const CONTACT_EMAIL = "jeffzongxiyang@gmail.com";   // ← change to a real address you check
const LAST_UPDATED = "2026-11-12";   // YYYY-MM-DD — shown in each language's own date format
// ────────────────────────────────────────────────────────────────────────────

// The policy text itself lives in src/locales/legal.js (English + Chinese).
import { LEGAL } from "../locales/legal.js";
import { t } from "../lib/i18n.js";
import { usePrefs } from "../lib/prefs.js";

export default function Legal({ open, initialTab = "privacy", onClose }) {
  const [tab, setTab] = useState(initialTab);
  const { lang } = usePrefs();
  if (!open) return null;
  const text = LEGAL[lang] || LEGAL.en;
  const [y, m, d] = LAST_UPDATED.split("-").map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", { year: "numeric", month: "long", day: "numeric" });
  const doc = tab === "privacy" ? text.privacy : text.terms;
  return (
    <div style={overlay}>
      <div style={{ width: "100%", maxWidth: 480, maxHeight: "100%", display: "flex", flexDirection: "column", padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ color: C.text, fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16 }}>{t("legal.header")}</span>
          <button onClick={onClose} aria-label={t("common.close")} style={{ background: "transparent", border: "none", color: C.text, cursor: "pointer", display: "flex" }}><X size={22} /></button>
        </div>
        <div style={{ marginBottom: 12 }}>
          <Toggle value={tab} onChange={setTab} options={[["privacy", t("legal.privacy")], ["terms", t("legal.terms")]]} />
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          <Card pad={18}>
            <div>
              <H>{doc.title}</H>
              <Meta>{text.updated.replace("{date}", date)}{text.note ? <><br />{text.note}</> : null}</Meta>
              {doc.sections.map(([heading, para]) => (
                <React.Fragment key={heading}>
                  <H2>{heading}</H2>
                  <P>{para.replace("{email}", CONTACT_EMAIL)}</P>
                </React.Fragment>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

const H = ({ children }) => <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: C.text, marginBottom: 2 }}>{children}</div>;
const Meta = ({ children }) => <div style={{ fontSize: 11, color: C.faint, marginBottom: 14, lineHeight: 1.5 }}>{children}</div>;
const H2 = ({ children }) => <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13.5, color: C.teal, margin: "14px 0 4px" }}>{children}</div>;
const P = ({ children }) => <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.65 }}>{children}</div>;

const overlay = { position: "fixed", inset: 0, zIndex: 60, background: "rgba(8,11,15,0.96)", display: "flex", alignItems: "center", justifyContent: "center" };
