import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/config";

// Lets people add the site to their phone's home screen, where it opens
// full-screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description:
      "An online market where every seller has a store. Find a store, chat with the seller and buy.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#faf9f6",
    theme_color: "#ffffff",
    lang: "en-NG",
    categories: ["shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Search", url: "/search" },
      { name: "Chats", url: "/messages" },
      { name: "Orders", url: "/orders" },
    ],
  };
}
