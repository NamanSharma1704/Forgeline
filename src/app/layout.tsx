import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Barlow, Chakra_Petch, JetBrains_Mono } from 'next/font/google';
import { ServiceWorkerManager } from '@/components/ServiceWorkerManager';
import { ActionDock } from '@/components/shell/ActionDock';
import { BottomBar } from '@/components/shell/BottomBar';
import { OrbiterBar } from '@/components/shell/OrbiterBar';
import { SearchOverlay } from '@/components/shell/SearchOverlay';
import { THEME_SCRIPT } from '@/components/theme';
import { COPYRIGHT_YEAR, SITE_URL, shareMetadata } from '@/data/site';
import { allWeapons, weaponIndex } from '@/data/weapons';
import { day } from '@/format/date';
import './globals.css';

// Self-hosted at build time by next/font, so no request leaves for a font service at runtime.
// Three roles (docs/design-plan.md, section 3): body, display, telemetry.
const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-barlow',
  display: 'swap',
});

// Display: its letters have cut corners, the same chamfer as the panels.
const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-chakra',
  display: 'swap',
});

// Telemetry: small data tags only (MR, copies, hours). Not preloaded, so it never holds up the
// first paint; on a slow first visit the tags keep the fallback monospace.
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-jetbrains',
  // Design plan 10.4: optional, so a slow connection keeps the fallback rather than reflowing.
  display: 'optional',
  preload: false,
  // The generated fallback is metric-matched Arial, which turns telemetry into a sans on a first
  // visit. A real monospace keeps the figures aligned until the font is cached.
  adjustFontFallback: false,
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
});

export const metadata: Metadata = {
  // Share cards need absolute URLs; this turns /og-image.png and each page's path into them.
  metadataBase: SITE_URL,
  title: {
    default: 'Forgeline',
    template: '%s | Forgeline',
  },
  description:
    'See what every Warframe weapon becomes before you sell it: what it builds, how many copies the recipe needs, and whether you can let it go.',
  applicationName: 'Forgeline',
  appleWebApp: { title: 'Forgeline', statusBarStyle: 'black' },
  // The home page's card. Pages with their own title pass their own (src/data/site.ts).
  ...shareMetadata({
    title: 'Forgeline: Can I sell this Warframe weapon?',
    description:
      'Instant Warframe sell-check verdicts, ingredient chains, slot sweeps, and staged Foundry build plans.',
    path: '/',
  }),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Lets env(safe-area-inset-*) report the notch and home bar; without it they read 0.
  viewportFit: 'cover',
  // The dark ground. ThemeToggle puts the light one ahead of it.
  themeColor: '#090b0e',
};

/**
 * The status strip (design plan 4.5): one low line, like the game's menu bar. The site's copyright,
 * the data version, the fan-made notice as readable text, and About, which carries the full
 * attribution.
 */
function StatusStrip() {
  return (
    <footer className="status-strip">
      <div className="container status-strip__inner">
        <span>&copy; {COPYRIGHT_YEAR} Forgeline</span>
        <span>
          Data <code>@wfcd/items</code> {weaponIndex.sourceVersion},{' '}
          <time dateTime={weaponIndex.generatedAt}>{day(weaponIndex.generatedAt)}</time>
        </span>
        <span>Fan-made, not affiliated with Digital Extremes</span>
        <Link href="/about/">About</Link>
      </div>
    </footer>
  );
}

/** The faint chart behind every screen (immersion plan 4): rings, dotted rings and spokes. */
function Backdrop() {
  return (
    <svg className="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <path d="M1040 430a90 90 0 1 0 180 0a90 90 0 1 0 -180 0 M850 430a280 280 0 1 0 560 0a280 280 0 1 0 -560 0 M720 430a410 410 0 1 0 820 0a410 410 0 1 0 -820 0 M390 430a740 740 0 1 0 1480 0a740 740 0 1 0 -1480 0" />
      <path strokeDasharray="2 8" d="M960 430a170 170 0 1 0 340 0a170 170 0 1 0 -340 0 M570 430a560 560 0 1 0 1120 0a560 560 0 1 0 -1120 0 M170 430a960 960 0 1 0 1920 0a960 960 0 1 0 -1920 0" />
      <path d="M1219 443L2615 639 M1201 485L2312 1353 M1164 513L1692 1821 M1117 519L921 1915 M1075 501L207 1612 M1047 464L-261 992 M1041 417L-355 221 M1059 375L-52 -493 M1096 347L568 -961 M1143 341L1339 -1055 M1185 359L2053 -752 M1213 396L2521 -132" />
    </svg>
  );
}

const weaponCount = allWeapons().length;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      // Smooth scrolling is for in-page jumps; this has Next make route changes jump to the top at once.
      data-scroll-behavior="smooth"
      className={`${barlow.variable} ${chakraPetch.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {/* The first stop for a keyboard: past the bar's eight controls, straight to the screen. */}
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Backdrop />
        <OrbiterBar weaponCount={weaponCount} />
        <main id="main" tabIndex={-1}>
          <div className="container">{children}</div>
        </main>
        <StatusStrip />
        <ActionDock />
        <BottomBar />
        <SearchOverlay weaponCount={weaponCount} />
        <ServiceWorkerManager />
      </body>
    </html>
  );
}
