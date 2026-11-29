import { useEffect, useState } from 'react';

interface TimerBarProps {
  roundIndex: number;
  totalRounds: number;
  durationSec: number;
  endsAt: number;
  isQuestionActive: boolean;
  answeredCount: number;
  totalPlayers: number;
}

export function TimerBar({
  roundIndex,
  totalRounds,
  durationSec,
  endsAt,
  isQuestionActive,
  answeredCount,
  totalPlayers,
}: TimerBarProps) {
  const durationMs = Math.max(1000, durationSec * 1000);
  const [remainingMs, setRemainingMs] = useState(() =>
    isQuestionActive ? Math.max(0, endsAt - Date.now()) : 0,
  );

  useEffect(() => {
    if (!isQuestionActive) {
      setRemainingMs(0);
      return;
    }

    let rafId = 0;
    const tick = () => {
      const rem = Math.max(0, endsAt - Date.now());
      setRemainingMs(rem);
      if (rem > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();
    return () => cancelAnimationFrame(rafId);
  }, [endsAt, isQuestionActive]);

  const ratio = isQuestionActive ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);

  const barColor =
    !isQuestionActive || remainingSec >= 7
      ? 'bg-[#2563EB]'
      : remainingSec >= 4
        ? 'bg-amber-500'
        : 'bg-red-600';

  const badgeColor =
    isQuestionActive && remainingSec > 0 && remainingSec < 4
      ? 'bg-red-50 text-red-700 border-red-300'
      : isQuestionActive && remainingSec > 0 && remainingSec < 7
        ? 'bg-amber-50 text-amber-800 border-amber-300'
        : 'bg-white text-[#183B56] border-slate-200';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-extrabold text-[#183B56] uppercase tracking-wide">
          Soal {roundIndex + 1} / {totalRounds}
        </span>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700 tabular-nums">
            {answeredCount}/{totalPlayers} pemain sudah menjawab
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full border text-xs font-extrabold tabular-nums ${badgeColor}`}
          >
            {isQuestionActive ? `${remainingSec} dtk` : 'Selesai'}
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={durationSec}
        aria-valuenow={remainingSec}
        className="w-full h-2.5 rounded-full bg-slate-200/90 overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-colors duration-200 ${barColor}`}
          style={{ width: `${(ratio * 100).toFixed(2)}%` }}
        />
      </div>
    </div>
  );
}
