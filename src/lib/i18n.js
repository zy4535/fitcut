// Translations. t("key", { param }) looks the key up in the current language
// and falls back to English, so a missing translation never shows a blank.
// To add a language: add src/locales/<code>.js, register it here and in
// prefsStore.js (LANGS), and add it to LANG_OPTIONS below.
import en from "../locales/en.js";
import zh from "../locales/zh.js";
import { getLang } from "./prefsStore.js";

const DICT = { en, zh };
export const LANG_OPTIONS = [["en", "English"], ["zh", "中文"]];

function fill(s, params) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (_m, k) => (params[k] != null ? String(params[k]) : ""));
}

export function t(key, params) {
  const s = DICT[getLang()]?.[key] ?? en[key];
  return s == null ? key : fill(s, params);
}

// Like t(), but for values that come from data (a stored activity name, a
// time-zone id): show the fallback when there is no translation for it.
export function tOr(key, fallback, params) {
  const s = DICT[getLang()]?.[key] ?? en[key];
  return s == null ? fallback : fill(s, params);
}

// Locale for dates. English keeps the device's own format (as before).
export function dateLocale() {
  if (getLang() === "zh") return "zh-CN";
  const nav = (typeof navigator !== "undefined" && navigator.language) || "";
  return /^en\b/i.test(nav) ? undefined : "en-US";
}
// Voice for the lift coach's spoken cues.
export const speechLang = () => (getLang() === "zh" ? "zh-CN" : "en-US");

// "Jul 2" / "7月2日" from a YYYY-MM-DD string (no time-zone shifting).
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shortDate(iso) {
  const [, m, d] = iso.split("-");
  return getLang() === "zh" ? `${+m}月${+d}日` : `${MONTHS_EN[+m - 1]} ${+d}`;
}
