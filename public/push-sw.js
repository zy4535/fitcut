// Loaded into the service worker (see vite.config.js): shows reminders and opens
// the right tab when one is tapped.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(d.title || "FitCut", { body: d.body || "", tag: d.tag || "fitcut", icon: "/icon-192.png", badge: "/icon-192.png", data: { tab: d.tab || "" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const tab = (e.notification.data && e.notification.data.tab) || "";
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open.length) { open[0].postMessage({ fitcutTab: tab }); return open[0].focus(); }
    return self.clients.openWindow("/" + (tab ? "?tab=" + tab : ""));
  })());
});
