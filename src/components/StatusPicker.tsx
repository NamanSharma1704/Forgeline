'use client';

import { useEffect, useRef, useState } from 'react';
import type { OwnershipStatus } from '@/data/types';
import { listOf } from '@/engine';
import { favouriteIn, qtyIn, STATUS_LABEL, STATUSES, statusIn } from '@/store/arsenal';
import { arsenalActions, SLIP_MS, useArsenal } from '@/store/useArsenal';

/** A radio group of statuses: one tap sets it, the arrow keys move between options, Tab leaves it. */
export function StatusRadios({
  label,
  options,
  value,
  onChange,
  size = 'default',
}: {
  label: string;
  options: readonly OwnershipStatus[];
  value: OwnershipStatus | null;
  onChange: (status: OwnershipStatus) => void;
  size?: 'default' | 'small';
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = Math.max(0, value ? options.indexOf(value) : 0);

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next]!);
    buttons.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className={`status-picker status-picker--${size}`}>
      {options.map((status, index) => (
        <button
          key={status}
          ref={(element) => {
            buttons.current[index] = element;
          }}
          type="button"
          role="radio"
          aria-checked={value === status}
          tabIndex={index === focusIndex ? 0 : -1}
          className="status-picker__option"
          data-status={status}
          onClick={() => onChange(status)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {STATUS_LABEL[status]}
        </button>
      ))}
    </div>
  );
}

/**
 * One weapon's status (spec 5.4): Not owned, Owned, Mastered, Sold. Until the stored arsenal is read,
 * nothing shows as selected: better no answer than a wrong one.
 *
 * Sold and Not owned clear the weapon's copies and star. When there were any, a line says so with an
 * Undo, for as long as the store can still bring them back.
 */
export function StatusPicker({ slug, name, size }: { slug: string; name: string; size?: 'default' | 'small' }) {
  const { ready, arsenal } = useArsenal();
  const [cleared, setCleared] = useState<{ status: OwnershipStatus; what: string } | null>(null);
  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => setCleared(null), SLIP_MS);
    return () => clearTimeout(timer);
  }, [cleared]);

  const change = (status: OwnershipStatus) => {
    const copies = qtyIn(arsenal, slug);
    const what = [copies > 1 && `${copies} copies`, favouriteIn(arsenal, slug) && 'favourite mark'].filter((x) => x !== false);
    if (status === 'owned' || status === 'mastered') setCleared(null);
    else if (what.length > 0) setCleared({ status: statusIn(arsenal, slug), what: listOf(what) });
    arsenalActions.setStatus(slug, status);
  };

  return (
    <>
      <StatusRadios
        label={`Your ${name}`}
        options={STATUSES}
        value={ready ? statusIn(arsenal, slug) : null}
        onChange={change}
        size={size}
      />
      {cleared && (
        <p className="status-cleared" role="status">
          Cleared its {cleared.what}.{' '}
          <button
            type="button"
            className="link-button"
            onClick={(event) => {
              const picker = event.currentTarget.closest('p')?.previousElementSibling;
              change(cleared.status);
              // This line goes, so focus moves to the status that came back.
              requestAnimationFrame(() => picker?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
            }}
          >
            Undo
          </button>
        </p>
      )}
    </>
  );
}
