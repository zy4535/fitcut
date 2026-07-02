// Exercise.jsx — FitCut "Exercise" tab (BETA)
// Live squat tracking: camera → MediaPipe pose (on-device) → rep counting,
// depth detection, tempo, and voice cues. No video ever leaves the phone.
// Zero server usage: the WASM runtime + model load from public CDNs,
// inference runs in the browser, and nothing is written to Supabase yet.
//
// Requires:  npm install @mediapipe/tasks-vision
// The import is dynamic, so Vite splits it into its own chunk that only
// loads when this tab is opened.

import React, { useEffect, useRef, useState, useCallback } from "react";

/* ---------- local theme (self-contained so it can't break the rest of the app) ---------- */
const T = {
  bg: "#0f1115",
  card: "#171a21",
  line: "#262b35",
  text: "#e8eaf0",
  faint: "#8b93a3",
  teal: "#2dd4bf",
  good: "#4ade80",
  warn: "#fbbf24",
  over: "#f87171",
};
const card = {
  background: T.card, border: `1px solid ${T.line}`, borderRadius: 14,
  padding: 16, color: T.text,
};
const btn = (bg, color = "#08110f") => ({
  background: bg, color, border: "none", borderRadius: 10,
  padding: "12px 18px", fontSize: 15, fontWeight: 700, cursor: "pointer",
});
const ghostBtn = {
  background: "transparent", color: T.faint, border: `1px solid ${T.line}`,
  borderRadius: 10, padding: "10px 14px", fontSize: 13, cursor: "pointer",
};

/* ---------- pose landmark indices (BlazePose) ---------- */
const LM = {
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANKLE: 27, R_ANKLE: 28,
};
// bones to draw, as [from, to] landmark index pairs
const BONES = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [11, 13], [13, 15], [12, 14], [14, 16],
];

/* ---------- geometry ---------- */
function angleDeg(a, b, c) {
  // angle at point b, in degrees
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const m = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (m === 0) return 180;
  return (Math.acos(Math.min(1, Math.max(-1, dot / m))) * 180) / Math.PI;
}
const vis = (lm) => (lm && lm.visibility != null ? lm.visibility : 1);

/* ---------- squat state machine thresholds ---------- */
const STAND_ANGLE = 158;   // knee angle ≥ this = standing / lockout
const DESCENT_ANGLE = 148; // dropping below this starts a rep attempt
const ASCEND_DELTA = 12;   // rising this many degrees above the min = on the way up
const DEPTH_EPS = 0.01;    // hip.y >= knee.y - eps  →  at/below parallel (normalized coords, y grows downward)

