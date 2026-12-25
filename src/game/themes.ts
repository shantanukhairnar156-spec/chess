export type ThemeId = 'nebula' | 'emerald' | 'royal' | 'solar';

export interface WorldTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  aurora: string;
  swatch: [string, string, string];
  metaColor: string;
}

export const THEMES: WorldTheme[] = [
  {
    id: 'nebula',
    name: 'Nebula',
    tagline: 'Violet dusk and liquid gold.',
    aurora: '#ff7a45 #ff2d8a #6a3bff #00c2ff',
    swatch: ['#ff5a8a', '#6a3bff', '#29d3ff'],
    metaColor: '#060813',
  },
  {
    id: 'emerald',
    name: 'Emerald',
    tagline: 'Deep jade with a mint shimmer.',
    aurora: '#12d6a0 #0a8f7a #2a5cff #b6ffd9',
    swatch: ['#24d6a4', '#0b7d6d', '#8fa8ff'],
    metaColor: '#04110e',
  },
  {
    id: 'royal',
    name: 'Royal',
    tagline: 'Midnight wine and rose quartz.',
    aurora: '#ff4d8d #b13dff #5b2bff #ffb86b',
    swatch: ['#ff6aa5', '#8e3dff', '#ffbf7a'],
    metaColor: '#10070f',
  },
  {
    id: 'solar',
    name: 'Solar',
    tagline: 'Burnt amber and a crimson horizon.',
    aurora: '#ff8a1f #ff3d5a #b51d6b #ffd166',
    swatch: ['#ffb347', '#ff5a3d', '#c2266b'],
    metaColor: '#140c08',
  },
];

export function getTheme(id: string | null | undefined): WorldTheme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}
