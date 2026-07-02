// Exercise.jsx — FitCut "Exercise" tab (BETA)
// Hub for training: Cardio (the existing logger, moved here) and Strength
// (the live squat coach). Squat coach: camera → MediaPipe pose (on-device) →
// rep counting, depth detection, tempo, voice cues, per-set depth chart and
// analysis, plus optional set video recorded and saved ENTIRELY on-device
// (MediaRecorder → local download; nothing is uploaded, no Supabase usage).
//
// Requires:  npm install @mediapipe/tasks-vision   (dynamic import = own chunk)

import React, { useEffect, useRef, useState, useCallback } from "react";
import { HeartPulse, Dumbbell, ChevronLeft, Camera, Video, VideoOff, Volume2, VolumeX, ZoomIn, Download } from "lucide-react";
import { C, FONT_DISPLAY, Card } from "./ui.jsx";
import Cardio from "./Cardio.jsx";

/* ================================================================== */
/*  Tab root: chooser between Cardio and Strength                      */
/* ================================================================== */
export default function Exercise({ weightLb, todayCardio, addCardio, delCardio }) {
  const [mode, setMode] = useState(null); // null | "cardio" | "strength"

  if (mode === "cardio")
    return (
      <SubPage title="Cardio" onBack={() => setMode(null)}>
        <Cardio {...{ weightLb, todayCardio, addCardio, del: delCardio }} />
      </SubPage>
    );

  if (mode === "strength")
    return (
      <SubPage title="Strength · Squat" onBack={() => setMode(null)}>
        <SquatCoach />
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
        body="Live squat coach — camera tracks your reps, depth, and tempo with voice cues."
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
      <span style={{
        width: 48, height: 48, borderRadius: 12, background: C.panel2,
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}>{icon}</span>
      <span>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>{title}</span>
        <span style={{ display: "block", fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>{body}</span>
      </span>
    </button>
  );
}

function Beta() {
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, letterSpacing: 0.5, background: C.warn, color: "#0b0e13",
      borderRadius: 5, padding: "1px 5px", marginLeft: 6, verticalAlign: "middle",
    }}>BETA</span>
  );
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
/*  Squat coach                                                        */
/* ================================================================== */

const LM = { L_SH: 11, R_SH: 12, L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANK: 27, R_ANK: 28 };
const BONES = [[11,12],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[11,13],[13,15],[12,14],[14,16]];
const vis = (p) => (p && p.visibility != null ? p.visibility : 1);

function angleDeg(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const m = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (!m) return 180;
  return (Math.acos(Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / m))) * 180) / Math.PI;
}
// angle of the segment from `lo` up to `hi`, measured from vertical (0° = upright)
function segFromVertical(hi, lo) {
  return Math.abs((Math.atan2(hi.x - lo.x, -(hi.y - lo.y)) * 180) / Math.PI);
}

const STAND_ANGLE = 158, DESCENT_ANGLE = 148, ASCEND_DELTA = 12, DEPTH_EPS = 0.01;
const ARM_FRAMES = 40;          // ~1.3s of clean framing before "please begin"
const SHIN_FLAG = 50;           // deg from vertical → very slanted shins
const LEAN_FLAG = 55;           // deg from vertical → heavy forward lean
const GM_DELTA = 12;            // extra lean gained during ascent → hips shooting up

