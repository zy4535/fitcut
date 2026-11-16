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
2. In the project, open **SQL Editor → New query**. Open the `schema.sql` file from this project, paste the whole thing in, and click **Run**. This creates the tables (`profiles`, `weigh_ins`, `food_log`, `cardio_log`, `goal_sessions`) and turns on Row-Level Security so each user only sees their own rows.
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
    Weight.jsx             weigh-in + trend chart
    Setup.jsx              goal: cut/bulk, stats, target date
    ui.jsx                 shared styled components + theme (colours, fonts, buttons)
  index.css                background glow, tab bar, animations
  lib/
    calc.js                BMR/TDEE, targets, ACSM, MET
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
- **Nothing is deleted.** Weigh-ins, food and cardio stay in their tables. A session only owns a date range; the old session is closed the day before the new one starts.
- **Export** — the Goal tab lists every session with an Export button. Each file (`fitcut-session-<start>_to_<end>.json`) holds that session's goal, weigh-ins, food and cardio. "Export my data" still gives everything, now including the session list.
- **Database** — one table, `goal_sessions`, protected by the same row-level security as the others. New projects get it from `schema.sql`. For an existing project, run `migration_add_goal_sessions.sql` once in Supabase → SQL Editor. It is safe to run twice.
- **Before the migration is run** the app works as it did before and the Goal tab shows a note saying sessions are not set up. On the first load after the migration, all existing history becomes one session in progress.
- **Code** — the rules live in `src/lib/sessions.js` (no database calls, easy to test); reads and writes are in `src/lib/db.js`; `Tracker.jsx` ties them together.

## Look and feel

- **Colours, fonts and shared pieces** — `src/components/ui.jsx`. `C` is the palette, `GRAD` the teal-to-mint gradient on primary buttons, and `Card`, `Stat`, `Toggle` and friends are the building blocks every screen uses. Change a colour there and it changes everywhere.
- **Background, tab bar and motion** — `src/index.css`. The soft glow behind the app follows the mode: teal for a cut, amber for a bulk (`html[data-mode]`, set in `Tracker.jsx`).
- **Fonts** — Space Grotesk for the wordmark and headings, Barlow Condensed for big numbers, Barlow Semi Condensed for small data. They load from Google Fonts in `index.html`; if that fails the app falls back to system fonts.
- **Motion** — the Today dial fills, numbers count up and the weight line draws in once per visit. People who turn on "reduce motion" on their phone get the finished state with no animation.
