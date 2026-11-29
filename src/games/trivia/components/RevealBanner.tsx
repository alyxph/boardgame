import type { RoundRevealData } from '../types';

interface RevealBannerProps {
  reveal: RoundRevealData;
  myPlayerId: string;
  options: readonly [string, string, string, string];
}

export function RevealBanner({ reveal, myPlayerId, options }: RevealBannerProps) {
  const myResult = reveal.results.find((r) => r.playerId === myPlayerId) ?? null;
  const correctAnswerText = options[reveal.correctIndex] ?? '';
  const correctResults = reveal.results.filter((r) => r.isCorrect);

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
      {/* Status jawaban pemain lokal */}
      <div
        className={[
          'rounded-xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2',
          myResult?.isCorrect
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-red-50 border-red-200 text-red-900',
        ].join(' ')}
      >
        <div>
          <p className="text-xs sm:text-sm font-extrabold">
            {myResult?.isCorrect
              ? 'Jawaban Anda Benar!'
              : myResult?.selectedIndex !== null && myResult?.selectedIndex !== undefined
                ? `Kurang tepat — Kunci: ${correctAnswerText}`
                : `Waktu habis — Kunci: ${correctAnswerText}`}
          </p>
          {myResult?.isCorrect && (
            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
              Kecepatan +{myResult.basePoints}
              {myResult.fastestBonus > 0 ? ` • Tercepat +${myResult.fastestBonus}` : ''}
              {myResult.streakBonus > 0
                ? ` • Streak x${myResult.streakAfter} +${myResult.streakBonus}`
                : ''}
            </p>
          )}
        </div>

        {myResult?.isCorrect && (
          <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-extrabold tabular-nums">
            +{myResult.totalPoints} poin
          </span>
        )}
      </div>

      {/* Fakta singkat 1 kalimat */}
      {reveal.fact && (
        <p className="text-xs text-slate-600 leading-relaxed border-l-2 border-[#183B56] pl-2.5">
          {reveal.fact}
        </p>
      )}

      {/* Daftar pemain yang menjawab benar beserta waktu respon */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          {correctResults.length > 0
            ? `Menjawab Benar (${correctResults.length})`
            : 'Belum ada pemain yang menjawab benar'}
        </p>
        {correctResults.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {correctResults.map((res) => (
              <div
                key={res.playerId}
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs',
                  res.isFastest
                    ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold'
                    : 'bg-slate-50 border-slate-200 text-[#183B56] font-semibold',
                ].join(' ')}
              >
                <span>{res.playerName}</span>
                <span className="text-slate-500 tabular-nums">
                  {((res.elapsedMs ?? 0) / 1000).toFixed(1)} dtk
                </span>
                <span className="text-emerald-700 font-extrabold tabular-nums">
                  +{res.totalPoints}
                </span>
                {res.isFastest && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-extrabold">
                    Tercepat! +{res.fastestBonus}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
