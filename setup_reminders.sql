-- Reminders only. Run once in Supabase (SQL Editor) AFTER adding the keys in Vercel
-- (README, "Reminders"). First replace PASTE_YOUR_CRON_SECRET with the same value
-- you gave CRON_SECRET in Vercel. If your site isn't fitcut-gules.vercel.app, change that too.
-- Every 10 minutes this asks FitCut to send any reminders that are due.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('fitcut-reminders', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://fitcut-gules.vercel.app/api/send-reminders',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer PASTE_YOUR_CRON_SECRET"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

-- To stop reminders for everyone:  select cron.unschedule('fitcut-reminders');
-- To see the last runs' answers:   select created, status_code, content from net._http_response order by created desc limit 5;
