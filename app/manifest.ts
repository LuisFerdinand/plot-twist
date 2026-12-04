import type { MetadataRoute } from "next";

const ICONS = "/assets/icon/Web";

/** Served at /manifest.webmanifest. Lets Android/desktop Chrome install Plot Twist with the brand icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plot Twist",
    short_name: "Plot Twist",
    description: "Good friends. Bad decisions. Unexpected twists. Anonymous party games for your group.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#100d1c",
    theme_color: "#100d1c",
    categories: ["games", "entertainment", "social"],
    icons: [
      { src: `${ICONS}/android-chrome-192x192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${ICONS}/android-chrome-512x512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${ICONS}/maskable-icon-512x512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
