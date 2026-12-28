import { ViewTransition } from 'react';

/**
 * Screens fade into each other (immersion plan 5.8). A template rather than the layout, because it
 * mounts afresh with each screen, which is what starts the fade; filters and other changes on one
 * screen start nothing. The timing, and none of it under reduced motion, is in globals.css.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="auto" exit="auto" default="none">
      {children}
    </ViewTransition>
  );
}
