// Vercel serverless function: send the reminders that are due.
//
// Called two ways:
//   - by the Supabase schedule in setup_reminders.sql, every 10 minutes, with CRON_SECRET;
//   - by a signed-in user with their own access token, to send themselves a test.
//
// Required env vars in Vercel:
//   VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  -> npx web-push generate-vapid-keys
//   CRON_SECRET                               -> any long random text; also goes in setup_reminders.sql
//   SUPABASE_SERVICE_ROLE_KEY                 -> already set for account deletion
//   (VITE_SUPABASE_URL is reused)
import { timingSafeEqual } from "node:crypto";
import webpush from "web-push";

const SITE = "https://fitcut-gules.vercel.app";
const WINDOW_MIN = 60;            // a reminder up to this late is still sent (missed runs), later ones are skipped
const RECENT_FOOD_MS = 3 * 3600e3;
// Subscriptions come from the browser, so only ever post to the real push services.
const PUSH_HOSTS = /(^|\.)(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const TEXT = {
  en: {
    test: ["FitCut reminders work", "You'll get them on this device at the times you chose."],
    weigh: ["Time to weigh in", "Step on the scale before breakfast and log it."],
    foodNone: ["Log your food", "Nothing is logged for today yet."],
    food: (n) => ["Anything to add?", `You have ${n} kcal logged today.`],
    workout: (names) => ["Workout today", `${names} is planned for today.`],
  },
  zh: {
    test: ["FitCut 提醒已开启", "会在你选择的时间发送到这台设备。"],
    weigh: ["该称体重了", "早餐前称一下体重，并记录下来。"],
    foodNone: ["记录饮食", "今天还没有饮食记录。"],
    food: (n) => ["还有要补记的吗？", `今天已记录 ${n} 千卡。`],
    workout: (names) => ["今天有训练", `今天的计划：${names}。`],
  },
};

// The date, minutes since midnight and weekday it is right now in a time zone.
export function localNow(now, tz) {
  let parts;
  const opts = { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" };
  try { parts = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: tz }).formatToParts(now); }
  catch { parts = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).formatToParts(now); }
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, minutes: +p.hour * 60 + +p.minute, weekday: new Date(date + "T12:00:00Z").getUTCDay() };
}
// Is "HH:MM" due now, and not sent yet today?
export function isDue(at, sentOn, local) {
  const m = /^(\d{1,2}):(\d{2})/.exec(at || "");
  if (!m || sentOn === local.date) return false;
  const late = local.minutes - (+m[1] * 60 + +m[2]);
  return late >= 0 && late < WINDOW_MIN;
}

/* One pass over everyone's reminders. db and send are passed in so this can be tested.
   db: { reminders(), claim(uid, sent, kind, date), weighed(uid, date), food(uid, date), routines(uid), subs(uid), drop(uid, endpoint) } */
