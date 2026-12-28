/**
 * A screen's title line (immersion plan 4): the path in wide capitals as the game writes it, one
 * short line of context beside it, and the screen's own figures on the right.
 */
export function ScreenHeader({
  title,
  context,
  telemetry,
}: {
  title: React.ReactNode;
  context?: React.ReactNode;
  /** The screen's own figure, such as "Freeable 12". */
  telemetry?: React.ReactNode;
}) {
  return (
    <header className="screen-header">
      <h1 className="screen-header__title">
        <span className="screen-header__path" aria-hidden="true" translate="no">
          Forgeline/
        </span>
        {title}
      </h1>
      {context && <p className="screen-header__context">{context}</p>}
      {telemetry && <div className="screen-header__telemetry">{telemetry}</div>}
    </header>
  );
}

/** A figure for the header's right side: a small capitals label over a telemetry value. */
export function Telemetry({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <p className="telemetry-figure">
      <span className="telemetry-figure__label">{label}</span>
      <span className="telemetry-figure__value">{value}</span>
    </p>
  );
}
