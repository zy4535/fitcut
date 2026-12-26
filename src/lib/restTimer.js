// restTimer.js — the rest countdown between sets.
// It stores the time the rest ends rather than counting ticks, so it stays right
// when the phone sleeps, the tab changes or the app reloads.
import { useSyncExternalStore } from "react";
import { speak } from "./voice.js";
import { t } from "./i18n.js";

export const REST_CHOICES = [0, 60, 90, 120, 180, 300];      // seconds; 0 = off
const LS_SEC = "fitcut_rest_sec", LS_END = "fitcut_rest_end";
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, String(v)); } catch {} };
const SHOW_DONE = 8000;      // how long "Rest over" stays up
const LATE = 5000;           // no beep if we only find out later than this (phone was asleep)

let state = { sec: REST_CHOICES.includes(+get(LS_SEC)) && get(LS_SEC) != null ? +get(LS_SEC) : 120, end: +get(LS_END) || 0, total: 0, left: 0, phase: "off" };
let timer = null, audio = null, wake = null;
const subs = new Set();
const set = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

function tick() {
  const now = Date.now(), ms = state.end - now;
  if (!state.end) { clearInterval(timer); timer = null; return; }
  if (ms > 0) { set({ phase: "run", left: Math.ceil(ms / 1000) }); return; }
  if (state.phase === "run" || state.phase === "off") {
    if (-ms > SHOW_DONE && -ms > LATE) { stopRest(); return; }
    set({ phase: "done", left: 0 }); keepAwake(false);
    if (-ms < LATE) announce();
  }
  if (-ms > SHOW_DONE) stopRest();
}
function run() { if (!timer) timer = setInterval(tick, 250); tick(); }
if (state.end) run();                                        // picked up after a reload

// Phones pause web apps when the screen locks, so hold the screen on while
// resting. Browsers drop the hold when the app is hidden; take it again on return.
async function keepAwake(on) {
  try {
    if (!on) { const w = wake; wake = null; await w?.release(); return; }
    if (wake || document.visibilityState !== "visible" || !navigator.wakeLock) return;
    const w = await navigator.wakeLock.request("screen");
    if (state.phase !== "run") { w.release(); return; }        // ended while we were asking
    wake = w; w.addEventListener("release", () => { if (wake === w) wake = null; });
  } catch {}
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (state.phase === "run") { tick(); keepAwake(true); } });

function announce() {
  try { navigator.vibrate?.([200, 100, 200]); } catch {}
  try {
    if (audio) for (const [at, hz] of [[0, 880], [0.18, 1175]]) {
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + at;
      o.frequency.value = hz; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      o.start(t0); o.stop(t0 + 0.18);
    }
  } catch {}
  speak(t("rest.over"));
}

// Call from a tap: phones only allow sound that a tap has unlocked.
export function startRest(sec = state.sec) {
  if (!(sec > 0)) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch {}
  const end = Date.now() + sec * 1000;
  put(LS_END, end);
  set({ end, total: sec, phase: "run", left: sec });
  run(); keepAwake(true);
}
export function addRest(sec) {
  const end = Math.max(Date.now(), state.end) + sec * 1000;
  put(LS_END, end);
  set({ end, total: state.total + sec, phase: "run" });
  run(); keepAwake(true);
}
export function stopRest() {
  put(LS_END, null);
  clearInterval(timer); timer = null;
  set({ end: 0, total: 0, left: 0, phase: "off" });
  keepAwake(false);
}
// The rest used after every set. Choosing one restarts a running countdown with it.
export function chooseRest(sec) {
  put(LS_SEC, sec);
  set({ sec });
  if (sec === 0) stopRest(); else startRest(sec);
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useRest = () => useSyncExternalStore(subscribe, () => state, () => state);
export const restState = () => state;
