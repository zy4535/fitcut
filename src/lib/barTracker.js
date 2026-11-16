// barTracker.js — plate tracking and power-clean rep logic.
// No camera, no DOM, no React: everything here works on plain numbers so it can
// be tested with simulated footage (see the project README, "Lift coach").
//
// Tracking. The user marks the plate's centre and edge. From that we learn the
// plate's "ring profile": its average brightness at each distance from the
// centre (bright bar end, hub, dark plate, rim). Each frame we look, near where
// the plate is heading, for the spot whose surroundings match that profile best.
//   - A ring profile looks the same however the plate is turned, so a plate
//     that spins on the bar or rolls between reps is still recognised.
//   - Matching uses normalised correlation, which ignores overall brightness
//     (the phone's auto-exposure shifts as the lifter moves).
//   - Only pixels inside the plate are compared, so the changing background
//     (floor, then the lifter's body) never enters into it.

export const PLATE_DIAMETER_M = 0.45;      // full-size bumper plates

const ACCEPT = 0.5;       // match score needed to believe a position
const SURE = 0.7;         // score needed before the profile is allowed to adapt
const REFRESH = 0.05;     // how fast the profile adapts when sure
const COAST_MS = 250;     // ride on predicted motion this long through blur
const LOST_MS = 700;      // then call the plate lost and widen the search
const VEL_WINDOW_MS = 140;
const FLAT_STD = 6;       // a plate centre with less contrast than this can't be followed
const MAX_SAMPLES = 520;

export function toGray(rgba, out) {
  const n = rgba.length >> 2;
  const g = out && out.length === n ? out : new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = rgba[j] * 0.3 + rgba[j + 1] * 0.59 + rgba[j + 2] * 0.11;
  return g;
}

export function createBar(W, H) {
  return {
    W, H, calStep: 0, center: null, radiusPx: 0, scale: 0,
    Rm: 0, prof: null, prof0: null, pts: null,
    pos: null, smooth: null, vx: 0, vy: 0,     // vy: pixels per second, up is positive
    hist: [], lastT: 0, lastGoodT: 0, lost: false, score: 0, path: [],
  };
}

// Average brightness on each ring around (cx, cy), out to radius Rm.
function ringProfile(frame, W, H, cx, cy, Rm) {
  const sum = new Float32Array(Rm + 1), cnt = new Float32Array(Rm + 1);
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let dy = -Rm; dy <= Rm; dy++) {
    const y = y0 + dy; if (y < 0 || y >= H) continue;
    for (let dx = -Rm; dx <= Rm; dx++) {
      const x = x0 + dx; if (x < 0 || x >= W) continue;
      const k = Math.round(Math.hypot(dx, dy)); if (k > Rm) continue;
      sum[k] += frame[y * W + x]; cnt[k]++;
    }
  }
  for (let k = 0; k <= Rm; k++) sum[k] = cnt[k] ? sum[k] / cnt[k] : (k ? sum[k - 1] : 0);
  return sum;
}

// The pixels we compare: a regular grid inside the plate, each tagged with its ring.
function samplePoints(Rm) {
  const sub = Math.max(1, Math.ceil((2 * Rm) / Math.sqrt(MAX_SAMPLES * 1.27)));
  const dx = [], dy = [], ring = [];
  for (let y = -Rm; y <= Rm; y += sub) for (let x = -Rm; x <= Rm; x += sub) {
    const k = Math.round(Math.hypot(x, y));
    if (k <= Rm) { dx.push(x); dy.push(y); ring.push(k); }
  }
  return { dx: Int16Array.from(dx), dy: Int16Array.from(dy), ring: Int16Array.from(ring), n: dx.length };
}

// Turn a ring profile into zero-mean values at the sample points.
function prep(prof, pts) {
  const v = new Float32Array(pts.n);
  let sum = 0;
  for (let i = 0; i < pts.n; i++) { v[i] = prof[pts.ring[i]]; sum += v[i]; }
  const mean = sum / pts.n;
  let sq = 0;
  for (let i = 0; i < pts.n; i++) { v[i] -= mean; sq += v[i] * v[i]; }
  return { v, norm: Math.sqrt(sq), std: Math.sqrt(sq / pts.n) };
}

