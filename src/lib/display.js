// Showing stored text in the person's language/units.
// Logged rows keep the same plain-English wording they always had ("entry",
// "3.5 mph · 4% · 30 min", "Treadmill"), so old and new rows look alike in the
// database and re-logging a recent food still matches. These helpers translate
// the pieces the app itself wrote; anything else (USDA names, text the person
// typed) is shown exactly as stored.
import { t } from "./i18n.js";
import { isMetric, spOut, spUnit } from "./units.js";

const BUILTIN_PORTIONS = {
  "1 large egg": "food.p.largeEgg", "1 medium egg": "food.p.mediumEgg",
  "1 jumbo egg": "food.p.jumboEgg", "1 large egg white": "food.p.largeEggWhite",
};

export function showUnit(unit) {
  if (!unit) return "";
  if (unit === "entry") return t("food.unit.entry");
  if (unit === "photo estimate") return t("food.unit.photo");
  let m = unit.match(/^([\d.]+) g$/);
  if (m) return `${m[1]} ${t("u.g")}`;
  m = unit.match(/^serving \(([\d.]+) g\)$/);
  if (m) return t("food.unit.serving", { g: m[1] });
  return BUILTIN_PORTIONS[unit] ? t(BUILTIN_PORTIONS[unit]) : unit;
}

export function showFoodName(name) {
  return name === "Quick add" ? t("food.quickBtn") : name;
}

export const CARDIO_KEYS = {
  Treadmill: "treadmill", "Cycling (stationary)": "cycling", Elliptical: "elliptical",
  "Walking (outdoor)": "walking", Rowing: "rowing", "Stair climber": "stairs", Other: "other",
};
export function showCardioActivity(name) {
  return CARDIO_KEYS[name] ? t("cardio.act." + CARDIO_KEYS[name]) : name;
}
export function showCardioDetail(detail) {
  if (!detail) return "";
  let m = detail.match(/^([\d.]+) mph · ([\d.]+)% · ([\d.]+) min$/);
  if (m) return `${isMetric() ? spOut(+m[1]) : m[1]} ${spUnit()} · ${m[2]}% · ${m[3]} ${t("u.min")}`;
  m = detail.match(/^([\d.]+) min$/);
  if (m) return `${m[1]} ${t("u.min")}`;
  return detail;
}
