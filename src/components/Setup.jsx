import React, { useState } from "react";
import { AlertTriangle, ExternalLink, Download, Trash2 } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { C, FONT_DISPLAY, Card, Stat, Field, Label, Toggle, input, btnPrimary, btnGhost } from "./ui.jsx";
import { ACTIVITY, deriveTargets, COMMON_TIMEZONES, deviceTimezone } from "../lib/calc.js";
import { fetchAllFood, fetchAllCardio, fetchWeighIns, fetchAllLiftSets } from "../lib/db.js";
import Legal from "./Legal.jsx";

export default function Setup({ profile, save, latestWeighIn, targets }) {
  const [f, setF] = useState(profile ?? {
    mode: "cut", sex: "male", age: "", heightIn: "", currentWeight: "", activity: "light",
    goalWeight: "", goalDate: "", startWeight: "", override: false, timezone: deviceTimezone(),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k, v) => setF({ ...f, [k]: v });
  const ready = f.age && f.heightIn && f.currentWeight && f.goalWeight && f.goalDate;
  const bulk = f.mode === "bulk";

  const commit = async () => {
    if (!ready) return;
    setBusy(true); setErr(null);
    try {
      await save({ mode: f.mode, sex: f.sex, age: +f.age, heightIn: +f.heightIn, currentWeight: +f.currentWeight,
        activity: f.activity, goalWeight: +f.goalWeight, goalDate: f.goalDate, override: !!f.override,
        timezone: f.timezone || null,
        startWeight: f.startWeight ? +f.startWeight : +f.currentWeight });
    } catch (e) {
      setErr(e?.message || "Couldn’t save — check your connection and try again.");
    } finally { setBusy(false); }
  };

  // Anchor the preview to the latest weigh-in (same numbers as the Today page).
  // Without this, the form's stale start weight + a shrinking day count made the
  // estimate drift upward every day as if no weight had been lost.
  const preview = ready ? deriveTargets({ mode: f.mode, sex: f.sex, age: +f.age, heightIn: +f.heightIn,
    currentWeight: +f.currentWeight, activity: f.activity, goalWeight: +f.goalWeight, goalDate: f.goalDate,
    override: f.override }, latestWeighIn ?? null) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {profile && <SavedGoalCard profile={profile} latestWeighIn={latestWeighIn} targets={targets} />}

      <Card>
        <Label>Goal type</Label>
        <Toggle value={f.mode} onChange={(v) => set("mode", v)} options={[["cut", "Cut (lose fat)"], ["bulk", "Bulk (gain)"]]} />
        <div style={{ fontSize: 11, color: C.faint, marginTop: 8, lineHeight: 1.5 }}>
          {bulk ? "Eats above maintenance for a lean gain — set a goal weight above your current."
                : "Eats below maintenance to lose fat — set a goal weight below your current."}
        </div>
      </Card>

      <Card>
        <Label>Biological sex</Label>
        <Toggle value={f.sex} onChange={(v) => set("sex", v)} options={[["male", "Male"], ["female", "Female"]]} />
        <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
          <Field label="Age" value={f.age} onChange={(v) => set("age", v)} />
          <Field label="Height (in)" value={f.heightIn} onChange={(v) => set("heightIn", v)} />
        </div>
        <Label>Activity (excluding logged cardio)</Label>
        <select value={f.activity} onChange={(e) => set("activity", e.target.value)} style={input}>
          {ACTIVITY.map((a) => <option key={a.k} value={a.k}>{a.label}</option>)}
        </select>
        <div style={{ marginTop: 12 }}>
          <Label>Time zone (when your day resets)</Label>
          <select value={f.timezone || ""} onChange={(e) => set("timezone", e.target.value)} style={input}>
            <option value="">Automatic (follow this device)</option>
            {(f.timezone && !COMMON_TIMEZONES.some((o) => o.tz === f.timezone)
              ? [{ label: f.timezone.replace(/_/g, " "), tz: f.timezone }, ...COMMON_TIMEZONES]
              : COMMON_TIMEZONES
            ).map((o) => <option key={o.tz} value={o.tz}>{o.label}</option>)}
          </select>
        </div>
      </Card>

      <Card>
        <div style={{ display: "flex", gap: 8 }}>
          <Field label="Current (lb)" value={f.currentWeight} onChange={(v) => set("currentWeight", v)} />
          <Field label="Goal (lb)" value={f.goalWeight} onChange={(v) => set("goalWeight", v)} />
        </div>
        <div style={{ marginTop: 12 }}>
          <Label>Target date</Label>
          <input type="date" value={f.goalDate} onChange={(e) => set("goalDate", e.target.value)} style={input} />
        </div>
      </Card>

      {preview && (
        <Card>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 10 }}>This gives you</div>
          <div style={{ display: "flex", gap: 10 }}>
            <Stat label={bulk ? "Daily target" : "Daily budget"} value={preview.budget} unit="kcal" accent={C.teal} />
            <Stat label="Protein" value={preview.proteinTarget} unit="g" accent={C.protein} />
            <Stat label="Pace" value={preview.paceLbWk} unit={bulk ? "lb/wk gain" : "lb/wk loss"} />
          </div>
          {preview.aggressive && !f.override && (
            <div style={{ marginTop: 10, fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
              Your date asks for <b style={{ color: C.text }}>{preview.requestedPaceLbWk} lb/wk</b>. Until you acknowledge the
              risks below, FitCut uses a more standard <b style={{ color: C.text }}>{preview.cappedPaceLbWk} lb/wk</b>.
            </div>
          )}
        </Card>
      )}

      {preview && preview.aggressive && (
        bulk ? <BulkWarning pace={preview.requestedPaceLbWk} checked={!!f.override} onToggle={(v) => set("override", v)} />
             : <CutWarning pace={preview.requestedPaceLbWk} checked={!!f.override} onToggle={(v) => set("override", v)} />
      )}

      {err && (
        <div style={{ fontSize: 12, color: C.over, lineHeight: 1.5, padding: "0 2px" }}>{err}</div>
      )}
      <button onClick={commit} style={{ ...btnPrimary, opacity: ready && !busy ? 1 : 0.5 }}>{busy ? "Saving…" : "Save goal"}</button>
      <button onClick={() => supabase.auth.signOut()} style={btnGhost}>Sign out</button>

      <AccountCard />

      <div style={{ fontSize: 10.5, color: C.faint, lineHeight: 1.6, padding: "0 2px 6px", textAlign: "center" }}>
        FitCut is a tracking tool, not medical advice. Targets are estimates — check with a doctor or dietitian before big changes.
      </div>
    </div>
  );
}

