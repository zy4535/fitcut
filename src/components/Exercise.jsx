// Exercise.jsx — FitCut "Exercise" tab (BETA)
// Hub: Cardio (existing logger) + Strength (live lift coaches).
// Coaches: Squat, Deadlift, Bench — one shared engine (camera, on-device
// MediaPipe pose, framing-armed start, voice cues, optional local video
// recording) with per-lift state machines, metrics, charts, and analysis.
// Everything runs on-device; no video or data ever leaves the phone.
//
// Requires:  npm install @mediapipe/tasks-vision   (dynamic import = own chunk)

import React, { useEffect, useRef, useState, useCallback } from "react";
import { HeartPulse, Dumbbell, ChevronLeft, Camera, Volume2, VolumeX, ZoomIn, Download, VideoOff, Trash2 } from "lucide-react";
import { C, FONT_DISPLAY, Card } from "./ui.jsx";
import Cardio from "./Cardio.jsx";

/* ================================================================== */
/*  Tab root                                                           */
/* ================================================================== */
export default function Exercise({ weightLb, todayCardio, addCardio, delCardio }) {
  const [mode, setMode] = useState(null);   // null | "cardio" | "strength"
  const [lift, setLift] = useState(null);   // null | "squat" | "deadlift" | "bench"

  if (mode === "cardio")
    return (
      <SubPage title="Cardio" onBack={() => setMode(null)}>
        <Cardio {...{ weightLb, todayCardio, addCardio, del: delCardio }} />
      </SubPage>
    );

  if (mode === "strength" && lift)
    return (
      <SubPage title={`Strength · ${LIFTS[lift].label}`} onBack={() => setLift(null)}>
        <LiftCoach key={lift} lift={lift} />
      </SubPage>
    );

  if (mode === "strength")
    return (
      <SubPage title="Strength" onBack={() => setMode(null)}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {Object.entries(LIFTS).map(([k, cfg]) => (
            <ChooserCard key={k}
              icon={<Dumbbell size={26} color={C.teal} />}
              title={<>{cfg.label} <Beta /></>}
              body={cfg.blurb}
              onClick={() => setLift(k)}
            />
          ))}
        </div>
      </SubPage>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <ChooserCard
        icon={<HeartPulse size={26} color={C.over} />}
        title="Cardio"
        body="Treadmill and other cardio — log minutes and calories burned."
        onClick={() => setMode("cardio")}
      />
      <ChooserCard
        icon={<Dumbbell size={26} color={C.teal} />}
        title={<>Strength <Beta /></>}
        body="Live lift coach for squat, deadlift, and bench — reps, range of motion, tempo, and voice cues from your camera."
        onClick={() => setMode("strength")}
      />
    </div>
  );
}