export async function runReminders({ now, db, send }) {
  const out = { checked: 0, sent: 0, failed: 0 };
  for (const r of await db.reminders()) {
    out.checked++;
    try {
      const local = localNow(now, r.tz), T = TEXT[r.lang] || TEXT.en;
      let sent = r.sent || {};
      for (const [kind, at] of [["weigh", r.weigh_at], ["food", r.food_at], ["workout", r.workout_at]]) {
        if (!isDue(at, sent[kind], local)) continue;
        // only remind about something that isn't done
        let msg = null, tab = "";
        if (kind === "weigh" && !(await db.weighed(r.user_id, local.date))) { msg = T.weigh; tab = "weight"; }
        if (kind === "food") {
          const rows = await db.food(r.user_id, local.date);
          const recent = rows.some((x) => now - new Date(x.created_at) < RECENT_FOOD_MS);
          if (!rows.length) msg = T.foodNone;
          else if (!recent) msg = T.food(Math.round(rows.reduce((s, x) => s + x.kcal * x.qty, 0)));
          tab = "food";
        }
        if (kind === "workout") {
          const plan = (await db.routines(r.user_id)).filter((x) => (x.days || []).includes(local.weekday) && x.last_done !== local.date);
          if (plan.length) { msg = T.workout(plan.map((x) => x.name).join(r.lang === "zh" ? "、" : ", ")); tab = "exercise"; }
        }
        // Mark it before sending: if two runs overlap, only one of them gets to send.
        if (!(await db.claim(r.user_id, sent, kind, local.date))) continue;
        sent = { ...sent, [kind]: local.date };
        if (msg) await toDevices(r.user_id, { title: msg[0], body: msg[1], tag: "fitcut-" + kind, tab }, { db, send, out });
      }
    } catch (e) { out.failed++; console.error("reminder failed", String(e.message || e)); }   // one person's problem mustn't stop the rest
  }
  return out;
}
async function toDevices(uid, payload, { db, send, out }) {
  for (const s of await db.subs(uid)) {
    let host = "";
    try { const u = new URL(s.endpoint); host = u.protocol === "https:" ? u.hostname : ""; } catch {}
    if (!PUSH_HOSTS.test(host)) { await db.drop(uid, s.endpoint); continue; }
    try { await send({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload)); out.sent++; }
    catch (e) {
      out.failed++;
      if (e.statusCode === 404 || e.statusCode === 410) await db.drop(uid, s.endpoint);   // notifications were turned off there
    }
  }
}

const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

function restDb(url, service) {
  const call = async (path, init = {}) => {
    const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json", ...init.headers } });
    if (!r.ok) throw new Error(`db_${path.split("?")[0]}_${r.status}`);
    return r.status === 204 ? [] : r.json().catch(() => []);
  };
  const q = encodeURIComponent;
  return {
    reminders: () => call("reminders?select=*&or=(weigh_at.not.is.null,food_at.not.is.null,workout_at.not.is.null)"),
    claim: async (uid, sent, kind, date) => (await call(`reminders?user_id=eq.${uid}&or=(sent->>${kind}.is.null,sent->>${kind}.neq.${date})`,
      { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ sent: { ...sent, [kind]: date } }) })).length > 0,
    weighed: async (uid, date) => (await call(`weigh_ins?select=id&user_id=eq.${uid}&date=eq.${date}&limit=1`)).length > 0,
    food: (uid, date) => call(`food_log?select=kcal,qty,created_at&user_id=eq.${uid}&date=eq.${date}`),
    routines: (uid) => call(`routines?select=name,days,last_done&user_id=eq.${uid}&order=created_at`),
    subs: (uid) => call(`push_subs?select=endpoint,keys&user_id=eq.${uid}`),
    drop: (uid, endpoint) => call(`push_subs?user_id=eq.${uid}&endpoint=eq.${q(endpoint)}`, { method: "DELETE" }),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const env = process.env, url = env.VITE_SUPABASE_URL || env.SUPABASE_URL, service = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service || !env.VITE_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.CRON_SECRET) return res.status(503).json({ error: "not_configured" });
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1];
  if (!token) return res.status(401).json({ error: "no_token" });
  try {
    webpush.setVapidDetails(SITE, env.VITE_VAPID_PUBLIC_KEY.trim(), env.VAPID_PRIVATE_KEY.trim());
    const db = restDb(url, service), send = (sub, body) => webpush.sendNotification(sub, body, { TTL: 3600, timeout: 8000 });
    if (same(token, env.CRON_SECRET.trim())) return res.status(200).json(await runReminders({ now: new Date(), db, send }));

    // otherwise it must be a signed-in user asking for a test on their own devices
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, authorization: `Bearer ${token}` } });
    const user = who.ok ? await who.json() : null;
    if (!user?.id) return res.status(401).json({ error: "bad_token" });
    const out = { sent: 0, failed: 0 }, T = TEXT[req.body?.lang] || TEXT.en;
    await toDevices(user.id, { title: T.test[0], body: T.test[1], tag: "fitcut-test", tab: "" }, { db, send, out });
    return res.status(200).json(out);
  } catch (e) {
    console.error("send-reminders", String(e.message || e));
    return res.status(500).json({ error: "send_failed" });
  }
}
