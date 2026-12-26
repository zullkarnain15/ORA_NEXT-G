import type { ReactNode } from 'react';

export function OrathiaCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`orathia-card ${className}`.trim()}>{children}</section>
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
  image,
}: {
  label: string;
  value: string;
  image: string;
}) {
  return (
    <div className="orathia-stat">
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <img src={image} alt="" aria-hidden="true" />
    </div>
  );
}
