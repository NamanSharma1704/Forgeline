import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Oswald, Roboto, Roboto_Condensed } from 'next/font/google';
import { ServiceWorkerManager } from '@/components/ServiceWorkerManager';
import { OrbiterBar } from '@/components/shell/OrbiterBar';
import { ScreenKeys } from '@/components/shell/ScreenKeys';
import { SearchOverlay } from '@/components/shell/SearchOverlay';
import { THEME_SCRIPT } from '@/components/theme';
import { COPYRIGHT_YEAR, SITE_URL, shareMetadata } from '@/data/site';
import { allWeapons, weaponIndex } from '@/data/weapons';
import { day } from '@/format/date';
import './globals.css';
import './game.css';

// Self-hosted at build time by next/font, so no request leaves for a font service at runtime.
// The game's own interface lettering is Roboto and Roboto Condensed. Its tall titles have no open font; Oswald
// has their shapes, a little broader on purpose.
const roboto = Roboto({ subsets: ['latin'], variable: '--font-roboto', display: 'swap' });
const robotoCondensed = Roboto_Condensed({ subsets: ['latin'], variable: '--font-roboto-condensed', display: 'swap' });
const oswald = Oswald({ subsets: ['latin'], weight: '400', variable: '--font-oswald', display: 'swap' });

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

const weaponCount = allWeapons().length;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      // Smooth scrolling is for in-page jumps; this has Next make route changes jump to the top at once.
      data-scroll-behavior="smooth"
      className={`${roboto.variable} ${robotoCondensed.variable} ${oswald.variable}`}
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
        {/* Twice, in step: behind everything, and over what scrolls but only where the bars are (game.css). */}
        <div className="backdrop" aria-hidden="true" />
        <div className="backdrop backdrop--front" aria-hidden="true" />
        <OrbiterBar weaponCount={weaponCount} />
        <main id="main" tabIndex={-1}>
          <div className="container">{children}</div>
        </main>
        <StatusStrip />
        <ScreenKeys />
        <SearchOverlay weaponCount={weaponCount} />
        <ServiceWorkerManager />
      </body>
    </html>
  );
}
