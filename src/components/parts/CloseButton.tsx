import { Icon } from '../Icon';

/** The one way out of a panel: a cross in its top right corner, and Esc, which the panel registers. */
export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="icon-button panel-close" onClick={onClick} aria-label="Close" aria-keyshortcuts="Escape">
      <Icon name="close" />
    </button>
  );
}
