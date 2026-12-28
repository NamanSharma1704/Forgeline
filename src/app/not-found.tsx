import type { Metadata } from 'next';
import Link from 'next/link';
import { ScreenHeader } from '@/components/shell/ScreenHeader';

export const metadata: Metadata = { title: 'Page not found' };

/** Any address the site does not have. Without this file Next's own page shows, which ignores the theme. */
export default function NotFound() {
  return (
    <>
      <ScreenHeader title="Page not found" context="Nothing lives at this address." />
      <div className="empty panel">
        <p>The link may be mistyped, or a weapon may have been renamed. Search for it by name instead.</p>
        <Link href="/" className="button">
          Search weapons
        </Link>
      </div>
    </>
  );
}
