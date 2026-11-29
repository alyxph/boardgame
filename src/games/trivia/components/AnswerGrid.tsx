import { useEffect } from 'react';

interface AnswerGridProps {
  options: readonly [string, string, string, string];
  lockedIndex: 0 | 1 | 2 | 3 | null;
  correctIndex: 0 | 1 | 2 | 3 | null;
  isReveal: boolean;
  disabled: boolean;
  onSelect: (index: 0 | 1 | 2 | 3) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

export function AnswerGrid({
  options,
  lockedIndex,
  correctIndex,
  isReveal,
  disabled,
  onSelect,
}: AnswerGridProps) {
  useEffect(() => {
    if (disabled || isReveal || lockedIndex !== null) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toUpperCase();
      if (key === '1' || key === 'A') onSelect(0);
      else if (key === '2' || key === 'B') onSelect(1);
      else if (key === '3' || key === 'C') onSelect(2);
      else if (key === '4' || key === 'D') onSelect(3);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, isReveal, lockedIndex, onSelect]);

  const hasLongOption = options.some((opt) => opt.length > 26);

  return (
    <div
      className={[
        'grid gap-3',
        hasLongOption ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2',
      ].join(' ')}
    >
      {options.map((text, idx) => {
        const optionIdx = idx as 0 | 1 | 2 | 3;
        const isLockedChoice = lockedIndex === optionIdx;
        const isCorrectChoice = isReveal && correctIndex === optionIdx;
        const isWrongPicked =
          isReveal && isLockedChoice && correctIndex !== optionIdx;

        let cardClass =
          'bg-white border border-slate-200 text-[#1E293B] shadow-sm hover:border-[#183B56] hover:bg-slate-50 active:scale-[0.99]';
        let badgeClass = 'bg-slate-100 text-[#183B56] border border-slate-200';

        if (isCorrectChoice) {
          cardClass =
            'bg-emerald-50 border-2 border-emerald-600 text-emerald-950 shadow-sm';
          badgeClass = 'bg-emerald-600 text-white border border-emerald-600';
        } else if (isWrongPicked) {
          cardClass = 'bg-red-50 border-2 border-red-600 text-red-950 shadow-sm';
          badgeClass = 'bg-red-600 text-white border border-red-600';
        } else if (isReveal) {
          cardClass = 'bg-white/75 border border-slate-200 text-slate-400';
          badgeClass = 'bg-slate-100 text-slate-400 border border-slate-200';
        } else if (isLockedChoice) {
          cardClass =
            'bg-slate-50 border-2 border-[#183B56] text-[#183B56] ring-2 ring-[#183B56]/15 shadow-sm';
          badgeClass = 'bg-[#183B56] text-white border border-[#183B56]';
        } else if (lockedIndex !== null || disabled) {
          cardClass = 'bg-white/80 border border-slate-200 text-slate-400';
          badgeClass = 'bg-slate-100 text-slate-400 border border-slate-200';
        }

        const isButtonDisabled = disabled || isReveal || lockedIndex !== null;

        return (
          <button
            key={optionIdx}
            type="button"
            disabled={isButtonDisabled}
            onClick={() => onSelect(optionIdx)}
            className={`relative min-h-[68px] sm:min-h-[78px] rounded-xl px-4 py-3 flex items-center justify-center text-center transition-all ${cardClass}`}
          >
            <span
              className={`absolute left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-[11px] font-extrabold flex items-center justify-center ${badgeClass}`}
            >
              {OPTION_LABELS[optionIdx]}
            </span>

            <span className="px-7 text-sm sm:text-base font-bold leading-snug">
              {text}
            </span>

            {!isReveal && isLockedChoice && (
              <span className="absolute right-2.5 top-2 px-1.5 py-0.5 rounded bg-[#183B56] text-white text-[10px] font-bold uppercase tracking-wide">
                Terkunci
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
