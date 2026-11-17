# FitCut

A personal cut/bulk calorie, macro, and cardio tracker. It's a **PWA** (installable web app) with a **Supabase** backend, so it installs on your iPhone and your Windows 11 PC and stays in sync under one login. Multiple people can use it, each with their own private data and their own cut/bulk goal.

- Frontend: React + Vite
- Backend: Supabase (Postgres + Auth + Row-Level Security)
- Food data: Open Food Facts (free, no API key)
- Cardio math: ACSM treadmill metabolic equations
- Calorie math: Mifflin–St Jeor (BMR/TDEE) with cut/bulk guardrails

---

## What you need installed

- **Node.js 18 or newer** — https://nodejs.org (the LTS installer covers Windows fine)
- A free **Supabase** account — https://supabase.com
- A **GitHub** account (for deploying) — https://github.com

Check Node is ready:

```bash
node -v
```

---

## Step 1 — Get the project running locally

From this folder:

```bash
npm install
```

Don't run it yet — it needs Supabase keys first (Step 3).

---

## Step 2 — Create your Supabase project + database

1. Go to https://supabase.com → **New project**. Pick a name and a database password (save it somewhere). Wait ~2 minutes for it to provision.
2. In the project, open **SQL Editor → New query**. Open the `schema.sql` file from this project, paste the whole thing in, and click **Run**. This creates the tables (`profiles`, `weigh_ins`, `food_log`, `cardio_log`, `goal_sessions`, `lift_sets`) and turns on Row-Level Security so each user only sees their own rows.
3. Open **Authentication → Providers** and make sure **Email** is enabled (it is by default).
   - For easy testing, you can turn **off** "Confirm email" under Authentication → Providers → Email, so new accounts work instantly without an email round-trip. Turn it back on later if you want.

---

## Step 3 — Connect the app to Supabase

1. In Supabase, open **Project Settings → API**. Copy the **Project URL** and the **anon public** key.
2. In this project, make a copy of `.env.example` named `.env`:

```bash
cp .env.example .env
```

3. Edit `.env` and paste your values:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

The anon key is safe to ship in a frontend — Row-Level Security is what protects the data, not key secrecy.

---

## Step 4 — Run it

```bash
npm run dev
```

