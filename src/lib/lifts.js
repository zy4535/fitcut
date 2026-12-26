// lifts.js — the exercises FitCut knows by name.
// The six with a camera coach are stored by a short id ("squat"). Others are
// stored by their plain English name and translated when shown, the same way
// cardio activities are. Anything else the person types is kept as typed.
import { t } from "./i18n.js";

export const COACHED = ["squat", "deadlift", "bench", "clean", "pushup", "pullup"];
export const MORE_LIFTS = ["Overhead press", "Barbell row", "Romanian deadlift", "Hip thrust", "Lat pulldown", "Leg press", "Dumbbell press", "Dumbbell curl",
  "Incline press", "Front squat", "Lunge", "Leg curl", "Leg extension", "Calf raise", "Seated row", "Lateral raise", "Triceps pushdown", "Dip"];
// no plates on these by default
export const BODYWEIGHT_LIFTS = new Set(["pushup", "pullup"]);
// loaded on a barbell, so the lightest sensible weight is the empty bar
export const BARBELL_LIFTS = new Set(["squat", "deadlift", "bench", "clean", "Overhead press", "Barbell row", "Romanian deadlift", "Hip thrust", "Incline press", "Front squat"]);

const KEYS = {
  squat: "lift.squat.label", deadlift: "lift.deadlift.label", bench: "lift.bench.label",
  pushup: "lift.pushup.label", pullup: "lift.pullup.label", clean: "lift.clean.label",
  "Overhead press": "lifts.ohp", "Barbell row": "lifts.row", "Romanian deadlift": "lifts.rdl", "Hip thrust": "lifts.hipThrust",
  "Lat pulldown": "lifts.pulldown", "Leg press": "lifts.legPress", "Dumbbell press": "lifts.dbPress", "Dumbbell curl": "lifts.dbCurl",
  "Incline press": "lifts.incline", "Front squat": "lifts.frontSquat", Lunge: "lifts.lunge", "Leg curl": "lifts.legCurl", "Leg extension": "lifts.legExt",
  "Calf raise": "lifts.calf", "Seated row": "lifts.seatedRow", "Lateral raise": "lifts.lateral", "Triceps pushdown": "lifts.pushdown", Dip: "lifts.dip",
};
export const liftLabel = (lift) => (KEYS[lift] ? t(KEYS[lift]) : lift);
