// Unit conversion at the screen's edge.
// The database always holds pounds, inches and mph (unchanged from before), so
// nothing stored ever needs converting and switching units loses nothing.
//   *Out(x): stored value  -> number to show in the person's units
//   *In(x):  number typed in the person's units -> value to store
import { getUnits } from "./prefsStore.js";
import { t } from "./i18n.js";

export const LB_PER_KG = 2.2046226218;
export const CM_PER_IN = 2.54;
export const KM_PER_MI = 1.609344;

export const isMetric = () => getUnits() === "metric";
const rN = (n, d) => { const p = 10 ** d; return Math.round(n * p) / p; };

// body weight (and weight differences)
export const wOut = (lb, d = 1) => (lb == null ? null : rN(isMetric() ? lb / LB_PER_KG : lb, d));
export const wIn = (v) => (isMetric() ? v * LB_PER_KG : v);
export const wUnit = () => t(isMetric() ? "u.kg" : "u.lb");

// height
export const hOut = (inch, d = 1) => (inch == null ? null : rN(isMetric() ? inch * CM_PER_IN : inch, d));
export const hIn = (v) => (isMetric() ? v / CM_PER_IN : v);
export const hUnit = () => t(isMetric() ? "u.cm" : "u.in");

// treadmill speed
export const spOut = (mph, d = 1) => (mph == null ? null : rN(isMetric() ? mph * KM_PER_MI : mph, d));
export const spIn = (v) => (isMetric() ? v / KM_PER_MI : v);
export const spUnit = () => t(isMetric() ? "u.kmh" : "u.mph");

// weekly pace: lb/wk to 1 decimal, kg/wk to 2 (0.68 kg/wk reads better than 0.7)
export const paceOut = (lbPerWk) => (lbPerWk == null ? null : isMetric() ? rN(lbPerWk / LB_PER_KG, 2) : rN(lbPerWk, 1));
export const paceUnit = () => `${wUnit()}${t("u.perWeek")}`;