Open the URL it prints (usually http://localhost:5173). Sign up with an email + password, then go to the **Goal** tab to set your stats. Log food, cardio, and weigh-ins. Everything saves to Supabase.

---

## Step 5 — Deploy so it's online (and installable on your phone)

A PWA needs an HTTPS URL to install. The easiest free path is Vercel:

1. Push this folder to a new GitHub repo:

```bash
git init
git add .
git commit -m "FitCut"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/fitcut.git
git push -u origin main
```

2. Go to https://vercel.com → **Add New → Project** → import the repo. Vercel auto-detects Vite (build command `npm run build`, output `dist`).
3. Before deploying, add the two environment variables in Vercel's **Environment Variables** section:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. You get a URL like `https://fitcut.vercel.app`.

(Cloudflare Pages and Netlify work the same way — build `npm run build`, output dir `dist`, same two env vars.)

---

## Step 6 — Install on your devices

- **iPhone:** open the URL in **Safari** → Share → **Add to Home Screen**.
- **Windows 11:** open the URL in **Edge** → the install icon in the address bar, or menu → **Apps → Install this site as an app**.

Sign in with the same account on both. Log something on your phone, switch to the PC, and it refreshes when the window regains focus — same data on both.

---

## How multiple users work

You don't do anything special. Each person who opens the URL signs up with their own email and gets their own `user_id`. Every row they create is stamped with it, and the Row-Level Security policies in `schema.sql` enforce that each user can only read/write their own rows. Your friend signs up, picks **Bulk** on the Goal tab, and gets surplus math; you stay on **Cut** — same app, same database, fully separate data.

---

## Project map

```
schema.sql                 SQL to run in Supabase (tables + RLS)
migration_*.sql            one-off SQL for projects created before a feature was added
.env.example               template for your Supabase keys
vite.config.js             Vite + PWA (manifest, service worker)
index.html
public/                    app icons
src/
  main.jsx                 entry point
  App.jsx                  session gate: Auth screen vs. Tracker
  supabaseClient.js        Supabase connection
  Tracker.jsx              app shell: loads data, holds state, tabs
  components/
    Auth.jsx               sign in / sign up
    Today.jsx              calorie gauge + macros + pace
    Food.jsx               Open Food Facts search + day log
    Cardio.jsx             treadmill (ACSM) + other cardio
    Exercise.jsx           Exercise tab: Cardio, Strength (camera lift coach), History
    History.jsx            everything logged in the Exercise tab, with delete
    LiftExtras.jsx         weight entry for a set + the "Next set" card
    Weight.jsx             weigh-in + trend chart
    Setup.jsx              goal: cut/bulk, stats, target date
    ui.jsx                 shared styled components + theme (colours, fonts, buttons)
  index.css                background glow, tab bar, animations
  lib/
    calc.js                BMR/TDEE, targets, ACSM, MET
    barTracker.js          power clean: follows the plate and counts reps (no camera code)
    progression.js         next-set suggestions for strength / muscle growth / endurance
    liftLog.js             strength sets: device copy + background sync with the account
    lifts.js               exercise names (coached lifts + common ones)
    sessions.js            goal sessions: start a new one, summaries, per-session export
    foods.js               Open Food Facts search + seed fallback
    db.js                  all Supabase reads/writes
    i18n.js                t("key") translation lookup, date formats
    units.js               lb/kg, in/cm, mph/km/h conversion for display
    prefsStore.js          current language + units (saved on the device)
    prefs.js               syncs that choice to the signed-in account
    display.js             shows stored log text in the reader's language/units
  locales/
    en.js                  every piece of English text, by key
    zh.js                  Simplified Chinese (same keys)
    legal.js               Privacy Policy + Terms text, both languages
```

---

## Ideas for next

- Edit/delete past days and navigate to previous dates (the logs currently show today).
- Barcode scanning with the browser's BarcodeDetector API.
- A "my foods" / favorites table so staples are one tap.
- Live realtime sync (Supabase channels) instead of refresh-on-focus.
- Weekly trend charts and a data export.

## Going public checklist

Before sharing FitCut beyond friends:

1. **Contact email** — edit `CONTACT_EMAIL` in `src/components/Legal.jsx` to a real address you check.
2. **Account deletion** — in Vercel env vars add `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API → `service_role`). Server-side only: **never** prefix it with `VITE_`. Without it, "Delete account" shows a not-configured message.
3. **Legal review** — the Privacy Policy and Terms in `Legal.jsx` are plain-language templates matched to how the app works; have a professional review them before a genuine public launch, especially for users outside the US.
4. **Supabase auth hardening** — in Supabase → Authentication, turn on email confirmation and set a strong minimum password length.
5. **Custom domain (optional)** — add one in Vercel → Domains; update Supabase Auth → URL configuration to match.
6. **Photo estimates** — remember free-tier Gemini may use submitted photos to improve Google's services; a paid key opts out. The privacy policy already discloses this.

## Language and units

Both switches are at the top of the **Goal** tab; the language switch is also on the sign-in screen.

- **Language** — English or Simplified Chinese. All app text lives in `src/locales/en.js` and `src/locales/zh.js` under matching keys; components call `t("some.key")`. To reword something, edit the string in both files. The Privacy Policy and Terms are in `src/locales/legal.js`; the Chinese version is a convenience translation and states that the English text governs.
- **Units** — Imperial (lb, in, mph) or Metric (kg, cm, km/h).
- **Nothing in the database changes.** Weights are always stored in pounds, heights in inches, treadmill speeds in mph, exactly as before. `src/lib/units.js` converts only when showing a value or reading one the user typed, so switching back and forth never alters saved data. The JSON export is in those stored units too.
- **Where the choice is saved** — on the device (`localStorage`) and on the user's Supabase account (auth user metadata: `language`, `units`), so it follows them to other devices. There is no table or migration for this.
- **First visit** — language follows the device (Chinese device → Chinese, otherwise English). Units follow the device region (US → imperial, elsewhere → metric). After that, whatever the user picks wins.
- **Not translated** — food names from USDA / Open Food Facts are English data, and food search works best with English terms. Text the user typed (custom names) is shown as typed.
- **Lift coach voice** — spoken cues use the phone's built-in voice for the chosen language. If the phone has no Chinese voice installed, cues may be silent or read oddly.

Adding a third language: copy `en.js` to `src/locales/<code>.js` and translate the values, add a block to `legal.js`, then register the code in `src/lib/i18n.js` (`DICT`, `LANG_OPTIONS`) and `src/lib/prefsStore.js` (`LANGS`).

## Goal sessions

A goal session is one stretch of working toward one goal: a start date and start weight, a goal weight and date, and (once it is over) an end date and end weight.

- **What you see** — the Weight tab, the "Saved goal" card and the Today progress track show the current session only, so "Start" is the weight you began this goal at, not the first weight you ever logged.
- **Starting a new one** — on the Goal tab, change the mode, goal weight or target date and tap Save. FitCut asks whether to start a new session or keep the current one and just update the goal (use that for fixing a typo). There is also a **Start a new session with this goal** button. You pick the start date; if you weighed in that day, that weigh-in is the start weight, otherwise the "current weight" in the form is used and logged as a weigh-in.
- **Editing the goal you're on** — "Edit goal" on the saved-goal card changes its start date, start weight, goal weight and target date in place, without starting a new session. If the start date moves, the previous session's end moves with it so the two stay back to back. Picking a start day that has a weigh-in fills in that weight.
- **Deleting it** — "Delete goal" asks first. Deleting leaves you with no goal: Today asks you to set one, and the calorie and protein targets stop until you save a new goal with the form (which starts a fresh session that day). If there is an earlier session you can instead go back to it, which reopens it as the goal in progress. Either way only the goal is removed; weigh-ins, food and exercise logs are kept.
- **Logs are never deleted.** Weigh-ins, food and cardio stay in their tables. A session only owns a date range; the old session is closed the day before the new one starts.
- **Export** — the Goal tab lists every session with an Export button. Each file (`fitcut-session-<start>_to_<end>.json`) holds that session's goal, weigh-ins, food and cardio. "Export my data" still gives everything, now including the session list.
- **Database** — one table, `goal_sessions`, protected by the same row-level security as the others. New projects get it from `schema.sql`. For an existing project, run `migration_add_goal_sessions.sql` once in Supabase → SQL Editor. It is safe to run twice.
- **Before the migration is run** the app works as it did before and the Goal tab shows a note saying sessions are not set up. On the first load after the migration, all existing history becomes one session in progress.
- **Code** — the rules live in `src/lib/sessions.js` (no database calls, easy to test); reads and writes are in `src/lib/db.js`; `Tracker.jsx` ties them together.

## Look and feel

- **Colours, fonts and shared pieces** — `src/components/ui.jsx`. `C` is the palette, `GRAD` the teal-to-mint gradient on primary buttons, and `Card`, `Stat`, `Toggle` and friends are the building blocks every screen uses. Change a colour there and it changes everywhere.
- **Background, tab bar and motion** — `src/index.css`. The soft glow behind the app follows the mode: teal for a cut, amber for a bulk (`html[data-mode]`, set in `Tracker.jsx`).
- **Fonts** — Space Grotesk for the wordmark and headings, Barlow Condensed for big numbers, Barlow Semi Condensed for small data. They load from Google Fonts in `index.html`; if that fails the app falls back to system fonts.
- **Motion** — the Today dial fills, numbers count up and the weight line draws in once per visit. People who turn on "reduce motion" on their phone get the finished state with no animation.

## Exercise tab: lift coach, history, next-set suggestions

**History** (Exercise → History) lists every cardio entry and strength set, newest first, in three tabs so it never gets long: **Today**, **Past week** (the 7 days before today) and **Earlier** (everything older, ten entries to a page with Newer / Older buttons). Each tab shows how many entries it holds, and the All / Cardio / Strength chips filter within it. The bin icon asks first ("Delete?") and deletes on the second tap. The two numbers are `WEEK_DAYS` and `PER_PAGE` at the top of `src/components/History.jsx`.

- Cardio comes from the account (`cardio_log`). Deleting a cardio entry from today also updates the Today screen.
- Strength sets are saved to the account too (`lift_sets`), so they are the same on every device. The app works from a copy on the device and syncs in the background (`src/lib/liftLog.js`): a set logged with no signal is kept on the phone and sent the next time the app can reach the account, and a delete made offline is retried the same way.
- **Database** — new projects get `lift_sets` from `schema.sql`. For an existing project, run `migration_add_lift_sets.sql` once in Supabase → SQL Editor (safe to run twice, and safe if an older `lift_sets` table exists). Until then sets stay on the device, History says so, and they are copied up automatically once the table exists. Sets saved on the device by earlier versions are picked up the same way.

**Log a set by hand** (top of History). Pick an exercise (the six coached lifts, a few common ones, or "Other…" with your own name), type the weight and reps, and the Next set advice appears as you type. "Save to history" keeps the set. Leave the weight empty for bodyweight exercises. The exercise list is in `src/lib/lifts.js`.

**Logging a set.** When a set ends, the summary has a "Weight on the bar" box (pre-filled with the last weight used for that lift) and a "Good reps" counter (pre-filled with the reps the coach judged complete). Both can be corrected, and the saved set updates as you type. Weights are stored in pounds like everywhere else. No video is ever saved to the account; only the numbers for each rep.

**Next set.** From weight × good reps, FitCut suggests what to load next for each goal:

| Goal | Rep range |
|---|---|
| Strength | 1–6 |
| Muscle growth | 8–12 |
| Endurance | 15+ |

The rules are in `src/lib/progression.js`:

- More reps than the range → heavier. The weight comes from an estimated one-rep max (Epley: weight × (1 + reps / 30)), capped at +15% per step.
- Inside the range → same weight, one more rep. At the top of the range → the smallest step up.
- One or two reps short → same weight, build up. Well short → lighter.
- Weights snap to what can be loaded: 5 lb steps (2.5 kg in metric). Barbell lifts never go below the empty bar (45 lb / 20 kg).
- Push-ups and pull-ups have no weight, so the advice is about reps or making the movement harder or easier.

Example: 135 lb × 13 gives +20 lb for strength, +10 lb for muscle growth, and the same weight for endurance.

**Power clean bar tracking** (`src/lib/barTracker.js`). You mark the plate's centre and edge; the tracker learns the plate's brightness at each distance from the centre and looks for that pattern each frame near where the plate is heading. Because the pattern is the same however the plate is turned, a spinning or rolled plate is still found.

- A rep is **caught** when the bar peaks at rack height (at least 0.75 m above where it rested) and is still up there 0.45 s later. A pull that reaches at least 0.7 m and comes back down without that is a **miss**. Lower lifts (a deadlift, standing up to the hang) are ignored.
- The floor position is re-measured whenever the bar rests, so putting it down in a different spot doesn't break the next rep.
- "Lock bar" refuses a spot it couldn't follow (dots too close, plate at the edge of the picture, or a blank area) and says what to change.
- Heights assume full-size 45 cm bumper plates. Smaller plates make every height read too large.

**Checks.** The tracker and the rep rules have no camera code in them, so they are tested with simulated footage: a textured plate moving over a cluttered background with blur, noise, brightness changes, uneven frame timing, a spinning plate, and someone walking in front. That is a simulation, not a gym; lighting, plate designs and camera angles in real use will differ, so treat the coach as beta.

