export type AiLevel = 1 | 2 | 3 | 4;

export interface AiLevelInfo {
  id: AiLevel;
  name: string;
  rating: string;
  blurb: string;
}

export const AI_LEVELS: AiLevelInfo[] = [
  { id: 1, name: 'Novice', rating: '~600', blurb: 'Gentle pace. It misses tactics and lets you breathe.' },
  { id: 2, name: 'Club', rating: '~1100', blurb: 'Solid basics. It punishes loose pieces and simple traps.' },
  { id: 3, name: 'Expert', rating: '~1550', blurb: 'Sharp and calculating. It spots forks and pins quickly.' },
  { id: 4, name: 'Master', rating: '~1950', blurb: 'Deep search. Bring your best opening and your patience.' },
];

export function getLevelInfo(level: AiLevel): AiLevelInfo {
  return AI_LEVELS.find((item) => item.id === level) ?? AI_LEVELS[1];
}