export default function Exercise() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const streamRef = useRef(null);
  const wakeLockRef = useRef(null);

  // per-frame tracking state lives in a ref (not React state) to avoid re-renders at 30fps
  const trk = useRef(null);
  const resetTracking = () => {
    trk.current = {
      phase: "STANDING",      // STANDING | DESCENDING | ASCENDING
      kneeEMA: null,          // smoothed knee angle
      minKnee: 180,
      depthHit: false,
      depthAnnounced: false,
      repStart: 0,
      maxLean: 0,             // max torso lean this rep (deg from vertical)
      lastSpoke: 0,
      lastHintSpoke: 0,
      badFrames: 0,
    };
  };

  const [stage, setStage] = useState("idle");   // idle | loading | setup | live | summary
  const [err, setErr] = useState("");
  const [facing, setFacing] = useState("environment");
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const [hint, setHint] = useState("");
  const [reps, setReps] = useState([]);          // {depth, ms, minKnee, maxLean}
  const repsRef = useRef([]);
  const [phaseLabel, setPhaseLabel] = useState("—");
  const [depthFlash, setDepthFlash] = useState(false);
  const liveRef = useRef(false);

  useEffect(() => { soundRef.current = sound; }, [sound]);

  /* ---------- voice ---------- */
  const say = useCallback((text, { force = false } = {}) => {
    if (!soundRef.current || !("speechSynthesis" in window)) return;
    const now = performance.now();
    const t = trk.current;
    if (!force && t && now - t.lastSpoke < 1200) return;
    if (t) t.lastSpoke = now;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.15;
      window.speechSynthesis.speak(u);
    } catch { /* speech is best-effort */ }
  }, []);

  /* ---------- camera + model ---------- */
  async function start() {
    setErr("");
    setStage("loading");
    try {
      // 1) camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      v.srcObject = stream;
      await new Promise((res) => { v.onloadedmetadata = res; });
      await v.play();

      // 2) pose model — loaded from public CDNs, not from our Vercel deploy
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

      // 3) keep the screen awake during a set (best-effort)
      try { wakeLockRef.current = await navigator.wakeLock?.request("screen"); } catch {}

      resetTracking();
      repsRef.current = [];
      setReps([]);
      setStage("setup");
      liveRef.current = false;
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      stopCamera();
      setErr(
        e?.name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access for this site and try again."
          : `Couldn't start: ${e?.message || e}`
      );
      setStage("idle");
    }
  }

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { wakeLockRef.current?.release(); } catch {}
    wakeLockRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function beginSet() {
    resetTracking();
    repsRef.current = [];
    setReps([]);
    liveRef.current = true;
    setStage("live");
    say("Set started", { force: true });
  }

  function endSet() {
    liveRef.current = false;
    stopCamera();
    setStage("summary");
    const n = repsRef.current.length;
    say(n ? `Set done. ${n} rep${n === 1 ? "" : "s"}.` : "Set done.", { force: true });
  }

  useEffect(() => () => stopCamera(), []); // cleanup on unmount

  /* ---------- main per-frame loop ---------- */
  function loop() {
    const v = videoRef.current;
    const c = canvasRef.current;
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
    }
    rafRef.current = requestAnimationFrame(loop);
  }

  function drawSkeleton(ctx, lms, w, h) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(45,212,191,0.9)";
    for (const [a, b] of BONES) {
      const p = lms[a], q = lms[b];
      if (vis(p) < 0.4 || vis(q) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(p.x * w, p.y * h);
      ctx.lineTo(q.x * w, q.y * h);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (const i of Object.values(LM)) {
      const p = lms[i];
      if (vis(p) < 0.4) continue;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function setupHint(lms) {
    // Whole body visible?
    const needed = [LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANKLE, LM.R_ANKLE];
    const low = needed.filter((i) => vis(lms[i]) < 0.5).length;
    if (low > 2) return "Step back — I need to see you head to ankles.";
    // Side view? From the side, the two shoulders overlap horizontally.
    const dx = Math.abs(lms[LM.L_SHOULDER].x - lms[LM.R_SHOULDER].x);
    const shoulderHip = Math.abs(lms[LM.L_SHOULDER].y - lms[LM.L_HIP].y) || 0.25;
    if (dx > shoulderHip * 0.55) return "Turn 90° — I track squats from the side.";
    return "";
  }

  function bestSide(lms) {
    const L = vis(lms[LM.L_HIP]) + vis(lms[LM.L_KNEE]) + vis(lms[LM.L_ANKLE]);
    const R = vis(lms[LM.R_HIP]) + vis(lms[LM.R_KNEE]) + vis(lms[LM.R_ANKLE]);
    return L >= R
      ? { sh: lms[LM.L_SHOULDER], hip: lms[LM.L_HIP], knee: lms[LM.L_KNEE], ankle: lms[LM.L_ANKLE] }
      : { sh: lms[LM.R_SHOULDER], hip: lms[LM.R_HIP], knee: lms[LM.R_KNEE], ankle: lms[LM.R_ANKLE] };
  }

  function analyze(lms) {
    const t = trk.current;
    const s = bestSide(lms);

    // framing / orientation hints (throttled, both on screen and spoken during setup)
    const h = setupHint(lms);
    setHint(h);
    if (h && performance.now() - t.lastHintSpoke > 5000) {
      t.lastHintSpoke = performance.now();
      if (!liveRef.current) say(h, { force: true });
    }

    if (vis(s.hip) < 0.5 || vis(s.knee) < 0.5 || vis(s.ankle) < 0.5) {
      t.badFrames++;
      return; // don't feed the state machine garbage
    }
    t.badFrames = 0;

    // smoothed knee angle
    const raw = angleDeg(s.hip, s.knee, s.ankle);
    t.kneeEMA = t.kneeEMA == null ? raw : t.kneeEMA * 0.7 + raw * 0.3;
    const knee = t.kneeEMA;

    // torso lean from vertical (0° = upright)
    const lean = Math.abs(
      (Math.atan2(s.sh.x - s.hip.x, -(s.sh.y - s.hip.y)) * 180) / Math.PI
    );

    if (!liveRef.current) { setPhaseLabel("ready"); return; }

    const atDepth = s.hip.y >= s.knee.y - DEPTH_EPS;

    switch (t.phase) {
      case "STANDING":
        setPhaseLabel("standing");
        if (knee < DESCENT_ANGLE) {
          t.phase = "DESCENDING";
          t.minKnee = knee;
          t.depthHit = false;
          t.depthAnnounced = false;
          t.maxLean = lean;
          t.repStart = performance.now();
        }
        break;

      case "DESCENDING":
        setPhaseLabel("down");
        t.minKnee = Math.min(t.minKnee, knee);
        t.maxLean = Math.max(t.maxLean, lean);
        if (atDepth && !t.depthHit) {
          t.depthHit = true;
          setDepthFlash(true);
          setTimeout(() => setDepthFlash(false), 600);
        }
        if (t.depthHit && !t.depthAnnounced) {
          t.depthAnnounced = true;
          say("Up!", { force: true });   // the cue that matters mid-rep
        }
        if (knee > t.minKnee + ASCEND_DELTA) t.phase = "ASCENDING";
        break;

      case "ASCENDING":
        setPhaseLabel("up");
        t.maxLean = Math.max(t.maxLean, lean);
        // if they sink again before lockout, go back to tracking the bottom
        if (knee < t.minKnee) { t.minKnee = knee; t.phase = "DESCENDING"; break; }
        if (knee >= STAND_ANGLE) {
          const rep = {
            depth: t.depthHit,
            ms: Math.round(performance.now() - t.repStart),
            minKnee: Math.round(t.minKnee),
            maxLean: Math.round(t.maxLean),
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

  /* ---------- summary stats ---------- */
  const depthReps = reps.filter((r) => r.depth).length;
  const avgSec = reps.length
    ? (reps.reduce((a, r) => a + r.ms, 0) / reps.length / 1000).toFixed(1)
    : null;

  /* ---------- render ---------- */
  const mirrored = facing === "user";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>
            Squat coach{" "}
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: 1, color: "#0b0e13",
              background: T.warn, borderRadius: 6, padding: "2px 6px", verticalAlign: "middle",
            }}>BETA</span>
          </div>
          <div style={{ fontSize: 12, color: T.faint, marginTop: 4 }}>
            Side view · phone on tripod · whole body in frame. Video never leaves your phone.
          </div>
        </div>
        {(stage === "setup" || stage === "live") && (
          <button onClick={() => setSound((x) => !x)} style={ghostBtn}>
            {sound ? "🔊 Voice on" : "🔇 Voice off"}
          </button>
        )}
      </div>

      {stage === "idle" && (
        <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 13, color: T.faint, lineHeight: 1.6 }}>
            Set your phone on the tripod about 2–3 m to your <b style={{ color: T.text }}>side</b>, roughly hip height.
            I'll count reps, check depth (hip below knee), call "<b style={{ color: T.text }}>Up!</b>" when you hit it,
            and give you a set summary. Everything runs on your phone — nothing is uploaded.
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={btn(T.teal)} onClick={start}>Open camera</button>
            <button style={ghostBtn} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
              Camera: {facing === "user" ? "front" : "back"}
            </button>
          </div>
          {err && <div style={{ fontSize: 12, color: T.over }}>{err}</div>}
        </div>
      )}

      {stage === "loading" && (
        <div style={{ ...card, textAlign: "center", color: T.faint, fontSize: 13 }}>
          Loading camera and pose model… first time takes a few seconds.
        </div>
      )}

      {(stage === "setup" || stage === "live" || stage === "loading") && (
        <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: `1px solid ${T.line}`, background: "#000", display: stage === "loading" ? "none" : "block" }}>
          <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block", transform: mirrored ? "scaleX(-1)" : "none" }} />
          <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: mirrored ? "scaleX(-1)" : "none" }} />

          {/* rep counter */}
          {stage === "live" && (
            <div style={{ position: "absolute", top: 10, left: 12, textAlign: "left" }}>
              <div style={{ fontSize: 56, fontWeight: 900, color: "#fff", textShadow: "0 2px 10px rgba(0,0,0,0.8)", lineHeight: 1 }}>
                {reps.length}
              </div>
              <div style={{ fontSize: 12, color: "#cfd6e4", textShadow: "0 1px 6px rgba(0,0,0,0.8)" }}>
                {phaseLabel}
              </div>
            </div>
          )}

          {/* depth flash */}
          {depthFlash && (
            <div style={{
              position: "absolute", inset: 0, border: `6px solid ${T.good}`,
              borderRadius: 14, pointerEvents: "none",
            }} />
          )}

          {/* framing hint */}
          {hint && (
            <div style={{
              position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)",
              background: "rgba(15,17,21,0.85)", color: T.warn, fontSize: 12,
              padding: "6px 12px", borderRadius: 999, whiteSpace: "nowrap", maxWidth: "92%",
              overflow: "hidden", textOverflow: "ellipsis",
            }}>{hint}</div>
          )}
        </div>
      )}

      {stage === "setup" && (
        <div style={{ display: "flex", gap: 8 }}>
          <button style={{ ...btn(T.teal), flex: 1 }} onClick={beginSet}>Start set</button>
          <button style={ghostBtn} onClick={() => { stopCamera(); setStage("idle"); }}>Cancel</button>
        </div>
      )}

      {stage === "live" && (
        <button style={btn(T.over, "#1a0505")} onClick={endSet}>End set</button>
      )}

      {stage === "summary" && (
        <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Set summary</div>
          {reps.length === 0 ? (
            <div style={{ fontSize: 13, color: T.faint }}>
              No reps detected. Make sure I can see you from the side, head to ankles, and try again.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 18 }}>
                <Stat label="Reps" value={reps.length} />
                <Stat label="To depth" value={`${depthReps}/${reps.length}`} color={depthReps === reps.length ? T.good : T.warn} />
                <Stat label="Avg tempo" value={`${avgSec}s`} />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {reps.map((r, i) => (
                  <span key={i} style={{
                    fontSize: 11, padding: "4px 8px", borderRadius: 8,
                    border: `1px solid ${r.depth ? T.good : T.warn}`,
                    color: r.depth ? T.good : T.warn,
                  }}>
                    #{i + 1} · {(r.ms / 1000).toFixed(1)}s{r.depth ? "" : " · high"}
                  </span>
                ))}
              </div>
              {reps.some((r) => r.maxLean > 55) && (
                <div style={{ fontSize: 12, color: T.warn }}>
                  Noticeable forward lean on some reps — think "chest up" out of the hole.
                </div>
              )}
            </>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...btn(T.teal), flex: 1 }} onClick={start}>New set</button>
            <button style={ghostBtn} onClick={() => setStage("idle")}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || T.text }}>{value}</div>
      <div style={{ fontSize: 11, color: T.faint }}>{label}</div>
    </div>
  );
}
