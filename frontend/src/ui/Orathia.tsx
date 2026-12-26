import type { ReactNode } from 'react';

export function OrathiaCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`orathia-card ora-pixel-frame ${className}`.trim()}>
      <div className="orathia-card-artwork" aria-hidden="true" />
      <div className="orathia-card-content">{children}</div>
    </section>
  );
}

export function OrathiaCardHeading({
  children,
  eyebrow,
}: {
  children: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="orathia-card-heading">
      {eyebrow && <span className="orathia-eyebrow">{eyebrow}</span>}
      <h2>{children}</h2>
    </div>
  );
}

export function OrathiaStat({
  label,
  value,
  className = '',
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`orathia-stat ora-pixel-frame ${className}`.trim()}>
      <div className="orathia-stat-artwork" aria-hidden="true" />
      <div className="orathia-stat-content">
        <div>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      </div>
    </div>
  );
}
