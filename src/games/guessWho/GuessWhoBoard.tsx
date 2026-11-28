import { CardArt } from './CardArt';
import { GW_THEME_META, getThemeItems } from './themes';
import type { GWTheme } from './types';

interface GuessWhoBoardProps {
  theme: GWTheme;
  boardColor: 'blue' | 'red';
  flippedIds: readonly string[];
  guessMode: boolean;
  selectedCharacterId?: string | null;
  onWindowClick: (itemId: string) => void;
  onInspectCharacter?: (itemId: string) => void;
}

export function GuessWhoBoard({
  theme,
  boardColor,
  flippedIds,
  guessMode,
  selectedCharacterId = null,
  onWindowClick,
  onInspectCharacter,
}: GuessWhoBoardProps) {
  const flippedSet = new Set(flippedIds);
  const items = getThemeItems(theme);

  const frameClass =
    boardColor === 'blue'
      ? 'bg-[#1D74F5] border-[#1251B5]'
      : 'bg-[#DC2626] border-[#991B1B]';

  const flapClass =
    boardColor === 'blue'
      ? 'bg-[#155CC9] border-[#0F449C] text-blue-100'
      : 'bg-[#B91C1C] border-[#7F1D1D] text-red-100';

  return (
    <div
      className={[
        'w-full max-w-[720px] mx-auto rounded-2xl border-2 p-2 sm:p-3 shadow-[inset_0_2px_4px_rgba(255,255,255,0.35),0_6px_16px_rgba(15,23,42,0.22)]',
        frameClass,
      ].join(' ')}
    >
      <div
        role="grid"
        aria-label={`Papan Guess What — ${GW_THEME_META[theme].label} (${items.length} pilihan)`}
        className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 sm:gap-2"
      >
        {items.map((item) => {
          const isFlipped = flippedSet.has(item.id);
          const isGuessCandidate = guessMode && !isFlipped;
          const isSelected = selectedCharacterId === item.id;

          return (
            <div key={item.id} className="relative">
              <button
                type="button"
                role="gridcell"
                disabled={guessMode && isFlipped}
                onClick={() => onWindowClick(item.id)}
                aria-pressed={isFlipped}
                aria-label={`${item.name}${isFlipped ? ' (tertutup)' : ' (terbuka)'}`}
                className={[
                  'w-full relative flex flex-col items-stretch rounded-lg border-2 overflow-hidden transition-all duration-150 select-none aspect-[4/5]',
                  isFlipped
                    ? `${flapClass} opacity-85 shadow-inner`
                    : isSelected
                      ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-300 shadow-md scale-[1.02]'
                      : isGuessCandidate
                        ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-300 shadow-md scale-[1.02]'
                        : 'bg-white border-amber-300 shadow-[0_2px_5px_rgba(0,0,0,0.25)] hover:brightness-98',
                ].join(' ')}
              >
                {isFlipped ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-1">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-white/25 bg-black/15 flex items-center justify-center text-sm sm:text-base font-extrabold opacity-75">
                      ?
                    </div>
                    <span className="mt-1 text-[10px] sm:text-[11px] font-bold tracking-tight opacity-75 line-through truncate max-w-full">
                      {item.name}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex-1 min-h-0 p-[2px] sm:p-1 bg-white">
                      <CardArt item={item} className="w-full h-full" />
                    </div>
                    <div className="shrink-0 bg-[#183B56] text-white py-0.5 px-1 text-center">
                      <span className="block text-[10px] sm:text-[11px] font-bold tracking-tight leading-tight truncate">
                        {item.name}
                      </span>
                    </div>
                  </>
                )}
              </button>

              {/* Tombol kaca pembesar untuk melihat detail ciri lengkap */}
              {onInspectCharacter && !isFlipped && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectCharacter(item.id);
                  }}
                  aria-label={`Perbesar ${item.name}`}
                  title={`Detail ${item.name}`}
                  className="absolute top-1 right-1 z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white/90 hover:bg-white border border-slate-300 text-[#183B56] shadow-xs flex items-center justify-center"
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                    className="w-3 h-3 sm:w-3.5 sm:h-3.5"
                  >
                    <circle cx="8.5" cy="8.5" r="5" />
                    <path d="M12.5 12.5L16.5 16.5" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
