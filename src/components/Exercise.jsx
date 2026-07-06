// Exercise.jsx — FitCut "Exercise" tab (BETA)
// Hub: Cardio (existing logger) + Strength (live lift coaches).
// Coaches: Squat, Deadlift, Bench — one shared engine (camera, on-device
// MediaPipe pose, framing-armed start, voice cues, optional local video
// recording) with per-lift state machines, metrics, charts, and analysis.
// Everything runs on-device; no video or data ever leaves the phone.
//
// Requires:  npm install @mediapipe/tasks-vision   (dynamic import = own chunk)

import React, { useEffect, useRef, useState, useCallback } from "react";
import { HeartPulse, Dumbbell, ChevronLeft, Camera, Volume2, VolumeX, ZoomIn, Download, VideoOff, Minus, Plus, History } from "lucide-react";
import { C, FONT_DISPLAY, Card } from "./ui.jsx";
import Cardio from "./Cardio.jsx";
import { fetchLiftSets, addLiftSet } from "../lib/db.js";

/* ================================================================== */
/*  Tab root                                                           */
/* ================================================================== */
export default function Exercise({ uid, weightLb, todayCardio, addCardio, delCardio }) {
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
        <LiftCoach key={lift} lift={lift} uid={uid} />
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
  const ok = vis(p.hip) >= 0.5 && vis(p.knee) >= 0.5 && vis(p.ankle) >= 0.5 && vis(p.sh) >= 0.5;
  return ok ? p : null;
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

function framingFullBody(lms) {
  const needed = [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANK, LM.R_ANK];
  if (needed.filter((i) => vis(lms[i]) < 0.5).length > 2)
    return "Step back or zoom out — I need to see you head to ankles.";
  const dx = Math.abs(lms[LM.L_SH].x - lms[LM.R_SH].x);
  const torso = Math.abs(lms[LM.L_SH].y - lms[LM.L_HIP].y) || 0.25;
  if (dx > torso * 0.55) return "Turn 90° — I track this lift from the side.";
  return "";
}

/* ================================================================== */
/*  Per-lift configuration                                             */
/* ================================================================== */
const SHIN_FLAG = 50, LEAN_FLAG = 55, GM_DELTA = 12;
const BENCH_ROM = 90, FOREARM_FLAG = 25;
const PUSHUP_ROM = 90, BODYLINE_FLAG = 160;
const PU_TOP = 150, PU_FULL_HANG = 165, SWING_FLAG = 0.5;
const DL_SETUP_HIP = 125, DL_LOCK_HIP = 165, DL_LOCK_LEAN = 20;

const LIFTS = {
  squat: {
    label: "Squat",
    blurb: "Reps, depth to parallel, tempo, shin and torso angle checks.",
    progress: { weighted: true, inc: 20, top: 8, min: 5 },
    setupCopy: <>Phone on the tripod 2–3 m to your <b style={{ color: C.text }}>side</b>, about hip height. Only shoulders-to-ankles need to be in frame — the head can be cut off. If the plates hide your hips, angle the camera ~15° toward your front. I'll confirm when you're in frame, count reps, and call <b style={{ color: C.text }}>"Up!"</b> when you break parallel.</>,
    pattern: "top",
    TOP: 158, START: 148, ASCEND_DELTA: 12,
    pick: sideBody,
    framing: framingFullBody,
    primary: (p) => angleDeg(p.hip, p.knee, p.ankle),
    targetCue: "Up!",
    hitTarget: (p) => p.hip.y >= p.knee.y - 0.01,
    initRep: (t) => { t.depthMargin = -100; t.maxShin = 0; t.maxLean = 0; t.leanBottom = 0; t.ascLeanMax = 0; },
    onTick: (p, t, phase, atMin) => {
      const lean = segFromVertical(p.sh, p.hip);
      const shin = segFromVertical(p.knee, p.ankle);
      const thigh = Math.hypot(p.hip.x - p.knee.x, p.hip.y - p.knee.y) || 0.001;
      t.depthMargin = Math.max(t.depthMargin, ((p.hip.y - p.knee.y) / thigh) * 100);
      t.maxShin = Math.max(t.maxShin, shin);
      t.maxLean = Math.max(t.maxLean, lean);
      if (atMin) t.leanBottom = lean;
      if (phase === "ASCENDING") t.ascLeanMax = Math.max(t.ascLeanMax, lean);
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
    progress: { weighted: true, inc: 10, top: 10, min: 5 },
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
    progress: { weighted: false, top: 15, min: 5 },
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
    progress: { weighted: false, top: 10, min: 3 },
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

  deadlift: {
    label: "Deadlift",
    blurb: "Reps at lockout, pull speed, hips-shooting-up detection.",
    progress: { weighted: true, inc: 20, top: 6, min: 3 },
    setupCopy: <>Phone on the tripod 2–3 m to your <b style={{ color: C.text }}>side</b>, about hip height, shoulders to ankles in frame. If the plates hide your hips, angle the camera ~15° toward your front. Reps count at <b style={{ color: C.text }}>lockout</b> — stand tall to finish each one. Walk to the bar after I confirm you're in frame.</>,
    pattern: "bottom",
    pick: sideBody,
    framing: framingFullBody,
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
/*  Progression: weight suggestions from reps + form quality           */
/* ================================================================== */
// Barbell totals load as 45 lb bar + pairs of 5/10/25/45 plates -> every
// reachable weight is 45 + a multiple of 10. Snap suggestions to that grid
// (gyms rarely have enough 2.5s to trust finer steps).
const snapBar = (w) => Math.max(45, 45 + Math.round((w - 45) / 10) * 10);

function progression(cfg, weight, reps, okReps) {
  const pr = cfg.progress;
  if (!pr || reps === 0) return null;
  const clean = okReps / reps;

  if (!pr.weighted) {
    if (reps >= pr.top && clean >= 0.9)
      return { tone: "good", nextWeight: null,
        text: `${reps} clean reps — you've outgrown the basic version. Next session make it harder: slow 3s descents, a pause at the bottom, or added weight (vest, belt, or a plate).` };
    if (reps <= pr.min || clean < 0.6)
      return { tone: "warn", nextWeight: null,
        text: `That was a grinder (${okReps}/${reps} clean). Next session use an easier variation — band assistance or negatives — and build back to ${pr.top} clean reps.` };
    return { tone: "good", nextWeight: null,
      text: `Solid work. Stay with this variation and build toward ${pr.top} clean reps before making it harder.` };
  }

  if (weight == null) return null;
  if (reps >= pr.top && clean >= 0.9) {
    const next = snapBar(weight + pr.inc);
    return { tone: "good", nextWeight: next,
      text: `${reps} solid reps at ${weight} lb — you've earned a jump. Load ${next} lb next time and aim for ${pr.min}–${pr.top} reps.` };
  }
  if (reps <= pr.min - 1) {
    const next = snapBar(weight * 0.925);
    return { tone: "warn", nextWeight: next,
      text: `Only ${reps} rep${reps === 1 ? "" : "s"} at ${weight} lb — that's above your working range. Drop to ~${next} lb so you can get quality sets of ${pr.min}–${pr.top}.` };
  }
  if (clean < 0.6) {
    const next = snapBar(weight * 0.925);
    return { tone: "warn", nextWeight: next,
      text: `Form broke down on ${reps - okReps} of ${reps} reps at ${weight} lb. Pull back to ~${next} lb, groove clean reps, then climb again.` };
  }
  if (clean < 0.9)
    return { tone: "warn", nextWeight: weight,
      text: `Good set at ${weight} lb, but ${reps - okReps} rep${reps - okReps === 1 ? "" : "s"} missed the standard. Stay at this weight and make every rep count before adding load.` };
  return { tone: "good", nextWeight: weight,
    text: `Clean ${reps} at ${weight} lb. Stay here and push toward ${pr.top} reps — once you hit that, add ${pr.inc} lb.` };
}

const lwKey = (lift) => `fitcut-liftweight-${lift}`;
const loadLastWeight = (lift) => { try { const v = +localStorage.getItem(lwKey(lift)); return v > 0 ? v : null; } catch { return null; } };
const storeLastWeight = (lift, w) => { try { if (w > 0) localStorage.setItem(lwKey(lift), String(w)); } catch {} };

/* ================================================================== */
/*  Shared coach engine                                                */
/* ================================================================== */
const ARM_FRAMES = 40;

function LiftCoach({ lift, uid }) {
  const cfg = LIFTS[lift];
  const weighted = !!cfg.progress?.weighted;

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

  // set weight + progression + history
  const [setWeight, setSetWeight] = useState(() => loadLastWeight(lift));
  const setWeightRef = useRef(null);
  useEffect(() => { setWeightRef.current = setWeight; }, [setWeight]);
  const [suggestion, setSuggestion] = useState(null);   // { tone, text, nextWeight }
  const [history, setHistory] = useState(null);         // null = loading, [] = none
  const [saveState, setSaveState] = useState(null);     // null | "saved" | "failed"

  const refreshHistory = useCallback(() => {
    if (!uid) { setHistory([]); return; }
    fetchLiftSets(uid, lift).then(setHistory).catch(() => setHistory([]));
  }, [uid, lift]);
  useEffect(() => { refreshHistory(); }, [refreshHistory]);

  // Prefill from history: last suggested weight wins, else last weight lifted.
  useEffect(() => {
    if (!weighted || setWeightRef.current != null || !history || !history.length) return;
    const last = history[0];
    const w = last.nextWeight ?? last.weight;
    if (w > 0) setSetWeight(w);
  }, [history, weighted]);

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
    const done = repsRef.current;
    const n = done.length;
    say(n ? `Set done. ${n} rep${n === 1 ? "" : "s"}.` : "Set done.", { force: true });

    // progression suggestion + history save
    setSaveState(null);
    if (!n) { setSuggestion(null); return; }
    const ok = done.filter((r) => cfg.repOk(r)).length;
    const w = weighted ? setWeightRef.current : null;
    const sug = progression(cfg, w, n, ok);
    setSuggestion(sug);
    if (weighted && sug?.nextWeight) storeLastWeight(lift, sug.nextWeight);
    else if (weighted && w) storeLastWeight(lift, w);
    if (uid) {
      const mk = cfg.pattern === "bottom" ? "pullMs" : "ms";
      const avg = n ? Math.round(done.reduce((a, r) => a + r[mk], 0) / n / 100) / 10 : null;
      addLiftSet(uid, { lift, weight: w, reps: n, okReps: ok, avgSec: avg,
        suggestion: sug?.text ?? null, nextWeight: sug?.nextWeight ?? null })
        .then(() => { setSaveState("saved"); refreshHistory(); })
        .catch(() => setSaveState("failed"));
    }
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

    const lms = pickPerson(result?.landmarks || []);
    if (lms) {
      drawSkeleton(ctx, lms, c.width, c.height);
      analyze(lms);
    } else {
      setHint("No one in frame — adjust the camera so I can see you.");
      if (trk.current) trk.current.goodStreak = 0;
    }

    // burn video + skeleton + rep count into the recording
    const rc = recCanvasRef.current;
    if (rc && recorderRef.current) {
      const rctx = rc.getContext("2d");
      rctx.drawImage(v, 0, 0, rc.width, rc.height);
      if (lms) drawSkeleton(rctx, lms, rc.width, rc.height);
      const n = repsRef.current.length;
      rctx.font = `900 ${Math.round(rc.height * 0.07)}px system-ui, sans-serif`;
      rctx.fillStyle = "rgba(0,0,0,0.55)";
      rctx.fillRect(0, 0, Math.round(rc.height * 0.16), Math.round(rc.height * 0.11));
      rctx.fillStyle = "#fff";
      rctx.fillText(String(n), Math.round(rc.height * 0.035), Math.round(rc.height * 0.085));
    }
    rafRef.current = requestAnimationFrame(loop);
  }

  /* Choose which detected person to track. Before lock: the largest pose
     (the lifter fills the frame; passers-by are smaller). After the
     "please begin" confirmation we lock onto that person's position and,
     every frame, keep only the pose nearest the lock — anyone else in the
     background is ignored. Sudden teleports are rejected the same way. */
  function poseCenter(lms) {
    const pts = [11, 12, 23, 24].map((i) => lms[i]).filter((p) => vis(p) >= 0.4);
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

  function drawSkeleton(ctx, lms, w, h) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = armedRef.current || !liveRef.current ? "rgba(61,214,196,0.9)" : "rgba(232,179,57,0.9)";
    for (const [a, b] of BONES) {
      const p = lms[a], q = lms[b];
      if (vis(p) < 0.4 || vis(q) < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (const i of [11,12,13,14,15,16,23,24,25,26,27,28]) {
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
      if (!issue && pts) {
        t.goodStreak++;
        if (t.goodStreak >= ARM_FRAMES) {
          armedRef.current = true; setArmed(true);
          resetTracking();
          lockRef.current = { pos: poseCenter(lms), miss: 0 };
          say("Body in frame. Please begin.", { force: true });
        }
      } else {
        t.goodStreak = 0;
        if (issue && performance.now() - t.lastHintSpoke > 5000) {
          t.lastHintSpoke = performance.now();
          say(issue, { force: true });
        }
      }
      return;
    }
    if (!pts) return;
    if (!liveRef.current) { setPhaseLabel("ready"); return; }

    if (cfg.pattern === "top") analyzeTop(pts, t);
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
  const msKey = cfg.pattern === "bottom" ? "pullMs" : "ms";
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
        <>
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{cfg.setupCopy}</div>
            {weighted && <WeightPicker cfg={cfg} value={setWeight} onChange={setSetWeight} />}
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
        <LiftHistory history={history} weighted={weighted} />
        </>
      )}

      {stage === "loading" && (
        <Card><div style={{ textAlign: "center", color: C.faint, fontSize: 13 }}>Loading camera and pose model… first time takes a few seconds.</div></Card>
      )}

      {(stage === "loading" || stage === "setup" || stage === "live") && (
        <>
          <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: `1px solid ${C.border}`, background: "#000", display: stage === "loading" ? "none" : "block" }}>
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
            </div>
          </Card>
          )}

          {stage === "setup" && weighted && (
            <Card pad={10}><WeightPicker cfg={cfg} value={setWeight} onChange={setSetWeight} compact /></Card>
          )}
          {stage === "setup" && (
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={beginSet} style={{ flex: 1, background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                Start set {recOn ? "· rec" : ""}
              </button>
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
                  {weighted && setWeight != null && <SumStat label="Weight" value={`${setWeight} lb`} />}
                  <SumStat label="Reps" value={reps.length} />
                  <SumStat label={cfg.okLabel || (cfg.pattern === "bottom" ? "Locked out" : "Full range")} value={`${okReps}/${reps.length}`} color={okReps === reps.length ? C.good : C.warn} />
                  <SumStat label={cfg.pattern === "bottom" ? "Avg pull" : "Avg tempo"} value={`${avgSec}s`} />
                </div>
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
                {suggestion && (
                  <div style={{ fontSize: 13, lineHeight: 1.6, color: C.text, background: suggestion.tone === "good" ? "rgba(88,201,122,0.1)" : "rgba(232,179,57,0.1)",
                    border: `1px solid ${suggestion.tone === "good" ? "rgba(88,201,122,0.35)" : "rgba(232,179,57,0.35)"}`, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: suggestion.tone === "good" ? C.good : C.warn, marginBottom: 4 }}>Next set</div>
                    {suggestion.text}
                  </div>
                )}
                {saveState === "failed" && (
                  <div style={{ fontSize: 11.5, color: C.faint }}>Couldn't save this set to your history — bad connection at the gym, most likely. The set summary above is still accurate.</div>
                )}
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

function WeightPicker({ cfg, value, onChange, compact }) {
  const inc = cfg.progress?.inc || 10;
  const step = (d) => onChange(Math.max(45, (value || 45) + d));
  const btn = { width: 44, height: 40, borderRadius: 10, border: `1px solid ${C.border}`, background: C.panel2,
    color: C.text, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  return (
    <div>
      {!compact && <div style={{ fontSize: 11, color: C.faint, marginBottom: 6 }}>
        Weight on the bar (lb) · aim for {cfg.progress.min}–{cfg.progress.top} reps
      </div>}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button onClick={() => step(-inc)} style={btn} aria-label={`minus ${inc}`}><Minus size={16} /></button>
        <input type="number" inputMode="numeric" min={45} step={5} placeholder="e.g. 135"
          value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : +e.target.value)}
          style={{ flex: 1, textAlign: "center", background: C.panel2, color: C.text, border: `1px solid ${C.border}`,
            borderRadius: 10, padding: "10px 8px", fontSize: 17, fontWeight: 700, fontFamily: FONT_DISPLAY }} />
        <button onClick={() => step(inc)} style={btn} aria-label={`plus ${inc}`}><Plus size={16} /></button>
        {compact && <span style={{ fontSize: 11, color: C.faint, flexShrink: 0 }}>lb</span>}
      </div>
    </div>
  );
}

function LiftHistory({ history, weighted }) {
  if (history === null) return null;                 // still loading — don't flash
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: history.length ? 10 : 0 }}>
        <History size={14} color={C.faint} />
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 13, color: C.muted }}>Recent sets</span>
      </div>
      {!history.length ? (
        <div style={{ fontSize: 12, color: C.faint, marginTop: 8 }}>No sets logged yet — finish a set and it'll show up here with a weight suggestion.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {history.map((h) => (
            <div key={h.id} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, borderBottom: `1px solid ${C.border}`, paddingBottom: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>
                  {weighted && h.weight != null ? `${h.weight} lb × ` : ""}{h.reps} rep{h.reps === 1 ? "" : "s"}
                  <span style={{ fontWeight: 400, fontSize: 11.5, color: h.okReps === h.reps ? C.good : C.warn, marginLeft: 7 }}>{h.okReps}/{h.reps} clean</span>
                </div>
                {weighted && h.nextWeight != null && (
                  <div style={{ fontSize: 11.5, color: h.nextWeight > (h.weight ?? 0) ? C.good : C.muted, marginTop: 2 }}>
                    → suggested {h.nextWeight} lb next
                  </div>
                )}
              </div>
              <div style={{ fontSize: 11, color: C.faint, flexShrink: 0 }}>
                {new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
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
  const { kind, title, value, unit, legendA = "down (s)", legendB = "up (s)" } = cfg.chart;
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
                    <text x={x + bw / 2} y={y0 - h - 4} fontSize="8.5" fill={C.muted} textAnchor="middle">{v.toFixed(1)}{unit}</text>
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
