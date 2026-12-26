// Vercel serverless function: permanently delete the calling user's account + data.
// Security model: the request must carry the user's own valid Supabase access token.
// We verify that token against Supabase Auth to learn WHO is calling, then use the
// server-side service-role key to remove their rows and their auth user. A user can
// therefore only ever delete themselves.
//
// Required env vars in Vercel (server-side, no VITE_ prefix on the service key!):
//   SUPABASE_SERVICE_ROLE_KEY  -> Supabase dashboard > Project Settings > API > service_role
//   (VITE_SUPABASE_URL is reused for the project URL; already set for the frontend)

const TABLES = ["food_log", "cardio_log", "weigh_ins", "lift_sets", "goal_sessions", "saved_meals", "water_log", "routines", "reminders", "push_subs", "profiles"];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return res.status(503).json({ error: "not_configured" });

  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "no_token" });

  try {
    // 1) Identify the caller from THEIR token (not ours) — proves who they are.
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, authorization: auth } });
    if (!who.ok) return res.status(401).json({ error: "bad_token" });
    const user = await who.json();
    if (!user?.id) return res.status(401).json({ error: "bad_token" });

    // 2) Delete their rows in every table.
    for (const t of TABLES) {
      const r = await fetch(`${url}/rest/v1/${t}?user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { apikey: service, authorization: `Bearer ${service}` },
      });
      if (!r.ok && r.status !== 404) throw new Error(`rows_${t}_${r.status}`);
    }

    // 3) Delete the auth account itself.
    const del = await fetch(`${url}/auth/v1/admin/users/${user.id}`, {
      method: "DELETE",
      headers: { apikey: service, authorization: `Bearer ${service}` },
    });
    if (!del.ok) throw new Error(`auth_${del.status}`);

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "delete_failed", detail: String(e.message || e) });
  }
}
