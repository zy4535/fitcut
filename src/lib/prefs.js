// React + account glue for the language/unit preferences.
// The choice is stored on the user's Supabase account (auth user metadata), so
// it follows them to other devices and needs no database table or migration.
import { useSyncExternalStore } from "react";
import { supabase, supabaseReady } from "../supabaseClient.js";
import { subscribe, getSnapshot, setLang, setUnits, setMeasured, setWaterGoal, getLang, getUnits, getRev, hasStoredLang, hasStoredUnits } from "./prefsStore.js";

// Call in a component so it re-renders when the language or units change.
export function usePrefs() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function applyFrom(user) {
  const md = user?.user_metadata || {};
  if (md.language) setLang(md.language);
  if (md.units) setUnits(md.units);
  if (md.measured != null) setMeasured(md.measured);
  if (md.waterGoal) setWaterGoal(+md.waterGoal);
  return md;
}

// On sign-in: use the account's saved choice (cached copy first, then a fresh
// one from the server in case it was changed on another device).
export async function syncPrefsFromAccount(cachedUser) {
  applyFrom(cachedUser);
  if (!supabaseReady) return;
  const rev = getRev();
  try {
    const { data } = await supabase.auth.getUser();
    if (!data?.user) return;
    if (getRev() !== rev) return;             // the person changed something meanwhile — theirs wins
    const md = applyFrom(data.user);
    // Account has no choice saved yet but this device does (picked on the
    // sign-in screen, say): save it so other devices pick it up.
    const missing = {};
    if (!md.language && hasStoredLang()) missing.language = getLang();
    if (!md.units && hasStoredUnits()) missing.units = getUnits();
    if (Object.keys(missing).length) await supabase.auth.updateUser({ data: missing });
  } catch {}
}

// The person changed a preference: apply now, save to the account in the background.
export function choosePref(key, value) {
  ({ language: setLang, units: setUnits, measured: setMeasured, waterGoal: setWaterGoal })[key](value);
  if (!supabaseReady) return;
  supabase.auth.getSession()
    .then(({ data }) => { if (data?.session) return supabase.auth.updateUser({ data: { [key]: value } }); })
    .catch(() => {});
}

// What to store on a brand-new account at sign-up.
export const currentPrefs = () => ({ language: getLang(), units: getUnits() });