// How well the picture around (cx, cy) matches the profile: 1 = perfectly, 0 = not at all.
function scoreAt(frame, W, pts, p, cx, cy) {
  const base = cy * W + cx, n = pts.n, dx = pts.dx, dy = pts.dy, v = p.v;
  let sum = 0, sq = 0, cross = 0;
  for (let i = 0; i < n; i++) {
    const f = frame[base + dy[i] * W + dx[i]];
    sum += f; sq += f * f; cross += f * v[i];
  }
  const varF = sq - (sum * sum) / n;
  if (varF < n * 4 || p.norm < 1e-3) return 0;      // featureless spot
  return cross / (Math.sqrt(varF) * p.norm);
}

function search(frame, bar, p, cx, cy, R, coarse) {
  const m = bar.Rm;
  const x0 = Math.max(m, Math.round(cx - R)), x1 = Math.min(bar.W - 1 - m, Math.round(cx + R));
  const y0 = Math.max(m, Math.round(cy - R)), y1 = Math.min(bar.H - 1 - m, Math.round(cy + R));
  let best = -2, bx = Math.max(x0, Math.min(x1, Math.round(cx))), by = Math.max(y0, Math.min(y1, Math.round(cy)));
  for (let y = y0; y <= y1; y += coarse) for (let x = x0; x <= x1; x += coarse) {
    const s = scoreAt(frame, bar.W, bar.pts, p, x, y);
    if (s > best) { best = s; bx = x; by = y; }
  }
  if (coarse > 1) {
    const fx = bx, fy = by;
    for (let y = Math.max(y0, fy - coarse + 1); y <= Math.min(y1, fy + coarse - 1); y++)
      for (let x = Math.max(x0, fx - coarse + 1); x <= Math.min(x1, fx + coarse - 1); x++) {
        const s = scoreAt(frame, bar.W, bar.pts, p, x, y);
        if (s > best) { best = s; bx = x; by = y; }
      }
  }
  return { score: best, x: bx, y: by };
}

/* Lock onto the plate. c = centre, e = a point on the plate's edge (track pixels).
   Returns "ok", "small" (dots too close together), "edge" (plate too close to the
   side of the picture) or "flat" (nothing to follow at the centre dot, e.g. a
   plain black area). A tap that is a few pixels off-centre is corrected. */
export function lockPlate(bar, frame, c, e, now = 0) {
  const r = Math.hypot(e.x - c.x, e.y - c.y);
  if (r < 6) return "small";
  const Rm = Math.max(6, Math.round(r * 0.92));       // stay inside the rim
  const inside = (q) => q.x >= Rm && q.y >= Rm && q.x <= bar.W - 1 - Rm && q.y <= bar.H - 1 - Rm;
  if (!inside(c)) return "edge";
  bar.Rm = Rm;
  bar.pts = samplePoints(Rm);
  // A plate looks the same all the way round only when viewed from its true
  // centre, so try the points near the tap and keep the most "round" one.
  // This forgives a tap that is a few pixels off.
  let cx = Math.round(c.x), cy = Math.round(c.y), best = -2;
  const roundness = (x, y) => scoreAt(frame, bar.W, bar.pts, prep(ringProfile(frame, bar.W, bar.H, x, y, Rm), bar.pts), x, y);
  const scan = (x0, y0, reach, step) => {
    for (let y = y0 - reach; y <= y0 + reach; y += step) for (let x = x0 - reach; x <= x0 + reach; x += step) {
      if (!inside({ x, y })) continue;
      const s = roundness(x, y);
      if (s > best) { best = s; cx = x; cy = y; }
    }
  };
  const coarse = r > 24 ? 2 : 1;
  scan(Math.round(c.x), Math.round(c.y), Math.max(3, Math.round(r * 0.3)), coarse);
  if (coarse > 1) scan(cx, cy, 1, 1);
  const prof = ringProfile(frame, bar.W, bar.H, cx, cy, Rm);
  if (prep(prof, bar.pts).std < FLAT_STD) { bar.pts = null; return "flat"; }
  bar.center = { x: cx, y: cy };
  bar.radiusPx = r;
  bar.scale = (PLATE_DIAMETER_M / 2) / r;            // metres per track pixel
  bar.prof = prof;
  bar.prof0 = new Float32Array(prof);                // untouched copy for recovery
  bar.pos = { x: cx, y: cy }; bar.smooth = { x: cx, y: cy };
  bar.vx = 0; bar.vy = 0; bar.hist = [{ x: cx, y: cy, t: now }];
  bar.lastT = now; bar.lastGoodT = now; bar.lost = false; bar.score = 1; bar.path = [];
  bar.calStep = 2;
  return "ok";
}

