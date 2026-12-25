import type { CSSProperties } from 'react';
import { THEMES, type ThemeId, type WorldTheme } from '../game/themes';

interface ThemePickerProps {
  theme: WorldTheme;
  onChange: (id: ThemeId) => void;
  labelledBy?: string;
}

export function ThemePicker({ theme, onChange, labelledBy }: ThemePickerProps) {
  return (
    <div className="theme-picker" role="group" aria-label="World theme" aria-labelledby={labelledBy}>
      {THEMES.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`theme-dot ${item.id === theme.id ? 'is-active' : ''}`}
          style={{ '--dot-a': item.swatch[0], '--dot-b': item.swatch[1], '--dot-c': item.swatch[2] } as CSSProperties}
          onClick={() => onChange(item.id)}
          aria-label={`${item.name}: ${item.tagline}`}
          aria-pressed={item.id === theme.id}
          title={item.name}
        >
          <span aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
