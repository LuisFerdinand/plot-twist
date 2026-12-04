import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk, Space_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const display = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], display: "swap" });
const body = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });
// Mono is only used for small labels and timers: not worth a render-blocking preload on mobile.
const mono = Space_Mono({ variable: "--font-space-mono", subsets: ["latin"], weight: ["400", "700"], display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: "Plot Twist — the party game for unexpected twists", template: "%s · Plot Twist" },
  description: "Good friends. Bad decisions. Unexpected twists. Create a private room, invite friends with a code, and play six anonymous party games together.",
  applicationName: "Plot Twist",
  openGraph: { title: "Plot Twist", description: "Good friends. Bad decisions. Unexpected twists.", images: ["/assets/brand/characters-hero.webp"] },
  // app/favicon.ico (multi-size) is emitted automatically; app/manifest.ts adds the PWA icons.
  icons: {
    icon: [
      { url: "/assets/icon/Web/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/assets/icon/Web/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/assets/icon/Web/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/assets/icon/Web/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/assets/icon/Web/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    // iOS fills transparency with black, so home-screen icons use the opaque iOS set.
    apple: [
      { url: "/assets/icon/AppIcon.appiconset/Icon-60@2x.png", sizes: "120x120", type: "image/png" },
      { url: "/assets/icon/AppIcon.appiconset/Icon-76@2x.png", sizes: "152x152", type: "image/png" },
      { url: "/assets/icon/AppIcon.appiconset/Icon-83.5@2x.png", sizes: "167x167", type: "image/png" },
      { url: "/assets/icon/AppIcon.appiconset/Icon-60@3x.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: { capable: true, title: "Plot Twist", statusBarStyle: "black" },
  other: {
    "msapplication-TileColor": "#100d1c",
    "msapplication-TileImage": "/assets/icon/Web/ms-icon-144x144.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#100d1c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:bg-action focus:px-4 focus:py-2 focus:font-bold focus:text-ink">
          Skip to content
        </a>
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-2xl !border-2 !border-black !bg-elevated !text-fg !font-sans !shadow-[4px_4px_0_0_#000]",
              title: "!font-display !font-bold",
            },
          }}
        />
      </body>
    </html>
  );
}
