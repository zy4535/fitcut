// Language, unit, budget and water-goal preferences: one tiny store, no React and no network, so the
// translation and unit helpers can read it from anywhere (and it's easy to test).
// Saved on this device in localStorage; lib/prefs.js also syncs it to the account.

export const LANGS = ["en", "zh"];
export const UNIT_SYSTEMS = ["imperial", "metric"];
const LS_LANG = "fitcut_lang", LS_UNITS = "fitcut_units", LS_MEASURED = "fitcut_measured", LS_WATER = "fitcut_water_goal";
export const WATER_DEFAULT = 2000;                       // ml
const waterOk = (ml) => Number.isFinite(ml) && ml >= 500 && ml <= 6000;

function lsGet(k) { try { return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null; } catch { return null; } }
function lsSet(k, v) { try { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); } catch {} }
const navLang = () => (typeof navigator !== "undefined" && navigator.language) || "en-US";

// First visit: follow the device. Chinese device -> Chinese; everything else -> English.
function deviceLang() { return /^zh\b/i.test(navLang()) ? "zh" : "en"; }
// First visit: pounds only where pounds are the norm (US, Liberia, Myanmar).
function deviceUnits() {
  try {
    const region = new Intl.Locale(navLang()).maximize().region;
    return ["US", "LR", "MM"].includes(region) ? "imperial" : "metric";
  } catch { return "imperial"; }
}

const storedLang = lsGet(LS_LANG), storedUnits = lsGet(LS_UNITS);
let state = {
  lang: LANGS.includes(storedLang) ? storedLang : deviceLang(),
  units: UNIT_SYSTEMS.includes(storedUnits) ? storedUnits : deviceUnits(),
  measured: lsGet(LS_MEASURED) === "1",              // budget from your own logs instead of the formula
  waterGoal: waterOk(+lsGet(LS_WATER)) ? +lsGet(LS_WATER) : WATER_DEFAULT,
};
let rev = 0;                       // bumps on every change (lets async syncs detect a newer local choice)
const listeners = new Set();

function applyDocLang() {
  if (typeof document !== "undefined") document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
}
applyDocLang();

function update(patch) {
  state = { ...state, ...patch };
  rev++;
  applyDocLang();
  listeners.forEach((fn) => fn());
}

export const getLang = () => state.lang;
export const getUnits = () => state.units;
export const getRev = () => rev;
export const getSnapshot = () => state;
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  lsSet(LS_LANG, lang);
  if (lang !== state.lang) update({ lang });
}
export function setUnits(units) {
  if (!UNIT_SYSTEMS.includes(units)) return;
  lsSet(LS_UNITS, units);
  if (units !== state.units) update({ units });
}
export function setMeasured(on) {
  lsSet(LS_MEASURED, on ? "1" : "0");
  if (!!on !== state.measured) update({ measured: !!on });
}
export function setWaterGoal(ml) {
  if (!waterOk(ml)) return;
  lsSet(LS_WATER, String(ml));
  if (ml !== state.waterGoal) update({ waterGoal: ml });
}
// True when the person picked a value on this device (vs. the device default).
export const hasStoredLang = () => LANGS.includes(lsGet(LS_LANG));
export const hasStoredUnits = () => UNIT_SYSTEMS.includes(lsGet(LS_UNITS));