function updateVelocity(bar, now) {
  const h = bar.hist;
  while (h.length > 2 && now - h[0].t > VEL_WINDOW_MS) h.shift();
  if (h.length < 2) return;
  // least-squares slope over the recent positions: steadier than a two-point
  // difference, with far less lag than smoothing twice
  let st = 0, sx = 0, sy = 0;
  for (const q of h) { st += q.t; sx += q.x; sy += q.y; }
  const mt = st / h.length, mx = sx / h.length, my = sy / h.length;
  let stt = 0, stx = 0, sty = 0;
  for (const q of h) { const d = (q.t - mt) / 1000; stt += d * d; stx += d * (q.x - mx); sty += d * (q.y - my); }
  if (stt < 1e-6) return;
  bar.vx = stx / stt;
  bar.vy = -sty / stt;
}

/* Follow the plate into a new frame. `record` adds the position to bar.path
   (the trail drawn on screen and saved with each rep). */
export function trackPlate(bar, frame, now, record = false) {
  if (bar.calStep !== 2 || !bar.prof) return;
  const dt = Math.max(0, Math.min(0.2, (now - bar.lastT) / 1000));
  bar.lastT = now;
  const r = bar.radiusPx;
  let m;
  if (bar.lost) {
    // widen the net around where it was last seen, using the original profile,
    // and be strict: a wrong lock is worse than a late one
    const R = Math.min(Math.max(bar.W, bar.H), r * 2 + ((now - bar.lastGoodT) / 1000) * 250);
    m = search(frame, bar, prep(bar.prof0, bar.pts), bar.pos.x, bar.pos.y, R, 4);
    if (m.score < 0.62) { bar.score = m.score; return; }
    bar.prof.set(bar.prof0);
    bar.hist = []; bar.vx = 0; bar.vy = 0;
  } else {
    // look where the plate is going, not where it was
    const px = Math.max(0, Math.min(bar.W, bar.pos.x + bar.vx * dt));
    const py = Math.max(0, Math.min(bar.H, bar.pos.y - bar.vy * dt));
    const speed = Math.hypot(bar.vx, bar.vy);
    const R = Math.round(Math.max(14, r * 0.9) + speed * dt * 0.6);
    m = search(frame, bar, prep(bar.prof, bar.pts), px, py, R, 3);
    if (m.score < 0.6) {
      const m0 = search(frame, bar, prep(bar.prof0, bar.pts), px, py, Math.round(R * 1.6), 3);
      if (m0.score > m.score) { m = m0; if (m0.score >= 0.6) bar.prof.set(bar.prof0); }
    }
    if (m.score < ACCEPT) {
      bar.score = m.score;
      const since = now - bar.lastGoodT;
      if (since <= COAST_MS) {
        bar.pos = { x: px, y: py };
        bar.smooth = { x: bar.smooth.x * 0.5 + px * 0.5, y: bar.smooth.y * 0.5 + py * 0.5 };
        if (record && bar.path.length < 6000) bar.path.push({ x: bar.smooth.x / bar.W, y: bar.smooth.y / bar.H, t: now });
      } else if (since > LOST_MS) bar.lost = true;
      return;
    }
  }
  bar.lost = false; bar.score = m.score; bar.lastGoodT = now;
  bar.pos = { x: m.x, y: m.y };
  bar.smooth = bar.smooth && bar.hist.length
    ? { x: bar.smooth.x * 0.5 + m.x * 0.5, y: bar.smooth.y * 0.5 + m.y * 0.5 }
    : { x: m.x, y: m.y };
  bar.hist.push({ x: m.x, y: m.y, t: now });
  updateVelocity(bar, now);
  if (m.score >= SURE) {
    // slow refresh keeps up with lighting without sliding off the plate
    const fresh = ringProfile(frame, bar.W, bar.H, m.x, m.y, bar.Rm);
    for (let k = 0; k < bar.prof.length; k++) bar.prof[k] = bar.prof[k] * (1 - REFRESH) + fresh[k] * REFRESH;
  }
  if (record && bar.path.length < 6000) bar.path.push({ x: bar.smooth.x / bar.W, y: bar.smooth.y / bar.H, t: now });
}

