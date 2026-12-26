// voice.js — everything FitCut says out loud (lift coach cues, "rest over").
//
// Setting the language on an utterance is only a hint: phones that don't match
// it keep their default voice, which then reads Chinese text in an English
// voice (or stays silent). So for Chinese we look through the installed voices
// and choose a Mandarin one ourselves, and can say so when there isn't one.
import { useSyncExternalStore } from "react";
import { speechLang } from "./i18n.js";

const LS = "fitcut_voice";
const read = () => { try { return localStorage.getItem(LS) !== "off"; } catch { return true; } };
let on = read();
let voices = [];
let snap = 0;
const subs = new Set();
const changed = () => { snap++; subs.forEach((f) => f()); };
const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

function refresh() {
  try { voices = synth()?.getVoices?.() || []; } catch { voices = []; }
  changed();
}
// The list arrives late in most browsers, so listen for it as well as asking.
if (synth()) {
  refresh();
  try { synth().addEventListener?.("voiceschanged", refresh); } catch {}
}

export const voiceOn = () => on;
export function setVoiceOn(v) {
  on = !!v;
  try { localStorage.setItem(LS, on ? "on" : "off"); } catch {}
  if (!on) try { synth()?.cancel(); } catch {}
  changed();
}

const norm = (lang) => String(lang || "").replace(/_/g, "-").toLowerCase();
// How well a voice suits Mandarin: higher is better, 0 = not Chinese at all.
function mandarinRank(v) {
  const l = norm(v.lang);
  if (/^(yue|zh-hk|zh-mo|zh-yue)/.test(l)) return 1;                 // Cantonese: only if there is nothing else
  if (/^(zh-tw|zh-hant|cmn-hant)/.test(l)) return 2;                 // Mandarin, Taiwan accent
  if (/^(zh|cmn)/.test(l)) return 3;                                 // zh-CN, zh-Hans, cmn-Hans-CN, zh-SG, zh
  return 0;
}
/* The voice to use for a language, or null to leave it to the phone.
   English is left to the phone, as before. */
export function pickVoice(list, lang) {
  if (!/^zh/.test(norm(lang))) return null;
  const score = (v) => mandarinRank(v) * 100
    + (/ting-?ting|xiaoxiao|huihui|google|普通话/i.test(v.name || "") ? 10 : 0)   // full voices, ahead of novelty ones
    + (v.localService ? 4 : 0)                                                     // works with no signal in the gym
    + (v.default ? 2 : 0);
  let best = null;
  for (const v of list || []) if (mandarinRank(v) && (!best || score(v) > score(best))) best = v;
  return best;
}
/* "ok" | "missing" (voices are listed and none fits) | "unknown" (list not
   available — some browsers never give one) | "none" (no speech at all) */
export function voiceStatus() {
  if (!synth()) return "none";
  if (!voices.length) return "unknown";
  if (!/^zh/.test(norm(speechLang()))) return "ok";
  return pickVoice(voices, speechLang()) ? "ok" : "missing";
}

export function speak(text) {
  const s = synth();
  if (!on || !s || !text) return;
  try {
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang();
    const v = pickVoice(voices.length ? voices : s.getVoices?.() || [], u.lang);
    if (v) { u.voice = v; u.lang = v.lang.replace(/_/g, "-"); }
    u.rate = 1.12;
    s.speak(u);
  } catch {}
}

const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export function useVoice() {
  useSyncExternalStore(subscribe, () => snap, () => snap);
  return { on, status: voiceStatus() };
}