/* The saved plan, as it stands today. Start weight + saved date are frozen at
   save time; current weight, pounds to go, budget, and pace track the latest
   weigh-in — identical math to the Today page. */
function SavedGoalCard({ profile, latestWeighIn, targets }) {
  const bulk = (profile.mode || "cut") === "bulk";
  const current = latestWeighIn ?? profile.currentWeight;
  const start = profile.startWeight ?? profile.currentWeight;
  const toGo = Math.max(0, bulk ? profile.goalWeight - current : current - profile.goalWeight);
  const savedOn = profile.goalSavedAt
    ? new Date(profile.goalSavedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : null;
  const fmt = (n) => (Math.round(n * 10) / 10).toString();

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted }}>Your saved goal</div>
        {savedOn && <div style={{ fontSize: 11, color: C.faint }}>Saved {savedOn}</div>}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
        <Stat label="Start" value={fmt(start)} unit="lb" />
        <Stat label="Current" value={fmt(current)} unit="lb" accent={C.teal} />
        <Stat label="To go" value={fmt(toGo)} unit="lb" />
      </div>
      {targets && (
        <div style={{ display: "flex", gap: 10 }}>
          <Stat label={bulk ? "Daily target" : "Daily budget"} value={targets.budget} unit="kcal" accent={C.teal} />
          <Stat label="Pace" value={targets.paceLbWk} unit={bulk ? "lb/wk gain" : "lb/wk loss"} />
          <Stat label="Days left" value={targets.days} unit={`to ${new Date(profile.goalDate + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}`} />
        </div>
      )}
      <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>
        Budget and pace update from your latest weigh-in; the target date stays fixed.
      </div>
    </Card>
  );
}