/* ------------------------------------------------------------------ */
/*  Power clean: reps from the bar's height over time                  */
/* ------------------------------------------------------------------ */
// Heights are metres above where the bar rests on the floor.
export const CLEAN = {
  START_H: 0.09,      // rise above the bar's low point before a pull can start
  START_V: 0.15,      // m/s upward needed to call it a pull
  RACK_MIN_H: 0.75,   // a racked bar is at least this high (a deadlift lockout is ~0.6)
  RACK_KEEP: 0.75,    // ...and stays above this share of the height it peaked at
  RACK_HOLD_MS: 450,  // ...for this long. A bar that isn't racked falls away in ~0.25 s
  MISS_MIN_H: 0.7,    // lower peaks aren't judged (could be a deadlift to the hang)
  FLOOR_H: 0.12,      // back on the floor
  LOW_H: 0.3,         // "near the floor": safe to re-measure where the floor is
  STILL_MS: 500, STILL_M: 0.03,
};

export function createCleanState() {
  return { phase: "READY", floorY: null, lowY: null, buf: [], arm: [], reps: 0 };
}

/* Before the set: wait for the loaded bar to sit still (~1 second), which
   tells us where the floor is. A bar that is already clearly rising arms at once. */
export function cleanArmTick(st, bar, now) {
  const y = bar.smooth.y;
  st.arm.push({ y, t: now });
  while (st.arm.length && now - st.arm[0].t > 1300) st.arm.shift();
  let yMin = Infinity, yMax = -Infinity;
  for (const q of st.arm) { if (q.y < yMin) yMin = q.y; if (q.y > yMax) yMax = q.y; }
  const still = now - st.arm[0].t >= 1050 && yMax - yMin < Math.max(4, bar.radiusPx * 0.35);
  const risen = (yMax - y) * bar.scale > 0.3;
  if (!still && !risen) return false;
  st.floorY = still ? y : yMax;
  st.lowY = st.floorY;
  st.phase = "READY"; st.buf = []; st.arm = [];
  return true;
}

/* One frame of an armed set.
   pose (optional): { ankleX, hipX, hipRatio } in normalised image units.
   Returns { label, rep } — label is a translation key for the on-screen phase;
   rep is a finished rep (caught or missed) or null.

   READY  bar resting (floor or hang). A pull starts when it rises off its low point.
   PULL   bar travelling. Caught = it peaked at rack height and is still up there
          450 ms later. Missed = it peaked high but came back down without that.
   RACKED rep counted; waiting for the bar to leave the shoulders.            */
