import { useEffect, useRef } from 'react';
import { playGameCues, unlockGameAudio, type GameCue } from './gameAudio';

export function useGameSounds<State>(
  state: State | null,
  getCues: (previous: State | null, next: State) => readonly GameCue[],
) {
  const previousState = useRef<State | null>(null);

  useEffect(() => {
    // Listen on pointerup for touch devices and keydown for keyboard players.
    window.addEventListener('pointerup', unlockGameAudio, true);
    window.addEventListener('keydown', unlockGameAudio, true);
    return () => {
      window.removeEventListener('pointerup', unlockGameAudio, true);
      window.removeEventListener('keydown', unlockGameAudio, true);
    };
  }, []);

  useEffect(() => {
    const previous = previousState.current;
    previousState.current = state;
    if (state && state !== previous) playGameCues(getCues(previous, state));
  }, [state, getCues]);
}