function AccountCard() {
  const [legal, setLegal] = useState(null);          // null | "privacy" | "terms"
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busyMsg, setBusyMsg] = useState(null);      // { ok, text }
  const [working, setWorking] = useState(false);

  const exportData = async () => {
    setWorking(true); setBusyMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session.user.id;
      const [{ data: profile }, weighIns, food, cardio, liftSets] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", uid).maybeSingle(),
        fetchWeighIns(uid), fetchAllFood(uid), fetchAllCardio(uid),
        fetchAllLiftSets(uid).catch(() => []),   // table may not exist yet on older deployments
      ]);
      const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), email: session.user.email, profile, weighIns, food, cardio, liftSets }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `fitcut-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setBusyMsg({ ok: true, text: "Export downloaded." });
    } catch (e) {
      setBusyMsg({ ok: false, text: "Export failed — check your connection and try again." });
    } finally { setWorking(false); }
  };

  const deleteAccount = async () => {
    if (confirmText !== "DELETE") return;
    setWorking(true); setBusyMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch("/api/delete-account", { method: "POST", headers: { Authorization: `Bearer ${session.access_token}` } });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setBusyMsg({ ok: false, text: body.error === "not_configured"
          ? "Deletion isn't set up on this deployment yet (missing SUPABASE_SERVICE_ROLE_KEY on the server)."
          : "Couldn't delete your account. Try again, or contact support." });
        return;
      }
      await supabase.auth.signOut();   // back to the sign-in screen; the account is gone
    } catch (e) {
      setBusyMsg({ ok: false, text: "Couldn't delete your account. Try again, or contact support." });
    } finally { setWorking(false); }
  };

  return (
    <Card>
      <Legal open={!!legal} initialTab={legal || "privacy"} onClose={() => setLegal(null)} key={legal || "closed"} />
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted, marginBottom: 10 }}>Account & data</div>

      <button onClick={exportData} disabled={working} style={{ ...btnGhost, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginBottom: 8, opacity: working ? 0.6 : 1 }}>
        <Download size={14} /> Export my data
      </button>

      {!confirming ? (
        <button onClick={() => { setConfirming(true); setBusyMsg(null); }} style={{ ...btnGhost, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, color: C.over, borderColor: "rgba(229,96,77,0.4)" }}>
          <Trash2 size={14} /> Delete account & all data
        </button>
      ) : (
        <div style={{ background: "rgba(229,96,77,0.08)", border: "1px solid rgba(229,96,77,0.35)", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 12, color: C.text, lineHeight: 1.55, marginBottom: 10 }}>
            This permanently deletes your account and every weigh-in, food, and cardio entry. It cannot be undone. Export first if you want a copy. Type <b>DELETE</b> to confirm.
          </div>
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="Type DELETE" style={{ ...input, marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => { setConfirming(false); setConfirmText(""); }} style={{ ...btnGhost, flex: 1 }}>Cancel</button>
            <button onClick={deleteAccount} disabled={confirmText !== "DELETE" || working}
              style={{ ...btnPrimary, flex: 1, background: C.over, color: "#fff", opacity: confirmText !== "DELETE" || working ? 0.5 : 1 }}>
              {working ? "Deleting…" : "Delete forever"}
            </button>
          </div>
        </div>
      )}

      {busyMsg && <div style={{ fontSize: 12, color: busyMsg.ok ? C.good : C.over, lineHeight: 1.5, marginTop: 10 }}>{busyMsg.text}</div>}

      <div style={{ marginTop: 12, fontSize: 11, color: C.faint, textAlign: "center" }}>
        <button onClick={() => setLegal("privacy")} style={linkBtn}>Privacy Policy</button>
        <span style={{ margin: "0 8px" }}>·</span>
        <button onClick={() => setLegal("terms")} style={linkBtn}>Terms of Use</button>
      </div>
    </Card>
  );
}
const linkBtn = { background: "transparent", border: "none", padding: 0, color: C.teal, fontSize: 11, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 2 };

function WarnShell({ children }) {
  return (
    <div style={{ background: "rgba(229,96,77,0.08)", border: "1px solid rgba(229,96,77,0.35)", borderRadius: 14, padding: 14 }}>
      {children}
    </div>
  );
}
function Source({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer"
      style={{ display: "inline-flex", alignItems: "center", gap: 4, color: C.teal, fontSize: 12, textDecoration: "none" }}>
      {children} <ExternalLink size={11} />
    </a>
  );
}
function Ack({ checked, onToggle, text }) {
  return (
    <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer", marginTop: 14,
      fontSize: 12, color: C.text, lineHeight: 1.5 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onToggle(e.target.checked)} style={{ marginTop: 2 }} />
      <span>{text}</span>
    </label>
  );
}

function CutWarning({ pace, checked, onToggle }) {
  return (
    <WarnShell>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <AlertTriangle size={16} color={C.over} />
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: C.text }}>This is a fast pace — read this first</span>
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6 }}>
        Major health bodies like the CDC recommend losing about <b style={{ color: C.text }}>1–2 lb per week</b>. Losing
        faster than that tends to strip water and <b style={{ color: C.text }}>muscle</b> alongside fat — which works directly
        against your goal of holding onto muscle — and the body adapts by slowing your metabolism. Rapid loss and very-low-calorie
        intakes also raise the risk of <b style={{ color: C.text }}>gallstones, nutrient deficiencies, fatigue, and hormonal
        disruption</b>. None of this means you can't do it — it means you should do it with a professional in the loop.
        Please talk to a doctor or registered dietitian before pushing this hard.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 10 }}>
        <Source href="https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html">CDC: losing weight</Source>
        <Source href="https://www.niddk.nih.gov/health-information/digestive-diseases/gallstones/dieting">NIDDK: dieting &amp; gallstones</Source>
      </div>
      <Ack checked={checked} onToggle={onToggle}
        text={`I understand the risks above, have consulted a doctor or dietitian, and want to use my full requested pace (${pace} lb/wk).`} />
    </WarnShell>
  );
}

function BulkWarning({ pace, checked, onToggle }) {
  return (
    <WarnShell>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <AlertTriangle size={16} color={C.warn} />
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: C.text }}>This is a fast surplus</span>
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.6 }}>
        Gaining faster than roughly <b style={{ color: C.text }}>0.25–0.5 lb per week</b> generally adds more fat than muscle,
        since muscle can only be built so quickly. A leaner, slower bulk usually means less fat to cut later. Proceed if that
        tradeoff is what you want.
      </div>
      <Ack checked={checked} onToggle={onToggle}
        text={`I understand this will likely add more fat, and want to use my full requested pace (${pace} lb/wk).`} />
    </WarnShell>
  );
}