export function cleanTick(st, bar, pose, now) {
  const y = bar.smooth.y, xN = bar.smooth.x / bar.W;
  if (st.floorY == null) { st.floorY = y; st.lowY = y; }
  const scale = bar.scale;
  const vUp = bar.vy * scale;
  const vNoise = scale * 12;                        // ~12 px/s of tracker jitter
  const mPerNX = bar.W * scale;

  st.buf.push({ y, t: now });
  while (st.buf.length > 1 && now - st.buf[0].t > CLEAN.STILL_MS + 200) st.buf.shift();
  let bMin = Infinity, bMax = -Infinity;
  for (const q of st.buf) { if (q.y < bMin) bMin = q.y; if (q.y > bMax) bMax = q.y; }
  const still = now - st.buf[0].t >= CLEAN.STILL_MS && (bMax - bMin) * scale < Math.max(CLEAN.STILL_M, 3 * scale);

  let hM = (st.floorY - y) * scale;
  let rep = null;
  const finish = (caught) => {
    const raw = bar.path.slice(st.pathStart);
    const step = Math.max(1, Math.ceil(raw.length / 60));
    rep = {
      caught,
      peakV: +st.peakV.toFixed(2),
      peakH: +st.peakH.toFixed(2),
      pullMs: Math.max(0, Math.round((st.apexT ?? st.peakT) - st.repStart)),
      hipRatio: st.hipRatio == null ? null : +st.hipRatio.toFixed(2),
      jumpM: caught && st.catchAnkleX != null && st.startAnkleX != null ? +((st.catchAnkleX - st.startAnkleX) * mPerNX).toFixed(3) : 0,
      loopM: +(st.maxLoop * mPerNX).toFixed(3),
      path: raw.filter((_, i) => i % step === 0).map((q) => ({ x: +q.x.toFixed(3), y: +q.y.toFixed(3) })),
    };
    st.reps++;
  };
  const rest = () => { st.phase = "READY"; st.lowY = y; };

  switch (st.phase) {
    case "READY":
      if (y > st.lowY) st.lowY = y;
      // the bar rarely lands exactly where it started; re-measure the floor
      // whenever it is resting low
      if (still && Math.abs(hM) < CLEAN.LOW_H) { st.floorY = (bMin + bMax) / 2; st.lowY = st.floorY; hM = (st.floorY - y) * scale; }
      if ((st.lowY - y) * scale > CLEAN.START_H && vUp > Math.max(CLEAN.START_V, vNoise)) {
        st.phase = "PULL";
        st.repStart = now; st.peakT = now; st.apexT = null; st.line = null; st.aboveSince = null;
        st.peakV = vUp; st.peakH = hM;
        st.pathStart = Math.max(0, bar.path.length - 4);
        st.startAnkleX = pose ? pose.ankleX : null;
        st.catchAnkleX = null;
        st.hipRatio = pose ? pose.hipRatio : null;
        st.maxLoop = 0;
        return { label: "ph.pull", rep };
      }
      return { label: "ph.set", rep };

    case "PULL": {
      if (vUp > st.peakV) st.peakV = vUp;
      if (hM > st.peakH) { st.peakH = hM; st.peakT = now; }
      if (pose) st.maxLoop = Math.max(st.maxLoop, Math.abs(xN - pose.hipX));
      // the top of the pull: the bar has stopped rising, at rack height
      if (st.apexT == null && hM >= CLEAN.RACK_MIN_H && st.peakV >= 0.5 && vUp <= 0.1) {
        st.apexT = st.peakT;
        st.line = Math.max(CLEAN.RACK_MIN_H, CLEAN.RACK_KEEP * st.peakH);
      }
      if (st.apexT != null) {
        if (hM >= st.line) {
          if (st.aboveSince == null) st.aboveSince = st.apexT;
          if (now - st.aboveSince >= CLEAN.RACK_HOLD_MS) {
            st.catchAnkleX = pose ? pose.ankleX : null;
            finish(true);
            st.phase = "RACKED";
            return { label: "ph.racked", rep };
          }
        } else st.aboveSince = now;     // dipped under the line: the hold starts over
      }
      const line = st.line ?? CLEAN.RACK_MIN_H;
      const onFloor = (hM < CLEAN.FLOOR_H && now - st.repStart > 500) || (still && hM < CLEAN.LOW_H && now - st.repStart > 800);
      const parked = still && hM < line - 0.15 && now - st.repStart > 800;   // resting at the hang
      if (onFloor || parked) {
        if (st.peakH >= CLEAN.MISS_MIN_H) finish(false);
        rest();
        return { label: "ph.set", rep };
      }
      return { label: st.apexT != null && hM >= st.line ? "ph.catch" : "ph.pull", rep };
    }

    case "RACKED":
      if (hM < Math.max(CLEAN.LOW_H, st.line - 0.2)) rest();
      return { label: "ph.racked", rep };
  }
  return { label: "ph.set", rep };
}
