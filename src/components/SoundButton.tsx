import { Volume2, VolumeX } from 'lucide-react';

interface SoundButtonProps {
  enabled: boolean;
  onToggle: () => void;
}

export function SoundButton({ enabled, onToggle }: SoundButtonProps) {
  return (
    <button
      type="button"
      className="icon-button"
      onClick={onToggle}
      aria-label={enabled ? 'Turn sound off' : 'Turn sound on'}
      title={enabled ? 'Sound on' : 'Sound off'}
    >
      {enabled ? <Volume2 size={17} strokeWidth={1.8} /> : <VolumeX size={17} strokeWidth={1.8} />}
    </button>
  );
}
