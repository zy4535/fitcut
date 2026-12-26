// push.js — turning notifications on and off for this device.
import { supabase } from "../supabaseClient.js";
import { savePushSub, deletePushSub } from "./db.js";
import { getLang } from "./prefsStore.js";

const KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY || "").trim();
export const pushConfigured = () => !!KEY;              // the keys were added in Vercel
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/* "ready" | "install" (iPhone: only works from the Home Screen) | "blocked" | "unsupported" */
export function pushSupport() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return isIos() ? "install" : "unsupported";
  return Notification.permission === "denied" ? "blocked" : "ready";
}
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
const reg = () => navigator.serviceWorker.getRegistration();

export async function deviceOn() {
  try { return !!(Notification.permission === "granted" && (await (await reg())?.pushManager.getSubscription())); } catch { return false; }
}
// Must be called from a tap. Throws "blocked" when the person says no.
export async function turnOn(uid) {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("blocked");
  const r = await reg();
  if (!r) throw new Error("no_worker");
  let sub = await r.pushManager.getSubscription();
  // made with an older key: replace it
  if (sub && sub.options?.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) !== String(bytes(KEY))) { await sub.unsubscribe(); sub = null; }
  sub ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) });
  const { endpoint, keys } = sub.toJSON();
  await savePushSub(uid, { endpoint, keys });
}
// Also used when signing out, so the next person on this device doesn't get these reminders.
export async function turnOff(uid) {
  const sub = await (await reg())?.pushManager?.getSubscription();
  if (!sub) return;
  await deletePushSub(uid, sub.endpoint).catch(() => {});
  await sub.unsubscribe();
}
export async function sendTest() {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/send-reminders", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ lang: getLang() }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.sent) throw new Error(out.error || "not_sent");
}
