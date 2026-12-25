import type { SoundKind } from '../game/types';

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!context) context = new AudioCtor();
  if (context.state === 'suspended') void context.resume();
  return context;
}

export function primeAudio(): void {
  try {
    getContext();
  } catch {
    // Audio is a bonus, never a blocker.
  }
}

interface Tone {
  frequency: number;
  endFrequency?: number;
  start: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

const SOUNDS: Record<SoundKind, Tone[]> = {
  select: [{ frequency: 560, start: 0, duration: 0.035, type: 'sine', gain: 0.018 }],
  move: [
    { frequency: 320, endFrequency: 220, start: 0, duration: 0.07, type: 'triangle', gain: 0.05 },
    { frequency: 760, start: 0.005, duration: 0.03, type: 'sine', gain: 0.012 },
  ],
  capture: [
    { frequency: 170, endFrequency: 100, start: 0, duration: 0.1, type: 'square', gain: 0.028 },
    { frequency: 440, endFrequency: 280, start: 0.015, duration: 0.08, type: 'triangle', gain: 0.035 },
  ],
  check: [
    { frequency: 740, start: 0, duration: 0.09, type: 'sine', gain: 0.04 },
    { frequency: 988, start: 0.11, duration: 0.13, type: 'sine', gain: 0.035 },
  ],
  win: [
    { frequency: 523.25, start: 0, duration: 0.16, type: 'sine', gain: 0.04 },
    { frequency: 659.25, start: 0.11, duration: 0.16, type: 'sine', gain: 0.04 },
    { frequency: 783.99, start: 0.22, duration: 0.2, type: 'sine', gain: 0.042 },
    { frequency: 1046.5, start: 0.35, duration: 0.42, type: 'sine', gain: 0.045 },
  ],
  lose: [
    { frequency: 392, start: 0, duration: 0.2, type: 'sine', gain: 0.035 },
    { frequency: 329.63, start: 0.14, duration: 0.22, type: 'sine', gain: 0.035 },
    { frequency: 261.63, start: 0.3, duration: 0.42, type: 'sine', gain: 0.035 },
  ],
  draw: [
    { frequency: 440, start: 0, duration: 0.18, type: 'sine', gain: 0.03 },
    { frequency: 440, start: 0.22, duration: 0.28, type: 'sine', gain: 0.025 },
  ],
  notify: [
    { frequency: 880, start: 0, duration: 0.1, type: 'sine', gain: 0.03 },
    { frequency: 1174.66, start: 0.09, duration: 0.16, type: 'sine', gain: 0.025 },
  ],
  invalid: [{ frequency: 150, endFrequency: 110, start: 0, duration: 0.12, type: 'square', gain: 0.02 }],
};

export function playSound(kind: SoundKind, enabled: boolean): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  const now = audio.currentTime + 0.01;
  for (const tone of SOUNDS[kind]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, now + tone.start);
    if (tone.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(tone.endFrequency, now + tone.start + tone.duration);
    }
    gain.gain.setValueAtTime(0.0001, now + tone.start);
    gain.gain.exponentialRampToValueAtTime(tone.gain, now + tone.start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.start + tone.duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now + tone.start);
    oscillator.stop(now + tone.start + tone.duration + 0.03);
  }
}