function ChooserCard({ icon, title, body, onClick }) {
  return (
    <button onClick={onClick} style={{
      textAlign: "left", background: C.panel, border: `1px solid ${C.border}`,
      borderRadius: 14, padding: 18, cursor: "pointer", display: "flex", gap: 14, alignItems: "center",
    }}>
      <span style={{ width: 48, height: 48, borderRadius: 12, background: C.panel2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</span>
      <span>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>{title}</span>
        <span style={{ display: "block", fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>{body}</span>
      </span>
    </button>
  );
}

function Beta() {
  return <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, background: C.warn, color: "#0b0e13", borderRadius: 5, padding: "1px 5px", marginLeft: 6, verticalAlign: "middle" }}>BETA</span>;
}

function SubPage({ title, onBack, children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button onClick={onBack} style={{ background: "transparent", border: "none", color: C.teal, cursor: "pointer", padding: 4, display: "flex" }}>
          <ChevronLeft size={22} />
        </button>
        <span style={{ fontSize: 15, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>{title}</span>
      </div>
      {children}
    </div>
  );
}

/* ================================================================== */
/*  Geometry + landmarks                                               */
/* ================================================================== */
const LM = { L_SH: 11, R_SH: 12, L_EL: 13, R_EL: 14, L_WR: 15, R_WR: 16, L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANK: 27, R_ANK: 28 };
const BONES = [[11,12],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[11,13],[13,15],[12,14],[14,16]];
const vis = (p) => (p && p.visibility != null ? p.visibility : 1);

function angleDeg(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const m = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (!m) return 180;
  return (Math.acos(Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / m))) * 180) / Math.PI;
}
function segFromVertical(hi, lo) {
  return Math.abs((Math.atan2(hi.x - lo.x, -(hi.y - lo.y)) * 180) / Math.PI);
}

function sideBody(lms) {
  const L = vis(lms[LM.L_HIP]) + vis(lms[LM.L_KNEE]) + vis(lms[LM.L_ANK]);
  const R = vis(lms[LM.R_HIP]) + vis(lms[LM.R_KNEE]) + vis(lms[LM.R_ANK]);
  const p = L >= R
    ? { sh: lms[LM.L_SH], hip: lms[LM.L_HIP], knee: lms[LM.L_KNEE], ankle: lms[LM.L_ANK] }
    : { sh: lms[LM.R_SH], hip: lms[LM.R_HIP], knee: lms[LM.R_KNEE], ankle: lms[LM.R_ANK] };
  // legs are non-negotiable — reps/depth come entirely from hip/knee/ankle
  if (vis(p.hip) < 0.5 || vis(p.knee) < 0.5 || vis(p.ankle) < 0.5) return null;
  // the shoulder is optional and must pass an anatomical sanity test before
  // it's trusted: a plate on the back makes the model hallucinate a shoulder
  // ON the plate, which is misplaced — above-the-hip + plausible torso
  // length (vs thigh length) filters those out
  const thigh = Math.hypot(p.hip.x - p.knee.x, p.hip.y - p.knee.y) || 0.001;
  const torso = Math.hypot(p.sh.x - p.hip.x, p.sh.y - p.hip.y);
  p.shOk = vis(p.sh) >= 0.6 && p.sh.y < p.hip.y && torso > 0.6 * thigh && torso < 3 * thigh;
  return p;
}
function sideArm(lms) {
  const L = vis(lms[LM.L_SH]) + vis(lms[LM.L_EL]) + vis(lms[LM.L_WR]);
  const R = vis(lms[LM.R_SH]) + vis(lms[LM.R_EL]) + vis(lms[LM.R_WR]);
  const p = L >= R
    ? { sh: lms[LM.L_SH], el: lms[LM.L_EL], wr: lms[LM.L_WR], hip: lms[LM.L_HIP] }
    : { sh: lms[LM.R_SH], el: lms[LM.R_EL], wr: lms[LM.R_WR], hip: lms[LM.R_HIP] };
  const ok = vis(p.sh) >= 0.5 && vis(p.el) >= 0.5 && vis(p.wr) >= 0.5;
  return ok ? p : null;
}
function sidePushup(lms) {
  const L = vis(lms[LM.L_SH]) + vis(lms[LM.L_EL]) + vis(lms[LM.L_WR]);
  const R = vis(lms[LM.R_SH]) + vis(lms[LM.R_EL]) + vis(lms[LM.R_WR]);
  const p = L >= R
    ? { sh: lms[LM.L_SH], el: lms[LM.L_EL], wr: lms[LM.L_WR], hip: lms[LM.L_HIP], knee: lms[LM.L_KNEE], ankle: lms[LM.L_ANK] }
    : { sh: lms[LM.R_SH], el: lms[LM.R_EL], wr: lms[LM.R_WR], hip: lms[LM.R_HIP], knee: lms[LM.R_KNEE], ankle: lms[LM.R_ANK] };
  const armOk = vis(p.sh) >= 0.5 && vis(p.el) >= 0.5 && vis(p.wr) >= 0.5;
  const bodyOk = vis(p.hip) >= 0.5 && (vis(p.ankle) >= 0.5 || vis(p.knee) >= 0.5);
  if (!armOk || !bodyOk) return null;
  p.foot = vis(p.ankle) >= 0.5 ? p.ankle : p.knee; // body-line endpoint
  return p;
}
function framingPushup(lms) {
  if (!sidePushup(lms)) return "Adjust the camera — I need your arm (shoulder to wrist), hip, and legs from the side.";
  const p = sidePushup(lms);
  if (Math.abs(p.sh.y - p.hip.y) > Math.abs(p.sh.x - p.hip.x))
    return "Get into a plank side-on to the camera — I should see you horizontally.";
  return "";
}

function sidePullup(lms) {
  const L = vis(lms[LM.L_SH]) + vis(lms[LM.L_EL]) + vis(lms[LM.L_WR]);
  const R = vis(lms[LM.R_SH]) + vis(lms[LM.R_EL]) + vis(lms[LM.R_WR]);
  const p = L >= R
    ? { sh: lms[LM.L_SH], el: lms[LM.L_EL], wr: lms[LM.L_WR], hip: lms[LM.L_HIP] }
    : { sh: lms[LM.R_SH], el: lms[LM.R_EL], wr: lms[LM.R_WR], hip: lms[LM.R_HIP] };
  p.nose = lms[0];
  const ok = vis(p.sh) >= 0.5 && vis(p.el) >= 0.5 && vis(p.wr) >= 0.5 && vis(p.nose) >= 0.5;
  return ok ? p : null;
}
function framingPullup(lms) {
  if (!sidePullup(lms))
    return "Frame your upper body — head, shoulders, arms, and hands on the bar.";
  return "";
}

function sideClean(lms) {
  const p = sideBody(lms);
  if (!p) return null;
  p.wrL = lms[LM.L_WR]; p.wrR = lms[LM.R_WR];
  return p;
}
function wristNearBar(pts, bar) {
  // Gripping = a wrist at BAR HEIGHT. The hands sit well inboard of the plate
  // hub, so horizontal distance to the hub is meaningless from an angled side
  // view — only the vertical level matters.
  if (!bar || bar.calStep !== 2) return false;
  const p = bar.smooth || bar.pos;
  const by = p.y / bar.H;
  const yTol = Math.max(0.05, (bar.radiusPx / bar.H) * 1.5);
  for (const w of [pts.wrL, pts.wrR]) {
    if (w && vis(w) >= 0.3 && Math.abs(w.y - by) < yTol && Math.abs(w.x - p.x / bar.W) < 0.45) return true;
  }
  return false;
}

function framingFullBody(lms) {
  // legs-anchored: with a plate on the back the model may fake the shoulders,
  // so framing is judged from hips/knees/ankles, which stay visible
  const legs = [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANK, LM.R_ANK];
  if (legs.filter((i) => vis(lms[i]) < 0.5).length > 1)
    return "Step back or zoom out — I need your hips, knees, and ankles in view.";
  const dxHips = Math.abs(lms[LM.L_HIP].x - lms[LM.R_HIP].x);
  const thigh = Math.hypot(lms[LM.L_HIP].x - lms[LM.L_KNEE].x, lms[LM.L_HIP].y - lms[LM.L_KNEE].y) || 0.2;
  if (dxHips > thigh * 0.45) return "Turn 90° — I track this lift from the side.";
  return "";
}

/* ================================================================== */
/*  Per-lift configuration                                             */
/* ================================================================== */
/* ---- local set history (on this device only; no Supabase) ---- */
const SETS_KEY = "fitcut_lift_sets_v1";
function loadSets() {
  try { return JSON.parse(localStorage.getItem(SETS_KEY)) || []; } catch { return []; }
}
function persistSets(all) {
  try { localStorage.setItem(SETS_KEY, JSON.stringify(all.slice(0, 100))); } catch {}
}

const SHIN_FLAG = 50, LEAN_FLAG = 55, GM_DELTA = 12;
// Depth passes when the hip landmark is within this % of thigh length above
// the knee. BlazePose's hip point sits at the joint center and drifts back/up
// in deep flexion, so 0 (= strictly below) was harsher than true parallel.
const SQUAT_DEPTH_MARGIN = -12;
const BENCH_ROM = 90, FOREARM_FLAG = 25;
const PUSHUP_ROM = 90, BODYLINE_FLAG = 160;
const PU_TOP = 140, PU_FULL_HANG = 160, SWING_FLAG = 0.5;
const DL_SETUP_HIP = 125, DL_LOCK_HIP = 165, DL_LOCK_LEAN = 20;
// power clean
const PLATE_DIAMETER_M = 0.45;      // competition bumpers are standardized
const CLEAN_HIP_HIGH = 0.45, CLEAN_HIP_LOW = 1.0;  // hip start ratio flags
const CLEAN_JUMP_M = 0.08, CLEAN_LOOP_M = 0.12;    // foot travel / bar loop flags

const LIFTS = {
  squat: {
    label: "Squat",
    usesArms: false,
    blurb: "Reps, depth to parallel, tempo, shin and torso angle checks.",
    setupCopy: <>Phone on the tripod 2–3 m to your <b style={{ color: C.text }}>side</b>, about hip height. Only shoulders-to-ankles need to be in frame — the head can be cut off. If the plates hide your hips, angle the camera ~15° toward your front. I'll confirm when you're in frame, count reps, and call <b style={{ color: C.text }}>"Up!"</b> when you break parallel.</>,
    pattern: "top",
    TOP: 158, START: 148, ASCEND_DELTA: 12,
    pick: sideBody,
    framing: framingFullBody,
    primary: (p) => angleDeg(p.hip, p.knee, p.ankle),
    targetCue: "Up!",
    hitTarget: (p) => {
      const thigh = Math.hypot(p.hip.x - p.knee.x, p.hip.y - p.knee.y) || 0.001;
      return (p.hip.y - p.knee.y) / thigh >= SQUAT_DEPTH_MARGIN / 100;
    },
    initRep: (t) => { t.depthMargin = -100; t.maxShin = 0; t.maxLean = 0; t.leanBottom = 0; t.ascLeanMax = 0; },
    onTick: (p, t, phase, atMin) => {
      const shin = segFromVertical(p.knee, p.ankle);
      const thigh = Math.hypot(p.hip.x - p.knee.x, p.hip.y - p.knee.y) || 0.001;
      t.depthMargin = Math.max(t.depthMargin, ((p.hip.y - p.knee.y) / thigh) * 100);
      t.maxShin = Math.max(t.maxShin, shin);
      if (p.shOk) {
        // torso metrics only when the shoulder passed the sanity test —
        // otherwise (plate occlusion) they're skipped rather than corrupted
        const lean = segFromVertical(p.sh, p.hip);
        t.maxLean = Math.max(t.maxLean, lean);
        if (atMin) t.leanBottom = lean;
        if (phase === "ASCENDING") t.ascLeanMax = Math.max(t.ascLeanMax, lean);
      }
    },
    buildRep: (t, now) => ({
      depth: t.targetHit, depthMargin: Math.round(t.depthMargin), minA: Math.round(t.minA),
      downMs: Math.round(t.tBottom - t.repStart), upMs: Math.round(now - t.tBottom), ms: Math.round(now - t.repStart),
      maxLean: Math.round(t.maxLean), maxShin: Math.round(t.maxShin),
      gm: t.ascLeanMax - t.leanBottom > GM_DELTA,
    }),
    repOk: (r) => r.depth,
    repVoice: (r, n) => (r.depth ? String(n) : `${n}. Deeper.`),
    chip: (r) => `${(r.downMs / 1000).toFixed(1)}↓ ${(r.upMs / 1000).toFixed(1)}↑`,
    chart: { kind: "tempo", title: "Per rep — ↓ down / ↑ up in seconds · ✓ = hit depth" },
    notes: (reps, avgSec) => {
      const out = [];
      const shallow = reps.map((r, i) => (!r.depth ? i + 1 : null)).filter(Boolean);
      if (!shallow.length) out.push({ tone: "good", text: `All ${reps.length} reps hit depth. Solid.` });
      else out.push({ tone: "warn", text: `Rep${shallow.length > 1 ? "s" : ""} ${shallow.join(", ")} stopped above parallel.` });
      fatigueNote(out, reps, "upMs", "Concentric");
      const margins = reps.filter((r) => r.depth).map((r) => r.depthMargin);
      if (margins.length >= 3 && Math.max(...margins) - Math.min(...margins) > 12)
        out.push({ tone: "warn", text: "Depth was inconsistent rep to rep — pick a depth cue and hit the same groove every time." });
      const slanted = reps.map((r, i) => (r.maxShin > SHIN_FLAG ? i + 1 : null)).filter(Boolean);
      if (slanted.length)
        out.push({ tone: "warn", text: `Very slanted shins (knees far forward) on rep${slanted.length > 1 ? "s" : ""} ${slanted.join(", ")} — weight may be on your toes; try "sit back" and keep the whole foot planted.` });
      const gm = reps.map((r, i) => (r.gm ? i + 1 : null)).filter(Boolean);
      if (gm.length)
        out.push({ tone: "warn", text: `Hips shot up first out of the hole on rep${gm.length > 1 ? "s" : ""} ${gm.join(", ")} — think "chest and hips rise together."` });
      else if (reps.some((r) => r.maxLean > LEAN_FLAG))
        out.push({ tone: "warn", text: "Heavy forward lean at the bottom — brace hard and keep your chest up." });
      goodNote(out, avgSec);
      return out;
    },
  },

  bench: {
    label: "Bench press",
    blurb: "Reps, range of motion at the elbow, press speed, forearm stacking.",
    setupCopy: <>Tripod 2–3 m away, <b style={{ color: C.text }}>level with the bench and side-on</b>, so your near arm — shoulder, elbow, wrist — stays visible. I track the elbow of the arm closest to the camera and call <b style={{ color: C.text }}>"Press!"</b> at full range. Honest beta note: bench is the hardest lift to track; expect rougher edges than squat.</>,
    pattern: "top",
    TOP: 160, START: 150, ASCEND_DELTA: 12,
    pick: sideArm,
    framing: (lms) => {
      if (!sideArm(lms)) return "Adjust the camera so your near arm — shoulder, elbow, wrist — is visible.";
      const p = sideArm(lms);
      if (p.hip && vis(p.hip) >= 0.5 && Math.abs(p.sh.y - p.hip.y) > Math.abs(p.sh.x - p.hip.x))
        return "Set up side-on to the bench — I should see you lying horizontally.";
      return "";
    },
    primary: (p) => angleDeg(p.sh, p.el, p.wr),
    targetCue: "Press!",
    hitTarget: (p, t) => t.aEMA <= BENCH_ROM,
    initRep: (t) => { t.forearmTilt = 0; },
    onTick: (p, t, phase, atMin) => {
      if (atMin) t.forearmTilt = segFromVertical(p.wr, p.el);
    },
    buildRep: (t, now) => ({
      depth: t.targetHit, minA: Math.round(t.minA),
      downMs: Math.round(t.tBottom - t.repStart), upMs: Math.round(now - t.tBottom), ms: Math.round(now - t.repStart),
      forearmTilt: Math.round(t.forearmTilt),
    }),
    repOk: (r) => r.depth,
    repVoice: (r, n) => (r.depth ? String(n) : `${n}. More range.`),
    chip: (r) => `${(r.downMs / 1000).toFixed(1)}↓ ${(r.upMs / 1000).toFixed(1)}↑`,
    chart: { kind: "tempo", title: "Per rep — ↓ down / ↑ up in seconds · ✓ = full range" },
    notes: (reps, avgSec) => {
      const out = [];
      const shallow = reps.map((r, i) => (!r.depth ? i + 1 : null)).filter(Boolean);
      if (!shallow.length) out.push({ tone: "good", text: `Full range on all ${reps.length} reps.` });
      else out.push({ tone: "warn", text: `Rep${shallow.length > 1 ? "s" : ""} ${shallow.join(", ")} cut the descent short (elbow stayed above ${BENCH_ROM}°) — control the bar all the way to the chest.` });
      fatigueNote(out, reps, "upMs", "Press speed");
      const tilt = reps.map((r, i) => (r.forearmTilt > FOREARM_FLAG ? i + 1 : null)).filter(Boolean);
      if (tilt.length)
        out.push({ tone: "warn", text: `Forearm wasn't vertical at the bottom on rep${tilt.length > 1 ? "s" : ""} ${tilt.join(", ")} — the bar may be drifting; aim to stack your wrist directly over your elbow at the touch.` });
      const mins = reps.map((r) => r.minA);
      if (mins.length >= 3 && Math.max(...mins) - Math.min(...mins) > 15)
        out.push({ tone: "warn", text: "Touch point / range varied a lot rep to rep — same groove every rep makes the weight feel lighter." });
      goodNote(out, avgSec);
      return out;
    },
  },

  pushup: {
    label: "Push-ups",
    blurb: "Reps, depth at the elbow, tempo, and hip sag / pike detection.",
    setupCopy: <>Prop the phone <b style={{ color: C.text }}>low — near floor level</b>, 2–3 m to your side, so your whole plank fits the frame. I call <b style={{ color: C.text }}>"Up!"</b> when your elbow passes {PUSHUP_ROM}° and watch your body line for sagging or piking hips.</>,
    pattern: "top",
    TOP: 160, START: 150, ASCEND_DELTA: 12,
    pick: sidePushup,
    framing: framingPushup,
    primary: (p) => angleDeg(p.sh, p.el, p.wr),
    targetCue: "Up!",
    hitTarget: (p, t) => t.aEMA <= PUSHUP_ROM,
    initRep: (t) => { t.bodyMin = 200; t.sag = false; },
    onTick: (p, t) => {
      const line = angleDeg(p.sh, p.hip, p.foot);
      if (line < t.bodyMin) {
        t.bodyMin = line;
        // which way is the hip off the shoulder→foot line? below = sag, above = pike
        const f = (p.hip.x - p.sh.x) / ((p.foot.x - p.sh.x) || 0.001);
        const yLine = p.sh.y + (p.foot.y - p.sh.y) * f;
        t.sag = p.hip.y > yLine;
      }
    },
    buildRep: (t, now) => ({
      depth: t.targetHit, minA: Math.round(t.minA),
      downMs: Math.round(t.tBottom - t.repStart), upMs: Math.round(now - t.tBottom), ms: Math.round(now - t.repStart),
      bodyMin: Math.round(t.bodyMin), sag: t.sag,
    }),
    repOk: (r) => r.depth,
    repVoice: (r, n) => (r.depth ? String(n) : `${n}. Lower.`),
    chip: (r) => `${(r.downMs / 1000).toFixed(1)}↓ ${(r.upMs / 1000).toFixed(1)}↑`,
    chart: { kind: "tempo", title: "Per rep — ↓ down / ↑ up in seconds · ✓ = hit depth" },
    notes: (reps, avgSec) => {
      const out = [];
      const shallow = reps.map((r, i) => (!r.depth ? i + 1 : null)).filter(Boolean);
      if (!shallow.length) out.push({ tone: "good", text: `Full depth on all ${reps.length} reps.` });
      else out.push({ tone: "warn", text: `Rep${shallow.length > 1 ? "s" : ""} ${shallow.join(", ")} stayed high — chest closer to the floor.` });
      const sag = reps.map((r, i) => (r.bodyMin < BODYLINE_FLAG && r.sag ? i + 1 : null)).filter(Boolean);
      const pike = reps.map((r, i) => (r.bodyMin < BODYLINE_FLAG && !r.sag ? i + 1 : null)).filter(Boolean);
      if (sag.length) out.push({ tone: "warn", text: `Hips sagged on rep${sag.length > 1 ? "s" : ""} ${sag.join(", ")} — squeeze your glutes and brace like a plank.` });
      if (pike.length) out.push({ tone: "warn", text: `Hips piked up on rep${pike.length > 1 ? "s" : ""} ${pike.join(", ")} — lower them into one straight line from shoulders to heels.` });
      fatigueNote(out, reps, "upMs", "Push speed");
      goodNote(out, avgSec);
      return out;
    },
  },

  pullup: {
    label: "Pull-ups",
    blurb: "Reps, chin over the bar, pull speed, dead-hang and kipping checks.",
    setupCopy: <>Prop the phone a few meters away — facing you or side-on both work — with your <b style={{ color: C.text }}>head, arms, and hips</b> in frame while hanging. A rep counts when your <b style={{ color: C.text }}>chin passes the bar</b> (nose above your hands) and you return to a hang.</>,
    pattern: "top",
    TOP: PU_TOP, START: 140, ASCEND_DELTA: 12,
    phaseLabels: { top: "hang", desc: "pull", asc: "lower" },
    okLabel: "Chin over",
    pick: sidePullup,
    framing: framingPullup,
    primary: (p) => angleDeg(p.sh, p.el, p.wr),
    targetCue: "Good!",
    hitTarget: (p) => p.nose.y <= p.wr.y,
    initRep: (t) => { t.hipMinX = 9; t.hipMaxX = -9; t.torso = 0.001; t.maxA = 0; },
    onTick: (p, t) => {
      if (p.hip && vis(p.hip) >= 0.5) {
        t.hipMinX = Math.min(t.hipMinX, p.hip.x);
        t.hipMaxX = Math.max(t.hipMaxX, p.hip.x);
        t.torso = Math.max(t.torso, Math.hypot(p.sh.x - p.hip.x, p.sh.y - p.hip.y));
      }
      t.maxA = Math.max(t.maxA, t.aEMA || 0);
    },
    buildRep: (t, now) => ({
      depth: t.targetHit, minA: Math.round(t.minA),
      downMs: Math.round(t.tBottom - t.repStart), upMs: Math.round(now - t.tBottom), ms: Math.round(now - t.repStart),
      swing: t.hipMaxX > t.hipMinX ? (t.hipMaxX - t.hipMinX) / t.torso : 0,
      fullHang: t.maxA >= PU_FULL_HANG,
    }),
    repOk: (r) => r.depth,
    repVoice: (r, n) => (r.depth ? String(n) : `${n}. Higher.`),
    chip: (r) => `${(r.downMs / 1000).toFixed(1)}↑ ${(r.upMs / 1000).toFixed(1)}↓`,
    chart: { kind: "tempo", title: "Per rep — pull / lower in seconds · ✓ = chin over the bar", legendA: "pull (s)", legendB: "lower (s)" },
    notes: (reps, avgSec) => {
      const out = [];
      const short = reps.map((r, i) => (!r.depth ? i + 1 : null)).filter(Boolean);
      if (!short.length) out.push({ tone: "good", text: `Chin over the bar on all ${reps.length} reps.` });
      else out.push({ tone: "warn", text: `Rep${short.length > 1 ? "s" : ""} ${short.join(", ")} didn't get the chin over — pull the elbows down to your ribs to finish.` });
      const hang = reps.map((r, i) => (!r.fullHang ? i + 1 : null)).filter(Boolean);
      if (hang.length)
        out.push({ tone: "warn", text: `No full dead hang before rep${hang.length > 1 ? "s" : ""} ${hang.join(", ")} — let the elbows straighten at the bottom for full range.` });
      const kip = reps.map((r, i) => (r.swing > SWING_FLAG ? i + 1 : null)).filter(Boolean);
      if (kip.length)
        out.push({ tone: "warn", text: `Noticeable swing on rep${kip.length > 1 ? "s" : ""} ${kip.join(", ")} — if you're going for strict reps, brace your core and squeeze your glutes to kill the kip.` });
      fatigueNote(out, reps, "downMs", "Pull speed");
      goodNote(out, avgSec);
      return out;
    },
  },

  clean: {
    label: "Power clean",
    usesArms: false,
    barTracked: true,
    blurb: "Bar path + velocity tracking, start position, foot travel, bar loop.",
    setupCopy: <>Side view, 2–3 m away, whole body in frame. After the camera opens, <b style={{ color: C.text }}>tap the center of a plate, then its edge</b> — that locks the bar tracker and calibrates real units (bumpers are 45 cm). Then start the set, walk in, and grip the bar; I'll tell you when to begin. Caught reps count; misses get "no catch."</>,
    pattern: "bar",
    okLabel: "Caught",
    pick: sideClean,
    framing: framingFullBody,
    repOk: (r) => r.caught,
    chip: (r) => `${r.peakV.toFixed(2)} m/s · ${(r.pullMs / 1000).toFixed(1)}s${r.caught ? "" : " · miss"}`,
    chart: { kind: "bars", title: "Peak bar velocity per rep (m/s)", value: (r) => r.peakV, unit: "", dec: 2 },
    notes: (reps) => {
      const out = [];
      const caught = reps.filter((r) => r.caught);
      const miss = reps.length - caught.length;
      if (miss) out.push({ tone: "warn", text: `${miss} attempt${miss > 1 ? "s" : ""} weren't caught — they're the ✕ bars.` });
      else if (caught.length) out.push({ tone: "good", text: `All ${caught.length} attempts caught.` });
      const hips = caught.filter((r) => r.hipRatio != null);
      if (hips.length) {
        const avg = hips.reduce((a, r) => a + r.hipRatio, 0) / hips.length;
        if (avg < CLEAN_HIP_HIGH) out.push({ tone: "warn", text: "Hips are starting high (back nearly horizontal) — set them lower with your chest up before you pull." });
        else if (avg > CLEAN_HIP_LOW) out.push({ tone: "warn", text: "Hips are starting very low (squatty setup) — raise them until your shoulders are over the bar." });
        else out.push({ tone: "good", text: "Start position looks solid — hips between knees and shoulders." });
      }
      const jump = caught.filter((r) => Math.abs(r.jumpM) > CLEAN_JUMP_M);
      if (jump.length) {
        const worst = jump.reduce((a, r) => (Math.abs(r.jumpM) > Math.abs(a.jumpM) ? r : a));
        out.push({ tone: "warn", text: `Your feet traveled ${worst.jumpM > 0 ? "forward" : "backward"} up to ${Math.round(Math.abs(worst.jumpM) * 100)} cm between setup and catch — aim to land where you started.` });
      }
      const loop = caught.filter((r) => r.loopM > CLEAN_LOOP_M);
      if (loop.length)
        out.push({ tone: "warn", text: `The bar looped up to ${Math.round(Math.max(...loop.map((r) => r.loopM)) * 100)} cm away from your hips on ${loop.length} rep${loop.length > 1 ? "s" : ""} — keep it brushing your thighs through the pull.` });
      if (caught.length >= 3 && caught[caught.length - 1].peakV < caught[0].peakV * 0.85)
        out.push({ tone: "warn", text: `Peak bar speed fell ~${Math.round((1 - caught[caught.length - 1].peakV / caught[0].peakV) * 100)}% across the set — fatigue is setting in.` });
      if (caught.length)
        out.push({ tone: "good", text: `Best bar speed: ${Math.max(...caught.map((r) => r.peakV)).toFixed(2)} m/s.` });
      return out;
    },
  },

  deadlift: {
    label: "Deadlift",
    usesArms: false,
    blurb: "Reps at lockout, pull speed, hips-shooting-up detection.",
    setupCopy: <>Phone on the tripod 2–3 m to your <b style={{ color: C.text }}>side</b>, about hip height, shoulders to ankles in frame. If the plates hide your hips, angle the camera ~15° toward your front. Reps count at <b style={{ color: C.text }}>lockout</b> — stand tall to finish each one. Walk to the bar after I confirm you're in frame.</>,
    pattern: "bottom",
    pick: (lms) => { const p = sideBody(lms); return p && p.shOk ? p : null; },
    framing: (lms) => {
      const f = framingFullBody(lms);
      if (f) return f;
      const p = sideBody(lms);
      if (p && !p.shOk) return "Your shoulders are hidden — angle the camera so I can see your upper body.";
      return "";
    },
    chip: (r) => `${(r.pullMs / 1000).toFixed(1)}s pull${r.locked ? "" : " · soft"}`,
    repOk: (r) => r.locked,
    chart: { kind: "bars", title: "Pull time per rep — rising bars = slowing down", value: (r) => r.pullMs / 1000, unit: "s" },
    notes: (reps) => {
      const out = [];
      const soft = reps.map((r, i) => (!r.locked ? i + 1 : null)).filter(Boolean);
      if (!soft.length) out.push({ tone: "good", text: `All ${reps.length} pulls finished at full lockout.` });
      else out.push({ tone: "warn", text: `Rep${soft.length > 1 ? "s" : ""} ${soft.join(", ")} didn't reach a full stand — finish tall with hips through and shoulders back.` });
      fatigueNote(out, reps, "pullMs", "Pull speed");
      const hips = reps.map((r, i) => (r.hipsEarly ? i + 1 : null)).filter(Boolean);
      if (hips.length)
        out.push({ tone: "warn", text: `Legs straightened before your hips came through on rep${hips.length > 1 ? "s" : ""} ${hips.join(", ")} (back finished the lift) — cue "push the floor away" and keep your chest up off the floor.` });
      if (out.length === 1 && out[0].tone === "good")
        out.push({ tone: "good", text: "Consistent pull pattern across the set. Keep the same setup." });
      return out;
    },
  },
};

function fatigueNote(out, reps, key, label) {
  if (reps.length < 3) return;
  const first = reps[0][key], last = reps[reps.length - 1][key];
  if (first > 0 && last > first * 1.5)
    out.push({ tone: "warn", text: `${label} slowed ~${Math.round((last / first - 1) * 100)}% by the last rep — real fatigue. Fine on a working set; on warm-ups it means the jump was big.` });
}
function goodNote(out, avgSec) {
  if (out.length === 1 && out[0].tone === "good" && avgSec)
    out.push({ tone: "good", text: `Average rep took ${avgSec}s with a consistent pattern. Keep the same setup next set.` });
}

/* ================================================================== */
/*  Shared coach engine                                                */
/* ================================================================== */
const ARM_FRAMES = 40;

function LiftCoach({ lift }) {
  const cfg = LIFTS[lift];

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const streamRef = useRef(null);
  const wakeLockRef = useRef(null);
  const recorderRef = useRef(null);
  const recChunksRef = useRef([]);
  const recMimeRef = useRef("");
  const recCanvasRef = useRef(null); // offscreen canvas: video + overlay burned in

  const trk = useRef(null);
  const lockRef = useRef({ pos: null, miss: 0 }); // sticks to the lifter once armed
  const barRef = useRef(null);        // plate tracker state (clean)
  const trackCanvasRef = useRef(null); // small canvas the tracker reads pixels from
  const [calStep, setCalStep] = useState(0); // 0 placing/adjusting dots · 2 locked
  const [calPts, setCalPts] = useState({ c: null, e: null }); // track-canvas px
  const calPtsRef = useRef({ c: null, e: null });
  const dragRef = useRef(null);
  function setCal(v) { calPtsRef.current = v; setCalPts(v); }
  const resetTracking = () => {
    trk.current = {
      phase: cfg.pattern === "bottom" ? "UP" : "STANDING",
      aEMA: null, kEMA: null,
      minA: 999, minHip: 999, tBottom: 0, repStart: 0,
      targetHit: false, targetAnnounced: false,
      leanAtKnees: null,
      lastSpoke: 0, lastHintSpoke: 0, goodStreak: 0,
    };
    cfg.initRep?.(trk.current);
  };

  const [stage, setStage] = useState("idle");
  const [err, setErr] = useState("");
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const [hint, setHint] = useState("");
  const [reps, setReps] = useState([]);
  const repsRef = useRef([]);
  const [phaseLabel, setPhaseLabel] = useState("—");
  const [flash, setFlash] = useState(false);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  const liveRef = useRef(false);

  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState("");
  const [mirror, setMirror] = useState(false);
  const [zoomCaps, setZoomCaps] = useState(null);
  const [zoom, setZoom] = useState(1);

  const [recOn, setRecOn] = useState(true);
  const [videoBlob, setVideoBlob] = useState(null);
  const [history, setHistory] = useState(() => loadSets());
  const myHistory = history.filter((h) => h.lift === lift);
  function deleteSet(id) {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    persistSets(next);
  }

  useEffect(() => { soundRef.current = sound; }, [sound]);

  const say = useCallback((text, { force = false } = {}) => {
    if (!soundRef.current || !("speechSynthesis" in window)) return;
    const now = performance.now();
    const t = trk.current;
    if (!force && t && now - t.lastSpoke < 1200) return;
    if (t) t.lastSpoke = now;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.12;
      window.speechSynthesis.speak(u);
    } catch {}
  }, []);

  /* ------------- camera + model ------------- */
  async function start(preferredId) {
    setErr(""); setStage("loading"); setVideoBlob(null);
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      // 4:3 uses the camera's full sensor (widest view); 9:16 crops it
      const vidOpts = { width: { ideal: 1280 }, height: { ideal: 960 }, aspectRatio: { ideal: 4 / 3 } };
      const constraints = preferredId
        ? { video: { deviceId: { exact: preferredId }, ...vidOpts }, audio: false }
        : { video: { facingMode: "environment", ...vidOpts }, audio: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings?.() || {};
      setMirror(settings.facingMode === "user" || /front/i.test(track.label));
      const caps = track.getCapabilities?.() || {};
      if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        setZoomCaps({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 });
        setZoom(settings.zoom ?? caps.zoom.min);
      } else setZoomCaps(null);
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter((d) => d.kind === "videoinput"));
        if (settings.deviceId) setDeviceId(settings.deviceId);
      } catch {}

      const v = videoRef.current;
      v.srcObject = stream;
      await new Promise((res) => { v.onloadedmetadata = res; });
      await v.play();

      if (!landmarkerRef.current) {
        const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
        const files = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );
        landmarkerRef.current = await PoseLandmarker.createFromOptions(files, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 3,   // see pickPerson: we lock onto the lifter and ignore passers-by
        });
      }

      try { wakeLockRef.current = await navigator.wakeLock?.request("screen"); } catch {}

      resetTracking();
      repsRef.current = []; setReps([]);
      liveRef.current = false; armedRef.current = false; setArmed(false);
      if (cfg.barTracked) {
        const TW = 320, TH = Math.round(320 * (v.videoHeight / v.videoWidth)) || 426;
        const tc = document.createElement("canvas");
        tc.width = TW; tc.height = TH;
        trackCanvasRef.current = tc;
        barRef.current = { calStep: 0, W: TW, H: TH, pos: null, smooth: null, center: null, radiusPx: 0, scale: 0, tpl: null, tplSize: 0, vy: 0, lastY: null, lastT: 0, lost: false, badFrames: 0, path: [] };
        setCalStep(0);
        setCal({ c: null, e: null });
      }
      setStage("setup");
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      stopCamera();
      setErr(e?.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access for this site and try again."
        : `Couldn't start: ${e?.message || e}`);
      setStage("idle");
    }
  }

  async function applyZoom(z) {
    setZoom(z);
    try { await streamRef.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ zoom: z }] }); } catch {}
  }
  function switchDevice(id) { setDeviceId(id); start(id); }

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    stopRecorder(false);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { wakeLockRef.current?.release(); } catch {}
    wakeLockRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  /* ------------- recording (on-device) ------------- */
  function startRecorder() {
    if (!recOn || !streamRef.current || !("MediaRecorder" in window)) return;
    const mime = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return;
    try {
      recChunksRef.current = []; recMimeRef.current = mime;
      // record a composite canvas so the skeleton + rep count are in the file;
      // fall back to the raw camera stream if canvas capture isn't supported
      let src = streamRef.current;
      const v = videoRef.current;
      try {
        if (v && v.videoWidth && typeof document.createElement("canvas").captureStream === "function") {
          const rc = document.createElement("canvas");
          rc.width = v.videoWidth; rc.height = v.videoHeight;
          recCanvasRef.current = rc;
          src = rc.captureStream(30);
        }
      } catch { recCanvasRef.current = null; }
      const rec = new MediaRecorder(src, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
      rec.ondataavailable = (e) => { if (e.data?.size) recChunksRef.current.push(e.data); };
      rec.start(1000);
      recorderRef.current = rec;
    } catch { recorderRef.current = null; recCanvasRef.current = null; }
  }
  function stopRecorder(keep) {
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (!rec || rec.state === "inactive") return;
    rec.onstop = () => {
      if (keep && recChunksRef.current.length)
        setVideoBlob(new Blob(recChunksRef.current, { type: recMimeRef.current }));
      recChunksRef.current = [];
    };
    try { rec.stop(); } catch {}
    recCanvasRef.current = null;
  }
  function saveVideo() {
    if (!videoBlob) return;
    const ext = recMimeRef.current.includes("mp4") ? "mp4" : "webm";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(videoBlob);
    a.download = `${lift}-set-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  /* ------------- set flow ------------- */
  function beginSet() {
    resetTracking();
    repsRef.current = []; setReps([]);
    armedRef.current = false; setArmed(false);
    lockRef.current = { pos: null, miss: 0 };
    liveRef.current = true;
    setStage("live");
    startRecorder();
    say(cfg.pattern === "bottom" ? "Get in frame near the bar." : "Get your whole body in frame.", { force: true });
  }
  function endSet() {
    liveRef.current = false; armedRef.current = false;
    stopRecorder(true);
    stopCamera();
    setStage("summary");
    const n = repsRef.current.length;
    if (n > 0) {
      const entry = {
        id: Date.now(), lift, ts: new Date().toISOString(),
        reps: repsRef.current,
        ok: repsRef.current.filter((r) => cfg.repOk(r)).length,
      };
      const next = [entry, ...loadSets()];
      setHistory(next);
      persistSets(next);
    }
    say(n ? `Set done. ${n} rep${n === 1 ? "" : "s"}.` : "Set done.", { force: true });
  }

  useEffect(() => () => stopCamera(), []);

  /* ------------- per-frame loop ------------- */
  function loop() {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c || !landmarkerRef.current || v.readyState < 2) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);

    let result;
    try { result = landmarkerRef.current.detectForVideo(v, performance.now()); }
    catch { rafRef.current = requestAnimationFrame(loop); return; }

    if (cfg.barTracked) updateBarTrack(v);

    const lms = pickPerson(result?.landmarks || []);
    if (lms) drawSkeleton(ctx, lms, c.width, c.height);
    if (cfg.barTracked) {
      barLoopTick(lms); // the bar is the source of truth; pose is optional garnish
    } else if (lms) {
      analyze(lms);
    } else {
      setHint("No one in frame — adjust the camera so I can see you.");
      if (trk.current) trk.current.goodStreak = 0;
    }

    if (cfg.barTracked) drawBarOverlay(ctx, c.width, c.height);

    // burn video + skeleton + bar trail + rep count into the recording
    const rc = recCanvasRef.current;
    if (rc && recorderRef.current) {
      const rctx = rc.getContext("2d");
      rctx.drawImage(v, 0, 0, rc.width, rc.height);
      if (lms) drawSkeleton(rctx, lms, rc.width, rc.height);
      if (cfg.barTracked) drawBarOverlay(rctx, rc.width, rc.height);
      const n = repsRef.current.length;
      rctx.font = `900 ${Math.round(rc.height * 0.07)}px system-ui, sans-serif`;
      rctx.fillStyle = "rgba(0,0,0,0.55)";
      rctx.fillRect(0, 0, Math.round(rc.height * 0.16), Math.round(rc.height * 0.11));
      rctx.fillStyle = "#fff";
      rctx.fillText(String(n), Math.round(rc.height * 0.035), Math.round(rc.height * 0.085));
    }
    rafRef.current = requestAnimationFrame(loop);
  }

  /* ---- plate tracker (clean): grayscale template matching, on-device ---- */
  function grabGray(ctx, cx, cy, size) {
    const half = size >> 1;
    const x = Math.max(0, Math.min(barRef.current.W - size, Math.round(cx - half)));
    const y = Math.max(0, Math.min(barRef.current.H - size, Math.round(cy - half)));
    const d = ctx.getImageData(x, y, size, size).data;
    const g = new Float32Array(size * size);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11;
    return g;
  }
  function ssdAt(frame, fw, tpl, size, x, y) {
    let sum = 0;
    for (let ty = 0; ty < size; ty += 2) {
      const rowF = (y + ty) * fw + x, rowT = ty * size;
      for (let tx = 0; tx < size; tx += 2) {
        const d = frame[rowF + tx] - tpl[rowT + tx];
        sum += d * d;
      }
    }
    return sum;
  }
  function grayFrame(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11;
    return g;
  }
  function searchPatch(frame, bar, tpl, cx, cy, R, coarse) {
    const size = bar.tplSize, half = size >> 1;
    let best = Infinity, bx = cx, by = cy;
    const x0 = Math.max(0, Math.round(cx - half - R)), x1 = Math.min(bar.W - size, Math.round(cx - half + R));
    const y0 = Math.max(0, Math.round(cy - half - R)), y1 = Math.min(bar.H - size, Math.round(cy - half + R));
    for (let y = y0; y <= y1; y += coarse) for (let x = x0; x <= x1; x += coarse) {
      const v2 = ssdAt(frame, bar.W, tpl, size, x, y);
      if (v2 < best) { best = v2; bx = x + half; by = y + half; }
    }
    for (let y = Math.max(y0, by - half - 3); y <= Math.min(y1, by - half + 3); y++)
      for (let x = Math.max(x0, bx - half - 3); x <= Math.min(x1, bx - half + 3); x++) {
        const v2 = ssdAt(frame, bar.W, tpl, size, x, y);
        if (v2 < best) { best = v2; bx = x + half; by = y + half; }
      }
    return { q: best / (size * size * 64), x: bx, y: by };
  }
  function updateBarTrack(video) {
    const bar = barRef.current, tc = trackCanvasRef.current;
    if (!bar || bar.calStep !== 2 || !tc) return;
    const tctx = tc.getContext("2d", { willReadFrequently: true });
    tctx.drawImage(video, 0, 0, bar.W, bar.H);
    const frame = grayFrame(tctx, bar.W, bar.H);
    const nowT = performance.now();
    // search where the plate is GOING, not where it was — key for the fast pull
    const dt = bar.lastT ? Math.min(0.06, (nowT - bar.lastT) / 1000) : 0;
    const cx = Math.max(0, Math.min(bar.W, bar.pos.x + (bar.vx || 0) * dt));
    const cy = Math.max(0, Math.min(bar.H, bar.pos.y - (bar.vy || 0) * dt));
    const R = bar.lost ? Math.round(bar.radiusPx * 3) : Math.max(20, Math.round(bar.radiusPx * 1.3));
    let m = searchPatch(frame, bar, bar.tpl, cx, cy, R, 3);
    if (m.q > 55 && bar.tpl0) {
      // adaptive template unsure — fall back to the pristine one, wider net
      const m0 = searchPatch(frame, bar, bar.tpl0, cx, cy, Math.round(R * 1.8), 4);
      if (m0.q < 70) { m = m0; bar.tpl.set(bar.tpl0); }
    }
    let bx = m.x, by = m.y;
    const quality = m.q;
    if (quality > 55) {
      // coast on predicted motion through a few blurry frames before giving up
      if (bar.coast < 6 && dt > 0) {
        bar.coast++;
        bx = cx; by = cy;
        bar.pos = { x: bx, y: by };
        if (bar.smooth) { bar.smooth.x = bar.smooth.x * 0.6 + bx * 0.4; bar.smooth.y = bar.smooth.y * 0.6 + by * 0.4; }
        if (liveRef.current && bar.smooth && bar.path.length < 6000)
          bar.path.push({ x: bar.smooth.x / bar.W, y: bar.smooth.y / bar.H, t: nowT });
        return;
      }
      if (++bar.badFrames > 20) bar.lost = true;
    }
    else {
      bar.badFrames = 0; bar.lost = false; bar.coast = 0;
      const now = nowT;
      bar.pos = { x: bx, y: by };                    // raw match: search + template anchor
      if (!bar.smooth) bar.smooth = { x: bx, y: by };
      bar.smooth.x = bar.smooth.x * 0.6 + bx * 0.4;  // smoothed: display, path, physics
      bar.smooth.y = bar.smooth.y * 0.6 + by * 0.4;
      if (bar.lastY != null && now > bar.lastT) {
        const d = (now - bar.lastT) / 1000;
        bar.vy = bar.vy * 0.6 + ((bar.lastY - bar.smooth.y) / d) * 0.4; // px/s upward
        bar.vx = (bar.vx || 0) * 0.6 + ((bar.smooth.x - (bar.lastX ?? bar.smooth.x)) / d) * 0.4;
      }
      bar.lastY = bar.smooth.y; bar.lastX = bar.smooth.x; bar.lastT = now;
      // slow template refresh handles lighting shifts without drifting
      const fresh = grabGray(tctx, bx, by, size);
      for (let i = 0; i < bar.tpl.length; i++) bar.tpl[i] = bar.tpl[i] * 0.97 + fresh[i] * 0.03;
      if (liveRef.current && bar.path.length < 6000)
        bar.path.push({ x: bar.smooth.x / bar.W, y: bar.smooth.y / bar.H, t: now });
    }
  }
  function clientToTrack(e) {
    const bar = barRef.current;
    const el = e.currentTarget.querySelector("video");
    if (!bar || !el) return null;
    const rect = el.getBoundingClientRect();
    let nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    if (mirror) nx = 1 - nx;
    return { x: nx * bar.W, y: ny * bar.H, hitR: (28 / rect.width) * bar.W };
  }
  function onCalDown(e) {
    const bar = barRef.current;
    if (!cfg.barTracked || !bar || stage !== "setup" || calStep === 2) return;
    const p = clientToTrack(e); if (!p) return;
    const cur = calPtsRef.current;
    if (cur.c && Math.hypot(p.x - cur.c.x, p.y - cur.c.y) < p.hitR) dragRef.current = "c";
    else if (cur.e && Math.hypot(p.x - cur.e.x, p.y - cur.e.y) < p.hitR) dragRef.current = "e";
    else if (!cur.c) { setCal({ ...cur, c: { x: p.x, y: p.y } }); dragRef.current = "c"; }
    else if (!cur.e) { setCal({ ...cur, e: { x: p.x, y: p.y } }); dragRef.current = "e"; }
    if (dragRef.current) e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onCalMove(e) {
    if (!dragRef.current) return;
    const p = clientToTrack(e); if (!p) return;
    setCal({ ...calPtsRef.current, [dragRef.current]: { x: p.x, y: p.y } });
  }
  function onCalUp() { dragRef.current = null; }
  function lockBar() {
    const bar = barRef.current;
    const { c, e } = calPtsRef.current;
    if (!bar || !c || !e) return;
    const r = Math.hypot(e.x - c.x, e.y - c.y);
    if (r < 6) return;
    bar.center = { ...c };
    bar.radiusPx = r;
    bar.scale = (PLATE_DIAMETER_M / 2) / r; // meters per track-canvas pixel
    bar.tplSize = Math.max(16, Math.min(44, Math.round(r * 1.1))) & ~1;
    const tc = trackCanvasRef.current;
    const tctx = tc.getContext("2d", { willReadFrequently: true });
    tctx.drawImage(videoRef.current, 0, 0, bar.W, bar.H);
    bar.tpl = grabGray(tctx, c.x, c.y, bar.tplSize);
    bar.tpl0 = new Float32Array(bar.tpl);           // pristine backup for recovery
    bar.pos = { ...c }; bar.smooth = { ...c };
    bar.lastY = null; bar.lastX = null; bar.vy = 0; bar.vx = 0; bar.coast = 0;
    bar.lost = false; bar.badFrames = 0; bar.path = [];
    bar.calStep = 2; setCalStep(2);
    say("Bar locked.", { force: true });
  }
  function drawBarOverlay(ctx, w, h) {
    const bar = barRef.current;
    if (!bar || bar.calStep !== 2 || !bar.pos) return;
    const bp = bar.smooth || bar.pos;
    const sx = w / bar.W, sy = h / bar.H;
    const trail = bar.path.slice(-140);
    if (trail.length > 2) {
      // quadratic curves through midpoints, drawn twice: soft glow + bright core
      const trace = () => {
        ctx.beginPath();
        ctx.moveTo(trail[0].x * w, trail[0].y * h);
        for (let i = 1; i < trail.length - 1; i++) {
          const mx = (trail[i].x + trail[i + 1].x) / 2 * w;
          const my = (trail[i].y + trail[i + 1].y) / 2 * h;
          ctx.quadraticCurveTo(trail[i].x * w, trail[i].y * h, mx, my);
        }
        ctx.stroke();
      };
      const lw = Math.max(10, w * 0.022);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.lineWidth = lw * 2.2; ctx.strokeStyle = "rgba(61,214,196,0.3)"; trace();
      ctx.lineWidth = lw; ctx.strokeStyle = "rgba(255,255,255,0.92)"; trace();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = bar.lost ? "rgba(229,96,77,0.95)" : "rgba(61,214,196,0.95)";
    ctx.beginPath();
    ctx.arc(bp.x * sx, bp.y * sy, Math.max(8, bar.radiusPx * sx * 0.35), 0, Math.PI * 2);
    ctx.stroke();
  }

  /* Choose which detected person to track. Before lock: the largest pose
     (the lifter fills the frame; passers-by are smaller). After the
     "please begin" confirmation we lock onto that person's position and,
     every frame, keep only the pose nearest the lock — anyone else in the
     background is ignored. Sudden teleports are rejected the same way. */
  function poseCenter(lms) {
    const pts = [23, 24, 25, 26].map((i) => lms[i]).filter((p) => vis(p) >= 0.4);
    if (pts.length < 2) return null;
    return {
      x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
      y: pts.reduce((a, p) => a + p.y, 0) / pts.length,
    };
  }
  function poseSize(lms) {
    const pts = [11, 12, 23, 24, 25, 26, 27, 28].map((i) => lms[i]).filter((p) => vis(p) >= 0.4);
    if (pts.length < 3) return 0;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return (Math.max(...xs) - Math.min(...xs)) + (Math.max(...ys) - Math.min(...ys));
  }
  function pickPerson(all) {
    const cands = all
      .map((lms) => ({ lms, c: poseCenter(lms), s: poseSize(lms) }))
      .filter((x) => x.c);
    if (!cands.length) { lockRef.current.miss++; return null; }
    const lock = lockRef.current;
    if (lock.pos) {
      let best = null, bestD = 1e9;
      for (const x of cands) {
        const d = Math.hypot(x.c.x - lock.pos.x, x.c.y - lock.pos.y);
        if (d < bestD) { bestD = d; best = x; }
      }
      if (bestD <= 0.25) {
        lock.pos = { x: lock.pos.x * 0.5 + best.c.x * 0.5, y: lock.pos.y * 0.5 + best.c.y * 0.5 };
        lock.miss = 0;
        return best.lms;
      }
      // nothing near the lifter this frame — hold the lock ~3s, then release
      if (++lock.miss > 90) lock.pos = null;
      return null;
    }
    // no lock yet: take the biggest person in frame
    cands.sort((a, b) => b.s - a.s);
    return cands[0].lms;
  }

  const ARM_IDX = new Set([13, 14, 15, 16]);
  function drawSkeleton(ctx, lms, w, h) {
    // only draw what this lift actually uses — hallucinated arms on a plate
    // shouldn't be shown for leg-driven lifts
    const useArms = cfg.usesArms !== false;
    ctx.lineWidth = 4;
    ctx.strokeStyle = armedRef.current || !liveRef.current ? "rgba(61,214,196,0.9)" : "rgba(232,179,57,0.9)";
    for (const [a, b] of BONES) {
      if (!useArms && (ARM_IDX.has(a) || ARM_IDX.has(b))) continue;
      const p = lms[a], q = lms[b];
      if (vis(p) < 0.4 || vis(q) < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (const i of [11,12,13,14,15,16,23,24,25,26,27,28]) {
      if (!useArms && ARM_IDX.has(i)) continue;
      const p = lms[i];
      if (vis(p) < 0.4) continue;
      ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function analyze(lms) {
    const t = trk.current;
    const issue = cfg.framing(lms);
    setHint(issue);
    const pts = cfg.pick(lms);

    /* arming */
    if (liveRef.current && !armedRef.current) {
      setPhaseLabel("framing…");
      const waitMsg = issue;
      const ready = !issue && !!pts;
      if (waitMsg) setHint(waitMsg);
      if (ready) {
        t.goodStreak++;
        if (t.goodStreak >= ARM_FRAMES) {
          armedRef.current = true; setArmed(true);
          resetTracking();
          lockRef.current = { pos: poseCenter(lms), miss: 0 };
          say("Body in frame. Please begin.", { force: true });
        }
      } else {
        t.goodStreak = 0;
        if (waitMsg && performance.now() - t.lastHintSpoke > 5000) {
          t.lastHintSpoke = performance.now();
          say(waitMsg, { force: true });
        }
      }
      return;
    }
    if (!pts) return;
    if (!liveRef.current) { setPhaseLabel("ready"); return; }

    if (cfg.pattern === "top") analyzeTop(pts, t);
    else if (cfg.pattern === "bar") analyzeClean(pts, t);
    else analyzeDeadlift(pts, t);
  }

  /* squat + bench: start at the top, target at the bottom */
  function analyzeTop(pts, t) {
    const raw = cfg.primary(pts);
    t.aEMA = t.aEMA == null ? raw : t.aEMA * 0.7 + raw * 0.3;
    const A = t.aEMA;

    const PL = cfg.phaseLabels || { top: lift === "bench" ? "lockout" : "standing", desc: "down", asc: "up" };
    switch (t.phase) {
      case "STANDING":
        setPhaseLabel(PL.top);
        if (A < cfg.START) {
          t.phase = "DESCENDING";
          t.minA = A; t.tBottom = performance.now();
          t.targetHit = false; t.targetAnnounced = false;
          t.repStart = performance.now();
          cfg.initRep?.(t);
          cfg.onTick?.(pts, t, t.phase, true);
        }
        break;
      case "DESCENDING": {
        setPhaseLabel(PL.desc);
        const atMin = A < t.minA;
        if (atMin) { t.minA = A; t.tBottom = performance.now(); }
        cfg.onTick?.(pts, t, t.phase, atMin);
        if (cfg.hitTarget(pts, t)) {
          if (!t.targetHit) { t.targetHit = true; setFlash(true); setTimeout(() => setFlash(false), 600); }
          if (!t.targetAnnounced) { t.targetAnnounced = true; say(cfg.targetCue, { force: true }); }
        }
        if (A > t.minA + cfg.ASCEND_DELTA) t.phase = "ASCENDING";
        break;
      }
      case "ASCENDING":
        setPhaseLabel(PL.asc);
        cfg.onTick?.(pts, t, t.phase, false);
        if (A < t.minA) { t.minA = A; t.tBottom = performance.now(); t.phase = "DESCENDING"; break; }
        if (A >= cfg.TOP) {
          const rep = cfg.buildRep(t, performance.now());
          repsRef.current = [...repsRef.current, rep];
          setReps(repsRef.current);
          say(cfg.repVoice(rep, repsRef.current.length), { force: true });
          t.phase = "STANDING";
        }
        break;
    }
  }

  /* Bar-tracked lifts: arming and rep detection come from the BAR ALONE.
     After Start set, the loaded bar sitting still for ~1.3s arms the set.
     Pose enriches metrics when trustworthy and is ignored when not. */
  function barLoopTick(lms) {
    const t = trk.current, bar = barRef.current;
    if (!bar || bar.calStep !== 2) return;
    const pts = lms ? cfg.pick(lms) : null;
    if (bar.lost) {
      setHint("Lost the plate — it re-locks when it's back in view, or tap Adjust bar.");
      if (liveRef.current && !armedRef.current) t.goodStreak = 0;
      return;
    }
    if (liveRef.current && !armedRef.current) {
      setPhaseLabel("locking…");
      // Stillness = position range over ~1.2s, relative to plate size.
      // Scale-invariant and immune to per-pixel tracker jitter (which read
      // as huge phantom m/s when the plate was small in frame).
      const bp = bar.smooth || bar.pos;
      const now = performance.now();
      bar.stillBuf = bar.stillBuf || [];
      bar.stillBuf.push({ y: bp.y, t: now });
      while (bar.stillBuf.length && now - bar.stillBuf[0].t > 1300) bar.stillBuf.shift();
      const ys = bar.stillBuf.map((p) => p.y);
      const yMax = Math.max(...ys);
      const still = now - bar.stillBuf[0].t >= 1050 && (yMax - Math.min(...ys)) < Math.max(4, bar.radiusPx * 0.35);
      const risenM = (yMax - bp.y) * bar.scale; // upward travel within the window
      if (still || risenM > 0.3) {
        // still bar = normal arm; clear upward travel = the set already
        // started, arm immediately — bar motion can never be gated out
        armedRef.current = true; setArmed(true);
        resetTracking();
        trk.current.floorY = (still ? bp.y : yMax) / bar.H;
        if (lms) lockRef.current = { pos: poseCenter(lms), miss: 0 };
        bar.stillBuf = [];
        setHint("");
        say("Tracking the bar. Begin when ready.", { force: true });
      } else setHint("Hold the bar still for a second to lock on…");
      return;
    }
    if (!liveRef.current) { setPhaseLabel("ready"); setHint(""); return; }
    setHint("");
    analyzeClean(pts, t);
  }

  /* power clean: bar height/velocity segments the lift; pose is sampled at
     checkpoints (start position at liftoff, knee angle for the recovery) */
  function analyzeClean(pts, t) {
    const bar = barRef.current;
    if (!bar || bar.calStep !== 2 || bar.lost) return;
    const bp = bar.smooth || bar.pos;
    const bn = { x: bp.x / bar.W, y: bp.y / bar.H };
    const vUp = bar.vy * bar.scale;                 // m/s, + = up
    const mPerNX = bar.W * bar.scale;               // meters per normalized x-unit
    if (pts) {
      const rawKnee = angleDeg(pts.hip, pts.knee, pts.ankle);
      t.kEMA = t.kEMA == null ? rawKnee : t.kEMA * 0.7 + rawKnee * 0.3;
      t.lastPoseT = performance.now();
    }
    const poseFresh = pts && performance.now() - (t.lastPoseT || 0) < 400;
    if (t.floorY == null) t.floorY = bn.y;
    const hM = (t.floorY - bn.y) * bar.H * bar.scale; // bar height above floor, meters
    const vNoise = bar.scale * 12;                     // ~12 px/s tracker noise, in m/s

    switch (t.phase) {
      case "STANDING": // reused as FLOOR/ready
        setPhaseLabel("set");
        if (hM > 0.09 && vUp > Math.max(0.15, vNoise)) {
          t.phase = "PULLING";
          t.repStart = performance.now();
          t.peakV = vUp; t.minBarY = bn.y; t.stillFrames = 0;
          t.pathStart = Math.max(0, bar.path.length - 3);
          t.startAnkleX = pts ? pts.ankle.x : null; t.startBarX = bn.x;
          t.hipRatio = pts && pts.shOk ? (pts.hip.y - pts.sh.y) / Math.max(0.001, pts.knee.y - pts.sh.y) : null;
          t.maxLoop = 0;
        }
        break;
      case "PULLING":
        setPhaseLabel("pull");
        t.peakV = Math.max(t.peakV, vUp);
        t.minBarY = Math.min(t.minBarY, bn.y);
        if (pts) t.maxLoop = Math.max(t.maxLoop, Math.abs(bn.x - pts.hip.x));
        if (hM > 0.45 && Math.abs(vUp) < Math.max(0.25, vNoise)) {
          if (++t.stillFrames >= 7) { t.phase = "CAUGHT"; t.caughtAt = performance.now(); t.catchAnkleX = pts ? pts.ankle.x : null; }
        } else t.stillFrames = 0;
        if (hM < 0.12 && performance.now() - t.repStart > 500) {
          countClean(t, bar, mPerNX, false);        // came back down — no catch
          t.phase = "STANDING";
        }
        break;
      case "CAUGHT":
        setPhaseLabel("catch");
        // stood up (pose) — or, with no usable pose, held the rack ~1s
        if ((poseFresh && t.kEMA >= 150) || performance.now() - t.caughtAt > 1000) {
          countClean(t, bar, mPerNX, true);
          t.phase = "RACKED";
        } else if (hM < 0.12) {                     // dropped it from the catch
          countClean(t, bar, mPerNX, false);
          t.phase = "STANDING";
        }
        break;
      case "RACKED":
        setPhaseLabel("racked");
        if (hM < 0.12) t.phase = "STANDING"; // bar back on the floor
        break;
    }
  }
  function countClean(t, bar, mPerNX, caught) {
    const raw = bar.path.slice(t.pathStart);
    const step = Math.max(1, Math.ceil(raw.length / 60));
    const path = raw.filter((_, i) => i % step === 0).map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) }));
    const rep = {
      caught,
      peakV: +t.peakV.toFixed(2),
      pullMs: Math.round(performance.now() - t.repStart),
      hipRatio: t.hipRatio == null ? null : +t.hipRatio.toFixed(2),
      jumpM: t.catchAnkleX != null && t.startAnkleX != null ? +((t.catchAnkleX - t.startAnkleX) * mPerNX).toFixed(3) : 0,
      loopM: +(t.maxLoop * mPerNX).toFixed(3),
      path,
    };
    repsRef.current = [...repsRef.current, rep];
    setReps(repsRef.current);
    if (caught) {
      const n = repsRef.current.filter((r) => r.caught).length;
      say(String(n), { force: true });
      setFlash(true); setTimeout(() => setFlash(false), 600);
    } else say("No catch.", { force: true });
  }

  /* deadlift: start standing, rep = pull from the floor to lockout */
  function analyzeDeadlift(pts, t) {
    const rawHip = angleDeg(pts.sh, pts.hip, pts.knee);
    const rawKnee = angleDeg(pts.hip, pts.knee, pts.ankle);
    t.aEMA = t.aEMA == null ? rawHip : t.aEMA * 0.7 + rawHip * 0.3;
    t.kEMA = t.kEMA == null ? rawKnee : t.kEMA * 0.7 + rawKnee * 0.3;
    const hipA = t.aEMA, kneeA = t.kEMA;
    const lean = segFromVertical(pts.sh, pts.hip);

    switch (t.phase) {
      case "UP":
        setPhaseLabel("standing");
        if (hipA < DL_SETUP_HIP && lean > 35) { t.phase = "DOWN"; t.minHip = hipA; }
        break;
      case "DOWN":
        setPhaseLabel("setup");
        t.minHip = Math.min(t.minHip, hipA);
        if (hipA > t.minHip + 12) {
          t.phase = "PULLING";
          t.repStart = performance.now();
          t.leanAtKnees = null;
        }
        break;
      case "PULLING":
        setPhaseLabel("pull");
        if (t.leanAtKnees == null && kneeA >= 150) t.leanAtKnees = lean;
        if (hipA >= DL_LOCK_HIP && lean <= DL_LOCK_LEAN) {
          countPull(t, true);
          t.phase = "UP";
        } else if (hipA < t.minHip + 8) {
          // sank back to the floor without finishing — soft rep
          countPull(t, false);
          t.phase = "DOWN";
          t.minHip = hipA;
        }
        break;
    }
  }
  function countPull(t, locked) {
    const rep = {
      locked,
      pullMs: Math.round(performance.now() - t.repStart),
      hipsEarly: t.leanAtKnees != null && t.leanAtKnees > 45,
    };
    repsRef.current = [...repsRef.current, rep];
    setReps(repsRef.current);
    const n = repsRef.current.length;
    say(locked ? String(n) : `${n}. Lock it out.`, { force: true });
    if (locked) { setFlash(true); setTimeout(() => setFlash(false), 600); }
  }

  /* ------------- summary ------------- */
  const okReps = reps.filter((r) => cfg.repOk(r)).length;
  const msKey = cfg.pattern === "top" ? "ms" : "pullMs";
  const avgSec = reps.length ? (reps.reduce((a, r) => a + r[msKey], 0) / reps.length / 1000).toFixed(1) : null;

  /* ================================ render ================================ */
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>{cfg.label} coach</div>
            <div style={{ fontSize: 11.5, color: C.faint, marginTop: 3 }}>On-device tracking · video never leaves your phone</div>
          </div>
          {(stage === "setup" || stage === "live") && (
            <button onClick={() => setSound((x) => !x)} style={{ background: "transparent", border: `1px solid ${C.border}`, borderRadius: 10, color: sound ? C.teal : C.faint, padding: 8, cursor: "pointer", display: "flex" }}>
              {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          )}
        </div>
      </Card>

      {stage === "idle" && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{cfg.setupCopy}</div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.text, cursor: "pointer" }}>
              <input type="checkbox" checked={recOn} onChange={(e) => setRecOn(e.target.checked)} style={{ accentColor: C.teal }} />
              Record the set so I can save the video to my phone
            </label>
            <button onClick={() => start()} style={{ background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
              Open camera
            </button>
            {err && <div style={{ fontSize: 12, color: C.over }}>{err}</div>}
          </div>
        </Card>
      )}

      {stage === "idle" && myHistory.length > 0 && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>Recent sets</div>
            {myHistory.slice(0, 8).map((h) => {
              const d = new Date(h.ts);
              const when = d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
                " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
              return (
                <div key={h.id} style={{ display: "flex", alignItems: "center", gap: 10, background: C.panel2, borderRadius: 10, padding: "8px 12px" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, color: C.text, fontWeight: 600 }}>
                      {h.reps.length} rep{h.reps.length === 1 ? "" : "s"}
                      <span style={{ color: h.ok === h.reps.length ? C.good : C.warn, marginLeft: 8, fontSize: 12 }}>{h.ok}/{h.reps.length} ✓</span>
                    </div>
                    <div style={{ fontSize: 11, color: C.faint, marginTop: 2 }}>{when}</div>
                  </div>
                  <button onClick={() => deleteSet(h.id)} aria-label="Delete set"
                    style={{ background: "transparent", border: "none", color: C.faint, cursor: "pointer", padding: 6, display: "flex" }}>
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
            <div style={{ fontSize: 10.5, color: C.faint }}>Saved on this device only.</div>
          </div>
        </Card>
      )}

      {stage === "loading" && (
        <Card><div style={{ textAlign: "center", color: C.faint, fontSize: 13 }}>Loading camera and pose model… first time takes a few seconds.</div></Card>
      )}

      {(stage === "loading" || stage === "setup" || stage === "live") && (
        <>
          <div onPointerDown={onCalDown} onPointerMove={onCalMove} onPointerUp={onCalUp} onPointerCancel={onCalUp}
            style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: `1px solid ${C.border}`, background: "#000", display: stage === "loading" ? "none" : "block", cursor: cfg.barTracked && stage === "setup" && calStep !== 2 ? "crosshair" : "default", touchAction: cfg.barTracked && stage === "setup" && calStep !== 2 ? "none" : "auto" }}>
            <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block", transform: mirror ? "scaleX(-1)" : "none" }} />
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: mirror ? "scaleX(-1)" : "none" }} />
            {stage === "live" && (
              <div style={{ position: "absolute", top: 10, left: 12 }}>
                <div style={{ fontSize: 56, fontWeight: 900, color: "#fff", textShadow: "0 2px 10px rgba(0,0,0,0.8)", lineHeight: 1, fontFamily: FONT_DISPLAY }}>{reps.length}</div>
                <div style={{ fontSize: 12, color: "#cfd6e4", textShadow: "0 1px 6px rgba(0,0,0,0.8)" }}>{armed ? phaseLabel : "waiting for framing"}</div>
              </div>
            )}
            {stage === "live" && recorderRef.current && (
              <div style={{ position: "absolute", top: 12, right: 12, display: "flex", alignItems: "center", gap: 5, background: "rgba(15,17,21,0.7)", borderRadius: 999, padding: "4px 9px" }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: C.over }} />
                <span style={{ fontSize: 10, color: "#fff", fontWeight: 700 }}>REC</span>
              </div>
            )}
            {flash && <div style={{ position: "absolute", inset: 0, border: `6px solid ${C.good}`, borderRadius: 14, pointerEvents: "none" }} />}
            {cfg.barTracked && stage === "setup" && calStep !== 2 && barRef.current && (
              <svg viewBox={`0 0 ${barRef.current.W} ${barRef.current.H}`}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", transform: mirror ? "scaleX(-1)" : "none" }}>
                {calPts.c && calPts.e && (
                  <circle cx={calPts.c.x} cy={calPts.c.y} r={Math.hypot(calPts.e.x - calPts.c.x, calPts.e.y - calPts.c.y)}
                    fill="none" stroke="rgba(229,96,77,0.85)" strokeWidth="2" strokeDasharray="6 4" />
                )}
                {calPts.c && <circle cx={calPts.c.x} cy={calPts.c.y} r="7" fill="#E5604D" stroke="#fff" strokeWidth="2.5" />}
                {calPts.e && <circle cx={calPts.e.x} cy={calPts.e.y} r="7" fill="#fff" stroke="#E5604D" strokeWidth="3" />}
              </svg>
            )}
            {hint && (
              <div style={{ position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", background: "rgba(15,17,21,0.85)", color: C.warn, fontSize: 12, padding: "6px 12px", borderRadius: 999, whiteSpace: "nowrap", maxWidth: "92%", overflow: "hidden", textOverflow: "ellipsis" }}>{hint}</div>
            )}
          </div>

          {stage !== "loading" && (
          <Card pad={10}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {devices.length > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Camera size={15} color={C.faint} />
                  <select value={deviceId} onChange={(e) => switchDevice(e.target.value)}
                    style={{ flex: 1, background: C.panel2, color: C.text, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5 }}>
                    {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
                  </select>
                </div>
              )}
              {zoomCaps && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <ZoomIn size={15} color={C.faint} />
                  <input type="range" min={zoomCaps.min} max={zoomCaps.max} step={zoomCaps.step} value={zoom}
                    onChange={(e) => applyZoom(+e.target.value)} style={{ flex: 1, accentColor: C.teal }} />
                  <span style={{ fontSize: 12, color: C.muted, width: 36, textAlign: "right" }}>{(+zoom).toFixed(1)}×</span>
                </div>
              )}
              {devices.length <= 1 && !zoomCaps && (
                <div style={{ fontSize: 11.5, color: C.faint }}>This browser doesn't expose zoom or extra lenses — physically moving the tripod is the fallback.</div>
              )}
              {cfg.barTracked && stage === "setup" && calStep !== 2 && (
                <div style={{ fontSize: 11.5, color: C.muted, lineHeight: 1.5 }}>
                  <span style={{ color: "#E5604D", fontWeight: 700 }}>Red dot</span> = plate center · <span style={{ color: C.text, fontWeight: 700 }}>white dot</span> = plate edge.
                  Tap to place, drag to fine-tune until the circle hugs the plate, then Lock bar.
                </div>
              )}
            </div>
          </Card>
          )}

          {stage === "setup" && (
            <div style={{ display: "flex", gap: 8 }}>
              {cfg.barTracked && calStep !== 2 ? (
                <button onClick={lockBar} disabled={!calPts.c || !calPts.e}
                  style={{ flex: 1, background: calPts.c && calPts.e ? C.teal : C.panel2, color: calPts.c && calPts.e ? "#06231F" : C.faint, border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: calPts.c && calPts.e ? "pointer" : "default" }}>
                  {!calPts.c ? "Tap the plate center" : !calPts.e ? "Tap the plate edge" : "Lock bar"}
                </button>
              ) : (
                <button onClick={beginSet} style={{ flex: 1, background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                  Start set {recOn ? "· rec" : ""}
                </button>
              )}
              {cfg.barTracked && calStep === 2 && (
                <button onClick={() => { const b = barRef.current; if (b) { b.calStep = 0; b.tpl = null; b.path = []; } setCalStep(0); }}
                  style={{ background: "transparent", color: C.faint, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", fontSize: 12, cursor: "pointer" }}>
                  Adjust bar
                </button>
              )}
              <button onClick={() => { stopCamera(); setStage("idle"); }} style={{ background: "transparent", color: C.faint, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, cursor: "pointer" }}>Cancel</button>
            </div>
          )}
          {stage === "live" && (
            <button onClick={endSet} style={{ background: C.over, color: "#1a0505", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>End set</button>
          )}
        </>
      )}

      {stage === "summary" && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>Set summary</div>
            {reps.length === 0 ? (
              <div style={{ fontSize: 13, color: C.muted }}>No reps detected. Check the framing and run another set.</div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 22 }}>
                  <SumStat label="Reps" value={reps.length} />
                  <SumStat label={cfg.okLabel || (cfg.pattern === "bottom" ? "Locked out" : "Full range")} value={`${okReps}/${reps.length}`} color={okReps === reps.length ? C.good : C.warn} />
                  <SumStat label={cfg.pattern === "top" ? "Avg tempo" : "Avg pull"} value={`${avgSec}s`} />
                </div>
                {cfg.barTracked && <BarPathCard reps={reps} />}
                <RepChart reps={reps} cfg={cfg} />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {reps.map((r, i) => (
                    <span key={i} style={{ fontSize: 11, padding: "4px 8px", borderRadius: 8, border: `1px solid ${cfg.repOk(r) ? C.good : C.warn}`, color: cfg.repOk(r) ? C.good : C.warn, fontFamily: FONT_DISPLAY }}>
                      #{i + 1} · {cfg.chip(r)}
                    </span>
                  ))}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {cfg.notes(reps, avgSec).map((n, i) => (
                    <div key={i} style={{ fontSize: 12.5, lineHeight: 1.55, color: n.tone === "good" ? C.good : C.warn, background: C.panel2, borderRadius: 10, padding: "9px 12px" }}>{n.text}</div>
                  ))}
                </div>
              </>
            )}
            {videoBlob && (
              <button onClick={saveVideo} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: C.panel2, color: C.text, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 16px", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
                <Download size={16} /> Save set video to this device ({(videoBlob.size / 1048576).toFixed(1)} MB)
              </button>
            )}
            {!videoBlob && recOn && reps.length > 0 && (
              <div style={{ fontSize: 11.5, color: C.faint, display: "flex", alignItems: "center", gap: 6 }}>
                <VideoOff size={13} /> Recording wasn't available in this browser.
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => start(deviceId || undefined)} style={{ flex: 1, background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>New set</button>
              <button onClick={() => setStage("idle")} style={{ background: "transparent", color: C.faint, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, cursor: "pointer" }}>Done</button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function SumStat({ label, value, color }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || C.text, fontFamily: FONT_DISPLAY }}>{value}</div>
      <div style={{ fontSize: 11, color: C.faint }}>{label}</div>
    </div>
  );
}

/* Two chart kinds:
   "margin" — bars around a dashed baseline (squat depth, bench range)
   "bars"   — plain bars from zero (deadlift pull time)               */
function RepChart({ reps, cfg }) {
  const { kind, title, value, unit, dec = 1, legendA = "down (s)", legendB = "up (s)" } = cfg.chart;
  const W = 320, H = 132, padL = 6, padB = 18;

  return (
    <div>
      <div style={{ fontSize: 11.5, color: C.faint, marginBottom: 6 }}>{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {kind === "tempo" ? (() => {
          /* grouped bars per rep: descent time + ascent time, ✓/✕ target under each */
          const downs = reps.map((r) => r.downMs / 1000);
          const ups = reps.map((r) => r.upMs / 1000);
          const maxV = Math.max(...downs, ...ups, 0.1);
          const y0 = H - padB;
          const yTop = 24; // room for the legend
          const groupW = (W - padL * 2) / reps.length;
          const bw = Math.max(5, Math.min(16, groupW / 2 - 3));
          const showNums = reps.length <= 10;
          return (
            <>
              <rect x={padL} y={4} width={8} height={8} rx="2" fill={C.protein} />
              <text x={padL + 12} y={11.5} fontSize="9" fill={C.muted}>{legendA}</text>
              <rect x={padL + 60} y={4} width={8} height={8} rx="2" fill={C.teal} />
              <text x={padL + 72} y={11.5} fontSize="9" fill={C.muted}>{legendB}</text>
              {reps.map((r, i) => {
                const x0 = padL + i * groupW + (groupW - bw * 2 - 3) / 2;
                const hd = Math.max(3, (downs[i] / maxV) * (y0 - yTop));
                const hu = Math.max(3, (ups[i] / maxV) * (y0 - yTop));
                const ok = cfg.repOk(r);
                return (
                  <g key={i}>
                    <rect x={x0} y={y0 - hd} width={bw} height={hd} rx="2" fill={C.protein} opacity="0.9" />
                    <rect x={x0 + bw + 3} y={y0 - hu} width={bw} height={hu} rx="2" fill={C.teal} opacity="0.9" />
                    {showNums && (
                      <>
                        <text x={x0 + bw / 2} y={y0 - hd - 3} fontSize="7.5" fill={C.muted} textAnchor="middle">{downs[i].toFixed(1)}</text>
                        <text x={x0 + bw + 3 + bw / 2} y={y0 - hu - 3} fontSize="7.5" fill={C.muted} textAnchor="middle">{ups[i].toFixed(1)}</text>
                      </>
                    )}
                    <text x={x0 + bw + 1.5} y={H - 4} fontSize="9" fontWeight="700" fill={ok ? C.good : C.warn} textAnchor="middle">
                      {i + 1}{ok ? "✓" : "✕"}
                    </text>
                  </g>
                );
              })}
            </>
          );
        })() : (() => {
          const vals = reps.map(value);
          const maxV = Math.max(...vals, 0.1);
          const y0 = H - padB;
          const bw = Math.min(30, (W - padL * 2) / reps.length - 6);
          return (
            <>
              {vals.map((v, i) => {
                const h = Math.max(3, (v / maxV) * (y0 - 18));
                const x = padL + i * ((W - padL * 2) / reps.length) + 4;
                const ok = cfg.repOk(reps[i]);
                return (
                  <g key={i}>
                    <rect x={x} y={y0 - h} width={bw} height={h} rx="3" fill={ok ? C.good : C.warn} opacity="0.85" />
                    <text x={x + bw / 2} y={y0 - h - 4} fontSize="8.5" fill={C.muted} textAnchor="middle">{v.toFixed(dec)}{unit}</text>
                    <text x={x + bw / 2} y={H - 4} fontSize="9" fontWeight="700" fill={ok ? C.good : C.warn} textAnchor="middle">{i + 1}{ok ? "✓" : "✕"}</text>
                  </g>
                );
              })}
            </>
          );
        })()}
      </svg>
    </div>
  );
}


/* Overlaid bar paths for the set, camera view. Green = caught, amber = miss. */
function BarPathCard({ reps }) {
  const withPath = reps.filter((r) => r.path && r.path.length > 2);
  if (!withPath.length) return null;
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const r of withPath) for (const p of r.path) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const padN = 0.03;
  minX -= padN; maxX += padN; minY -= padN; maxY += padN;
  const W = 300, H = 240;
  const s = Math.min(W / (maxX - minX), H / (maxY - minY));
  const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
  const px = (p) => `${((p.x - minX) * s + ox).toFixed(1)},${((p.y - minY) * s + oy).toFixed(1)}`;
  return (
    <div>
      <div style={{ fontSize: 11.5, color: C.faint, marginBottom: 6 }}>
        Bar path per rep (camera view) — dot marks liftoff
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block", background: C.panel2, borderRadius: 10 }}>
        {withPath.map((r, i) => {
          const col = r.caught ? C.good : C.warn;
          const op = 0.35 + 0.65 * ((i + 1) / withPath.length); // later reps brighter
          const P = r.path.map((p) => [(p.x - minX) * s + ox, (p.y - minY) * s + oy]);
          let d = `M ${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
          for (let j = 1; j < P.length - 1; j++) {
            const mx = (P[j][0] + P[j + 1][0]) / 2, my = (P[j][1] + P[j + 1][1]) / 2;
            d += ` Q ${P[j][0].toFixed(1)} ${P[j][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
          }
          return (
            <g key={i}>
              <path d={d} fill="none" stroke={col} strokeWidth="3" opacity={op} strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={P[0][0]} cy={P[0][1]} r="3" fill={col} opacity={op} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
