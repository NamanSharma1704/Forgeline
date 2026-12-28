'use client';

import { useRef } from 'react';
import type { OwnershipStatus } from '@/data/types';
import { STATUS_LABEL, STATUSES, statusIn } from '@/store/arsenal';
import { arsenalActions, useArsenal } from '@/store/useArsenal';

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
 */
export function StatusPicker({ slug, name, size }: { slug: string; name: string; size?: 'default' | 'small' }) {
  const { ready, arsenal } = useArsenal();
  return (
    <StatusRadios
      label={`Your ${name}`}
      options={STATUSES}
      value={ready ? statusIn(arsenal, slug) : null}
      onChange={(status) => arsenalActions.setStatus(slug, status)}
      size={size}
    />
  );
}
