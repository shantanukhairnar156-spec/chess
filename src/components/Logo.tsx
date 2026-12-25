interface LogoProps {
  compact?: boolean;
}

export function Logo({ compact = false }: LogoProps) {
  return (
    <span className={`brand ${compact ? 'is-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        {'\u265E'}
      </span>
      <span className="brand-word">
        <strong>AURELIA</strong>
        {!compact && <small>CHESS ATELIER</small>}
      </span>
    </span>
  );
}
