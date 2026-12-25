import { useCallback, useEffect, useRef } from 'react';
import { playSound } from '../lib/sound';
import type { SoundKind } from '../game/types';

export function useSound(enabled: boolean) {
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  return useCallback((kind: SoundKind) => {
    playSound(kind, enabledRef.current);
  }, []);
}
