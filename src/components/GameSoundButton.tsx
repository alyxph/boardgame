import { useSyncExternalStore } from 'react';
import { getSoundEnabled, setSoundEnabled, subscribeToSound } from '../audio/gameAudio';

export function GameSoundButton({ light = false, className }: { light?: boolean; className?: string }) {
  const enabled = useSyncExternalStore(subscribeToSound, getSoundEnabled, () => true);

  return (
    <button
      type="button"
      aria-label="Efek suara"
      aria-pressed={enabled}
      title={enabled ? 'Bisukan efek suara' : 'Aktifkan efek suara'}
      onClick={() => setSoundEnabled(!enabled)}
      className={className ?? `inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 ${light
        ? 'border-[#cbd5cd] text-[#214a3f] hover:bg-[#e6f1e8] focus-visible:outline-[#214a3f]'
        : 'border-white/20 bg-white/10 text-white hover:bg-white/25 focus-visible:outline-white'}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 9v6h4l5 4V5L7 9H3Z" />
        {enabled
          ? <path d="M15.5 9a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10" />
          : <path d="m16 10 5 5m0-5-5 5" />}
      </svg>
    </button>
  );
}
