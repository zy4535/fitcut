// Reminders.jsx — which reminders to get and when (Goal tab).
import React, { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { C, FONT_DISPLAY, Card, input, btnPrimary, btnGhost } from "./ui.jsx";
import { t } from "../lib/i18n.js";
import { usePrefs } from "../lib/prefs.js";
import { fetchReminders, saveReminders } from "../lib/db.js";
import { deviceTimezone } from "../lib/calc.js";
import { pushConfigured, pushSupport, deviceOn, turnOn, turnOff, sendTest } from "../lib/push.js";

const KINDS = [["weigh", "07:30"], ["food", "20:00"], ["workout", "16:00"]];

export default function RemindersCard({ uid, timezone }) {
  const { lang } = usePrefs();
  const [r, setR] = useState(null);                    // { available, weigh, food, workout } — "" = off
  const [on, setOn] = useState(false);                 // notifications are on for this device
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);                // { ok, text }
  const support = pushSupport();
  const tz = timezone || deviceTimezone() || "UTC";
  const saved = useRef("");

  useEffect(() => {
    if (!pushConfigured()) return;
    let live = true;
    fetchReminders(uid).then((x) => { if (live) { saved.current = tz + lang; setR(x); } }).catch(() => {});
    deviceOn().then((x) => { if (live) setOn(x); });
    return () => { live = false; };
  }, [uid]);
  // reminders follow the person's time zone and language
  useEffect(() => {
    if (r?.available && saved.current !== tz + lang && (r.weigh || r.food || r.workout)) { saved.current = tz + lang; saveReminders(uid, { ...r, tz, lang }).catch(() => {}); }
  }, [tz, lang, r]);

  if (!pushConfigured() || !r || !r.available) return null;       // not set up on the server: nothing to offer

  const save = async (next) => {
    const before = r;
    setR(next); setMsg(null);
    try { await saveReminders(uid, { ...next, tz, lang }); } catch { setR(before); setMsg({ ok: false, text: t("rem.saveErr") }); }
  };
  const act = async (fn, okText) => {
    setBusy(true); setMsg(null);
    try { await fn(); if (okText) setMsg({ ok: true, text: okText }); }
    catch (e) { setMsg({ ok: false, text: t(e.message === "blocked" ? "rem.blocked" : "rem.err") }); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 14, marginBottom: 6 }}><Bell size={15} color={C.teal} />{t("rem.title")}</div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.55, marginBottom: 12 }}>{t("rem.body")}</div>
      {!on ? (support === "ready"
        ? <button disabled={busy} onClick={() => act(async () => { await turnOn(uid); setOn(true); if (!r.weigh && !r.food && !r.workout) await save({ ...r, food: "20:00" }); })} style={{ ...btnPrimary, opacity: busy ? 0.6 : 1 }}>{t("rem.turnOn")}</button>
        : <div role="note" style={{ fontSize: 12.5, color: C.warn, lineHeight: 1.55 }}>{t("rem." + support)}</div>
      ) : (
        <>
          {KINDS.map(([k, def]) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${C.panel2}` }}>
              <label style={{ flex: 1, display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, cursor: "pointer" }}>
                <input type="checkbox" style={{ flexShrink: 0 }} checked={!!r[k]} onChange={(e) => save({ ...r, [k]: e.target.checked ? def : "" })} />
                <span>{t("rem." + k)}<span style={{ display: "block", fontSize: 11.5, color: C.faint, marginTop: 1 }}>{t("rem." + k + "Note")}</span></span>
              </label>
              {r[k] && <input type="time" value={r[k]} max="23:30" aria-label={t("rem.timeAria", { what: t("rem." + k) })} onChange={(e) => e.target.value && save({ ...r, [k]: e.target.value > "23:30" ? "23:30" : e.target.value })} style={{ ...input, flex: "0 0 134px", width: 134, padding: "8px 9px", fontSize: 16, colorScheme: "dark" }} />}
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button disabled={busy} onClick={() => act(sendTest, t("rem.testSent"))} style={{ ...btnGhost, flex: 1, fontSize: 13 }}>{t("rem.test")}</button>
            <button disabled={busy} onClick={() => act(async () => { await turnOff(uid); setOn(false); })} style={{ ...btnGhost, flex: 1, fontSize: 13, color: C.muted }}>{t("rem.turnOff")}</button>
          </div>
        </>
      )}
      {msg && <div role={msg.ok ? "status" : "alert"} style={{ fontSize: 12.5, color: msg.ok ? C.good : C.over, marginTop: 10, lineHeight: 1.5 }}>{msg.text}</div>}
    </Card>
  );
}
