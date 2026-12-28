import { SLOT_LABEL, type Slot } from '@/data/types';
import { Icon } from './Icon';

/**
 * The parts of a filter bar (My Arsenal, the Ingredient Index): a name search, compact dropdowns
 * and an on/off toggle. Native controls underneath, so keyboard and screen-reader behaviour come for
 * free; each carries its label for assistive technology, and the bar stays one quiet row.
 */

export function FilterSearch({
  id,
  name,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <span className="filter-search">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <Icon name="search" size={16} />
      <input
        id={id}
        name={name}
        type="text"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

/** A dropdown with a drawn chevron, lit cyan while `active`, so a filter in use is never missed. */
export function FilterSelect({
  id,
  name,
  label,
  value,
  active = false,
  className,
  onChange,
  children,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  /** Narrowing the list. A sort order is never active. */
  active?: boolean;
  className?: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <span
      className={className ? `filter-select ${className}` : 'filter-select'}
      data-active={active ? '' : undefined}
    >
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <select id={id} name={name} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <Icon name="chevron-down" size={16} className="filter-select__chevron" />
    </span>
  );
}

/**
 * On phones: folds the slot, variant and status filters away, so the weapons start sooner. It counts
 * the ones in use, which may be out of sight. The bar carries `data-folded`; wider screens ignore it.
 */
export function FilterFold({ folded, inUse, onToggle }: { folded: boolean; inUse: number; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="filter-toggle filter-fold"
      aria-expanded={!folded}
      data-active={inUse > 0 ? '' : undefined}
      onClick={onToggle}
    >
      Filters{inUse > 0 && ` ${inUse}`}
      {inUse > 0 && <span className="sr-only"> in use</span>}
    </button>
  );
}

/** An on/off filter, lit the same way as an active dropdown. */
export function FilterToggle({
  pressed,
  onToggle,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" className="filter-toggle" aria-pressed={pressed} onClick={onToggle}>
      {children}
    </button>
  );
}

/**
 * The slot filter as the game's Arsenal picks a category: one drawn icon per slot in a compact
 * segmented control, All first (design plan 7 and 10). Each icon carries its slot's name for
 * assistive technology and as a tooltip; the pressed one is lit cyan, as active filters are, and
 * says its name, as the game's does.
 */
export function SlotTabs({
  slots,
  value,
  onChange,
}: {
  slots: readonly Slot[];
  value: Slot | 'all';
  onChange: (value: Slot | 'all') => void;
}) {
  return (
    <div className="slot-tabs" role="group" aria-label="Slot">
      <button type="button" className="slot-tab" aria-pressed={value === 'all'} onClick={() => onChange('all')} title="All">
        <Icon name="all" size={26} label="All" />
      </button>
      {slots.map((slot) => (
        <button
          key={slot}
          type="button"
          className="slot-tab"
          aria-pressed={value === slot}
          onClick={() => onChange(slot)}
          title={SLOT_LABEL[slot]}
        >
          <Icon name={slot} size={26} label={SLOT_LABEL[slot]} />
          {value === slot && (
            <span className="slot-tab__word" aria-hidden="true">
              {SLOT_LABEL[slot]}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
