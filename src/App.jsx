import React, { useEffect, useState } from "react";
import { supabase, supabaseReady } from "./supabaseClient.js";
import Auth from "./components/Auth.jsx";
import Tracker from "./Tracker.jsx";
import { Splash, ConfigNotice } from "./components/ui.jsx";
import { usePrefs, syncPrefsFromAccount } from "./lib/prefs.js";

export default function App() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  usePrefs();                               // re-render the whole app when language or units change

  useEffect(() => {
    if (!supabaseReady) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Signed in: pick up the language/units saved on the account.
  const userId = session?.user?.id;
  useEffect(() => { if (userId) syncPrefsFromAccount(session.user); }, [userId]);

  if (!supabaseReady) return <ConfigNotice />;
  if (!ready) return <Splash />;
  if (!session) return <Auth />;
  return <Tracker session={session} />;
}
