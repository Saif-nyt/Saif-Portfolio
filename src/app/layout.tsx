import type { Metadata, Viewport } from "next";
import { Michroma, Plus_Jakarta_Sans, Sora } from "next/font/google";
import "./globals.css";
import "./living-ecosystem.css";
import "./entry.css";
import "./jungle-journey.css";
import "./world-selection.css";
import "./neon-world.css";
import { ScrollProgress } from "@/components/animations/ScrollProgress";
import { EntryExperience } from "@/components/entry/EntryExperience";
import { QuickEcosystem } from "@/components/environment/quick/QuickEcosystem";
import { AchievementToast } from "@/components/game/AchievementToast";
import { CursorWisp } from "@/components/game/CursorWisp";
import { SparkBurst } from "@/components/game/SparkBurst";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { WhatsAppWidget } from "@/components/layout/WhatsAppWidget";
import { AssetCache } from "@/components/system/AssetCache";
import { WorldBoot } from "@/components/system/WorldBoot";
import { getCachedSettings } from "@/server/content-cache";
import { SITE, SITE_URL } from "@/lib/site";

/**
 * Type system.
 *
 * Sora        — display: headings, hero, brand voice.
 * Plus Jakarta— interface: body copy, nav, buttons, forms.
 * Michroma   — technical accents only: eyebrows and small metadata labels.
 *               Geometric and wide, so it never carries running text.
 */
const display = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const tech = Michroma({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-michroma",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE.name} — ${SITE.role}`,
    template: `%s — ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    "full-stack web developer",
    "WordPress developer",
    "Shopify developer",
    "Next.js developer",
    "Meta Ads",
    "Facebook Conversion API",
    "conversion tracking",
    "GA4",
    "e-commerce development",
    "digital growth specialist",
  ],
  authors: [{ name: SITE.name, url: SITE_URL }],
  creator: SITE.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE.name,
    title: `${SITE.name} — ${SITE.role}`,
    description: SITE.description,
    locale: "en_GB",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.role}`,
    description: SITE.description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#07110F" },
    { media: "(prefers-color-scheme: light)", color: "#F4F3EC" },
  ],
  width: "device-width",
  initialScale: 1,
};

const themeInitScript = `(function(){try{var s=window.localStorage.getItem("theme");var t=(s==="dark"||s==="light")?s:(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

const modeInitScript = `(function(){try{var raw=window.localStorage.getItem("nebula:mode");var mode=raw?JSON.parse(raw):null;document.documentElement.dataset.mode=(mode==="quick"||mode==="immersive")?mode:"new";if(mode==="quick"&&location.pathname.indexOf("/admin")!==0){var mobile=window.matchMedia("(max-width: 767px)").matches;var home=location.pathname==="/"||location.pathname==="";var theme=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";var root=document.documentElement;root.dataset.quickEcosystem="on";if(home){root.dataset.jungleJourney="on";}if(!home&&theme!=="light"){var link=document.createElement("link");link.rel="preload";link.as="image";link.type="image/avif";link.setAttribute("fetchpriority","high");link.href=mobile?"/environment/quick/rainforest-mobile.avif":"/environment/quick/rainforest-desktop.avif";document.head.appendChild(link);}}}catch(e){document.documentElement.dataset.mode="new";}})();`;

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE.name,
  jobTitle: SITE.role,
  email: `mailto:${SITE.email}`,
  telephone: SITE.phone,
  url: SITE_URL,
  sameAs: [SITE.github],
  description: SITE.description,
  knowsAbout: [
    "Web development",
    "Next.js",
    "React",
    "WordPress",
    "Shopify",
    "Meta Ads",
    "Facebook Conversion API",
    "Server-side tracking",
    "GA4",
    "Conversion tracking",
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { avatar } = await getCachedSettings();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      data-mode="new"
      className={`${display.variable} ${sans.variable} ${tech.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: modeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
      </head>
      <body className="flex min-h-dvh flex-col">
        <EntryExperience />
        <div id="world-boot" className="world-boot" role="status" aria-live="polite">
          <div className="world-boot-inner">
            <span className="world-boot-mark" aria-hidden="true" />
            <p className="world-boot-word">NEBULA</p>
            <p className="world-boot-status">Entering the world</p>
            <span className="world-boot-line" aria-hidden="true" />
          </div>
        </div>
        <noscript>
          <style>{`#world-boot { display: none !important; }`}</style>
        </noscript>
        <QuickEcosystem />
        <WorldBoot />
        <AssetCache />
        <ScrollProgress />
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Navbar avatar={avatar} />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <Footer />
        <WhatsAppWidget />
        <SparkBurst />
        <CursorWisp />
        <AchievementToast />
      </body>
    </html>
  );
}
