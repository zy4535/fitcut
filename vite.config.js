import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        skipWaiting: true,        // new deploy takes over immediately
        clientsClaim: true,       // ...including tabs that are already open
        cleanupOutdatedCaches: true,
      },
      includeAssets: ["apple-touch-icon.png", "favicon.ico"],
      manifest: {
        name: "FitCut",
        short_name: "FitCut",
        description: "Personal cut/bulk calorie & macro tracker",
        theme_color: "#10151B",
        background_color: "#10151B",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      }
    })
  ]
});