function SquatCoach() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const streamRef = useRef(null);
  const wakeLockRef = useRef(null);
  const recorderRef = useRef(null);
  const recChunksRef = useRef([]);
  const recMimeRef = useRef("");

  const trk = useRef(null);
  const resetTracking = () => {
    trk.current = {
      phase: "STANDING", kneeEMA: null,
      minKnee: 180, tBottom: 0, depthHit: false, depthAnnounced: false,
      depthMargin: -100, maxShin: 0, maxLean: 0, leanBottom: 0, ascLeanMax: 0,
      repStart: 0, lastSpoke: 0, lastHintSpoke: 0, goodStreak: 0,
    };
  };

  const [stage, setStage] = useState("idle"); // idle | loading | setup | live | summary
  const [err, setErr] = useState("");
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const [hint, setHint] = useState("");
  const [reps, setReps] = useState([]);
  const repsRef = useRef([]);
  const [phaseLabel, setPhaseLabel] = useState("—");
  const [depthFlash, setDepthFlash] = useState(false);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  const liveRef = useRef(false);

  // camera controls
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState("");
  const [mirror, setMirror] = useState(false);
  const [zoomCaps, setZoomCaps] = useState(null); // {min,max,step}
  const [zoom, setZoom] = useState(1);

  // recording
  const [recOn, setRecOn] = useState(true);
  const [videoBlob, setVideoBlob] = useState(null);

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
    } catch { /* best-effort */ }
  }, []);

  /* ---------------- camera + model ---------------- */
  async function start(preferredId) {
    setErr("");
    setStage("loading");
    setVideoBlob(null);
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const constraints = preferredId
        ? { video: { deviceId: { exact: preferredId }, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false }
        : { video: { facingMode: "environment", width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings?.() || {};
      setMirror(settings.facingMode === "user" || /front/i.test(track.label));

      // zoom capability (Android Chrome; iOS 17+ Safari on some lenses)
      const caps = track.getCapabilities?.() || {};
      if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        setZoomCaps({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 });
        setZoom(settings.zoom ?? caps.zoom.min);
      } else setZoomCaps(null);

      // list cameras (labels only appear after permission is granted)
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
              "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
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
    const track = streamRef.current?.getVideoTracks()[0];
    try { await track?.applyConstraints({ advanced: [{ zoom: z }] }); } catch {}
  }

  function switchDevice(id) {
    setDeviceId(id);
    start(id); // restart the stream on the chosen lens
  }

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    stopRecorder(false);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { wakeLockRef.current?.release(); } catch {}
    wakeLockRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  /* ---------------- recording (100% on-device) ---------------- */
  function startRecorder() {
    if (!recOn || !streamRef.current || !("MediaRecorder" in window)) return;
    const mime = ["video/mp4", "video/webm;codecs=vp9", "video/webm"]
      .find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return;
    try {
      recChunksRef.current = [];
      recMimeRef.current = mime;
      const rec = new MediaRecorder(streamRef.current, { mimeType: mime });
      rec.ondataavailable = (e) => { if (e.data?.size) recChunksRef.current.push(e.data); };
      rec.start(1000);
      recorderRef.current = rec;
    } catch { recorderRef.current = null; }
  }
  function stopRecorder(keep) {
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (!rec || rec.state === "inactive") return;
    rec.onstop = () => {
      if (keep && recChunksRef.current.length) {
        setVideoBlob(new Blob(recChunksRef.current, { type: recMimeRef.current }));
      }
      recChunksRef.current = [];
    };
    try { rec.stop(); } catch {}
  }
  function saveVideo() {
    if (!videoBlob) return;
    const ext = recMimeRef.current.includes("mp4") ? "mp4" : "webm";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(videoBlob);
    a.download = `squat-set-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  /* ---------------- set flow ---------------- */
  function beginSet() {
    resetTracking();
    repsRef.current = []; setReps([]);
    armedRef.current = false; setArmed(false);
    liveRef.current = true;
    setStage("live");
    startRecorder();
    say("Get your whole body in frame.", { force: true });
  }
  function endSet() {
    liveRef.current = false; armedRef.current = false;
    stopRecorder(true);
    stopCamera();
    setStage("summary");
    const n = repsRef.current.length;
    say(n ? `Set done. ${n} rep${n === 1 ? "" : "s"}.` : "Set done.", { force: true });
  }

  useEffect(() => () => stopCamera(), []);

  /* ---------------- per-frame loop ---------------- */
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

    const lms = result?.landmarks?.[0];
    if (lms) {
      drawSkeleton(ctx, lms, c.width, c.height);
      analyze(lms);
    } else {
      setHint("No one in frame — step back so your whole body is visible.");
      if (trk.current) trk.current.goodStreak = 0;
    }
    rafRef.current = requestAnimationFrame(loop);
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
    for (const i of Object.values(LM)) {
      const p = lms[i];
      if (vis(p) < 0.4) continue;
      ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function framingIssue(lms) {
    const needed = [LM.L_SH, LM.R_SH, LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANK, LM.R_ANK];
    if (needed.filter((i) => vis(lms[i]) < 0.5).length > 2)
      return "Step back or zoom out — I need to see you head to ankles.";
    const dx = Math.abs(lms[LM.L_SH].x - lms[LM.R_SH].x);
    const torso = Math.abs(lms[LM.L_SH].y - lms[LM.L_HIP].y) || 0.25;
    if (dx > torso * 0.55) return "Turn 90° — I track squats from the side.";
    return "";
  }

  function bestSide(lms) {
    const L = vis(lms[LM.L_HIP]) + vis(lms[LM.L_KNEE]) + vis(lms[LM.L_ANK]);
    const R = vis(lms[LM.R_HIP]) + vis(lms[LM.R_KNEE]) + vis(lms[LM.R_ANK]);
    return L >= R
      ? { sh: lms[LM.L_SH], hip: lms[LM.L_HIP], knee: lms[LM.L_KNEE], ankle: lms[LM.L_ANK] }
      : { sh: lms[LM.R_SH], hip: lms[LM.R_HIP], knee: lms[LM.R_KNEE], ankle: lms[LM.R_ANK] };
  }

  function analyze(lms) {
    const t = trk.current;
    const s = bestSide(lms);
    const issue = framingIssue(lms);
    setHint(issue);

    const partsOk = vis(s.hip) >= 0.5 && vis(s.knee) >= 0.5 && vis(s.ankle) >= 0.5;

    /* --- arming: wait for clean framing after Start set, then announce --- */
    if (liveRef.current && !armedRef.current) {
      setPhaseLabel("framing…");
      if (!issue && partsOk) {
        t.goodStreak++;
        if (t.goodStreak >= ARM_FRAMES) {
          armedRef.current = true; setArmed(true);
          resetTracking();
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

    if (!partsOk) return;

    const raw = angleDeg(s.hip, s.knee, s.ankle);
    t.kneeEMA = t.kneeEMA == null ? raw : t.kneeEMA * 0.7 + raw * 0.3;
    const knee = t.kneeEMA;

    const lean = segFromVertical(s.sh, s.hip);        // torso vs vertical
    const shin = segFromVertical(s.knee, s.ankle);    // shin vs vertical
    const thigh = Math.hypot(s.hip.x - s.knee.x, s.hip.y - s.knee.y) || 0.001;
    const margin = ((s.hip.y - s.knee.y) / thigh) * 100;  // >0 = hip below knee

    if (!liveRef.current) { setPhaseLabel("ready"); return; }

    switch (t.phase) {
      case "STANDING":
        setPhaseLabel("standing");
        if (knee < DESCENT_ANGLE) {
          t.phase = "DESCENDING";
          t.minKnee = knee; t.tBottom = performance.now();
          t.depthHit = false; t.depthAnnounced = false;
          t.depthMargin = margin; t.maxShin = shin; t.maxLean = lean;
          t.leanBottom = lean; t.ascLeanMax = 0;
          t.repStart = performance.now();
        }
        break;

      case "DESCENDING":
        setPhaseLabel("down");
        if (knee < t.minKnee) { t.minKnee = knee; t.tBottom = performance.now(); t.leanBottom = lean; }
        t.depthMargin = Math.max(t.depthMargin, margin);
        t.maxShin = Math.max(t.maxShin, shin);
        t.maxLean = Math.max(t.maxLean, lean);
        if (s.hip.y >= s.knee.y - DEPTH_EPS) {
          if (!t.depthHit) {
            t.depthHit = true;
            setDepthFlash(true); setTimeout(() => setDepthFlash(false), 600);
          }
          if (!t.depthAnnounced) { t.depthAnnounced = true; say("Up!", { force: true }); }
        }
        if (knee > t.minKnee + ASCEND_DELTA) t.phase = "ASCENDING";
        break;

      case "ASCENDING":
        setPhaseLabel("up");
        t.maxShin = Math.max(t.maxShin, shin);
        t.maxLean = Math.max(t.maxLean, lean);
        t.ascLeanMax = Math.max(t.ascLeanMax, lean);
        if (knee < t.minKnee) { t.minKnee = knee; t.tBottom = performance.now(); t.phase = "DESCENDING"; break; }
        if (knee >= STAND_ANGLE) {
          const now = performance.now();
          const rep = {
            depth: t.depthHit,
            depthMargin: Math.round(t.depthMargin),
            minKnee: Math.round(t.minKnee),
            downMs: Math.round(t.tBottom - t.repStart),
            upMs: Math.round(now - t.tBottom),
            ms: Math.round(now - t.repStart),
            maxLean: Math.round(t.maxLean),
            maxShin: Math.round(t.maxShin),
            gm: t.ascLeanMax - t.leanBottom > GM_DELTA,
          };
          repsRef.current = [...repsRef.current, rep];
          setReps(repsRef.current);
          const n = repsRef.current.length;
          say(rep.depth ? String(n) : `${n}. Deeper.`, { force: true });
          t.phase = "STANDING";
        }
        break;
    }
  }

  /* ---------------- summary helpers ---------------- */
  const depthReps = reps.filter((r) => r.depth).length;
  const avgSec = reps.length ? (reps.reduce((a, r) => a + r.ms, 0) / reps.length / 1000).toFixed(1) : null;

  function analysisNotes() {
    if (!reps.length) return [];
    const out = [];
    const shallow = reps.map((r, i) => (!r.depth ? i + 1 : null)).filter(Boolean);
    if (!shallow.length) out.push({ tone: "good", text: `All ${reps.length} reps hit depth. Solid.` });
    else out.push({ tone: "warn", text: `Rep${shallow.length > 1 ? "s" : ""} ${shallow.join(", ")} stopped above parallel — the shallowest was ${Math.min(...reps.map((r) => r.depthMargin))}% of thigh length short.` });

    if (reps.length >= 3) {
      const firstUp = reps[0].upMs, lastUp = reps[reps.length - 1].upMs;
      if (lastUp > firstUp * 1.5)
        out.push({ tone: "warn", text: `Concentric slowed ~${Math.round((lastUp / firstUp - 1) * 100)}% by the last rep — real fatigue. If this was a working set, that's fine; on warm-ups it suggests the jump was big.` });
      const margins = reps.filter((r) => r.depth).map((r) => r.depthMargin);
      if (margins.length >= 3 && Math.max(...margins) - Math.min(...margins) > 12)
        out.push({ tone: "warn", text: "Depth was inconsistent rep to rep — pick a depth cue (e.g. box height or a spot on the mirror) and hit the same groove each rep." });
    }

    const slanted = reps.map((r, i) => (r.maxShin > SHIN_FLAG ? i + 1 : null)).filter(Boolean);
    if (slanted.length)
      out.push({ tone: "warn", text: `Very slanted shins (knees traveling far forward) on rep${slanted.length > 1 ? "s" : ""} ${slanted.join(", ")} — weight may be drifting onto your toes. Try "sit back" as a cue and keep the whole foot planted.` });

    const gm = reps.map((r, i) => (r.gm ? i + 1 : null)).filter(Boolean);
    if (gm.length)
      out.push({ tone: "warn", text: `Hips shot up first out of the hole on rep${gm.length > 1 ? "s" : ""} ${gm.join(", ")} (good-morning pattern) — think "chest and hips rise together."` });
    else if (reps.some((r) => r.maxLean > LEAN_FLAG))
      out.push({ tone: "warn", text: "Noticeable forward lean at the bottom — brace hard and keep your chest up out of the hole." });

    if (out.length === 1 && out[0].tone === "good")
      out.push({ tone: "good", text: `Average rep took ${avgSec}s with a consistent pattern. Keep the same setup next set.` });
    return out;
  }

  /* ================================ render ================================ */
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* header row */}
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>Squat coach</div>
            <div style={{ fontSize: 11.5, color: C.faint, marginTop: 3 }}>
              Side view · whole body in frame · video never leaves your phone
            </div>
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
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>
              Phone on the tripod, 2–3 m to your <b style={{ color: C.text }}>side</b>, about hip height.
              After you tap Start set, I'll tell you when your body is in frame, then count reps,
              call <b style={{ color: C.text }}>"Up!"</b> at depth, and break the set down afterward.
              If you can't get far enough away, pick your phone's <b style={{ color: C.text }}>ultra-wide (0.5×)</b> lens
              from the camera menu once it's open.
            </div>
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

      {stage === "loading" && (
        <Card><div style={{ textAlign: "center", color: C.faint, fontSize: 13 }}>Loading camera and pose model… first time takes a few seconds.</div></Card>
      )}

      {(stage === "setup" || stage === "live") && (
        <>
          <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: `1px solid ${C.border}`, background: "#000" }}>
            <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block", transform: mirror ? "scaleX(-1)" : "none" }} />
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: mirror ? "scaleX(-1)" : "none" }} />

            {stage === "live" && (
              <div style={{ position: "absolute", top: 10, left: 12 }}>
                <div style={{ fontSize: 56, fontWeight: 900, color: "#fff", textShadow: "0 2px 10px rgba(0,0,0,0.8)", lineHeight: 1, fontFamily: FONT_DISPLAY }}>
                  {reps.length}
                </div>
                <div style={{ fontSize: 12, color: "#cfd6e4", textShadow: "0 1px 6px rgba(0,0,0,0.8)" }}>
                  {armed ? phaseLabel : "waiting for framing"}
                </div>
              </div>
            )}
            {stage === "live" && recorderRef.current && (
              <div style={{ position: "absolute", top: 12, right: 12, display: "flex", alignItems: "center", gap: 5, background: "rgba(15,17,21,0.7)", borderRadius: 999, padding: "4px 9px" }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: C.over }} />
                <span style={{ fontSize: 10, color: "#fff", fontWeight: 700 }}>REC</span>
              </div>
            )}
            {depthFlash && <div style={{ position: "absolute", inset: 0, border: `6px solid ${C.good}`, borderRadius: 14, pointerEvents: "none" }} />}
            {hint && (
              <div style={{ position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", background: "rgba(15,17,21,0.85)", color: C.warn, fontSize: 12, padding: "6px 12px", borderRadius: 999, whiteSpace: "nowrap", maxWidth: "92%", overflow: "hidden", textOverflow: "ellipsis" }}>
                {hint}
              </div>
            )}
          </div>

          {/* camera controls */}
          <Card pad={10}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {devices.length > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Camera size={15} color={C.faint} />
                  <select value={deviceId} onChange={(e) => switchDevice(e.target.value)}
                    style={{ flex: 1, background: C.panel2, color: C.text, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5 }}>
                    {devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>
                    ))}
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
                <div style={{ fontSize: 11.5, color: C.faint }}>
                  This browser doesn't expose zoom or extra lenses — physically moving the tripod is the fallback.
                </div>
              )}
            </div>
          </Card>

          {stage === "setup" && (
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={beginSet} style={{ flex: 1, background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                Start set {recOn ? "· rec" : ""}
              </button>
              <button onClick={() => { stopCamera(); setStage("idle"); }} style={{ background: "transparent", color: C.faint, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          )}
          {stage === "live" && (
            <button onClick={endSet} style={{ background: C.over, color: "#1a0505", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
              End set
            </button>
          )}
        </>
      )}

      {stage === "summary" && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, fontFamily: FONT_DISPLAY }}>Set summary</div>

            {reps.length === 0 ? (
              <div style={{ fontSize: 13, color: C.muted }}>No reps detected. Check the framing (side view, head to ankles) and run another set.</div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 22 }}>
                  <SumStat label="Reps" value={reps.length} />
                  <SumStat label="To depth" value={`${depthReps}/${reps.length}`} color={depthReps === reps.length ? C.good : C.warn} />
                  <SumStat label="Avg tempo" value={`${avgSec}s`} />
                </div>

                <DepthChart reps={reps} />

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {reps.map((r, i) => (
                    <span key={i} style={{ fontSize: 11, padding: "4px 8px", borderRadius: 8, border: `1px solid ${r.depth ? C.good : C.warn}`, color: r.depth ? C.good : C.warn, fontFamily: FONT_DISPLAY }}>
                      #{i + 1} · {(r.downMs / 1000).toFixed(1)}↓ {(r.upMs / 1000).toFixed(1)}↑
                    </span>
                  ))}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {analysisNotes().map((n, i) => (
                    <div key={i} style={{ fontSize: 12.5, lineHeight: 1.55, color: n.tone === "good" ? C.good : C.warn, background: C.panel2, borderRadius: 10, padding: "9px 12px" }}>
                      {n.text}
                    </div>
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
              <button onClick={() => start(deviceId || undefined)} style={{ flex: 1, background: C.teal, color: "#06231F", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                New set
              </button>
              <button onClick={() => setStage("idle")} style={{ background: "transparent", color: C.faint, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, cursor: "pointer" }}>
                Done
              </button>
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

/* Depth per rep: bars of hip-below-knee margin (% of thigh length).
   0 line = parallel; above the line = below parallel (good). */
function DepthChart({ reps }) {
  const W = 320, H = 120, padL = 6, padB = 16;
  const bw = Math.min(30, (W - padL * 2) / reps.length - 6);
  const clamp = (v) => Math.max(-25, Math.min(25, v));
  const y0 = (H - padB) / 2 + 8; // parallel line
  const scale = (y0 - 10) / 25;
  return (
    <div>
      <div style={{ fontSize: 11.5, color: C.faint, marginBottom: 6 }}>
        Depth per rep — above the line = below parallel
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        <line x1={padL} x2={W - padL} y1={y0} y2={y0} stroke={C.border} strokeWidth="1.5" strokeDasharray="4 4" />
        <text x={W - padL} y={y0 - 5} fontSize="9" fill={C.faint} textAnchor="end">parallel</text>
        {reps.map((r, i) => {
          const v = clamp(r.depthMargin);
          const h = Math.max(2, Math.abs(v) * scale);
          const x = padL + i * ((W - padL * 2) / reps.length) + 4;
          const y = v >= 0 ? y0 - h : y0;
          const col = r.depth ? C.good : C.warn;
          return (
            <g key={i}>
              <rect x={x} y={y} width={bw} height={h} rx="3" fill={col} opacity="0.85" />
              <text x={x + bw / 2} y={H - 3} fontSize="9" fill={C.faint} textAnchor="middle">{i + 1}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
