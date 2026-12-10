import { GameResultSplash } from '../../../components/GameResultSplash';
import type { TriviaPlayer } from '../types';

interface LeaderboardModalProps {
  mode: 'interim' | 'finished';
  players: readonly TriviaPlayer[];
  myPlayerId: string;
  roundIndex: number;
  totalRounds: number;
  isHost: boolean;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}

export function LeaderboardModal({
  mode,
  players,
  myPlayerId,
  roundIndex,
  totalRounds,
  isHost,
  onPlayAgain,
  onLeaveRoom,
}: LeaderboardModalProps) {
  const ranked = [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.correctCount - a.correctCount;
  });

  const fastestPlayer = [...players]
    .filter((p) => p.bestResponseMs !== null)
    .sort((a, b) => (a.bestResponseMs ?? Infinity) - (b.bestResponseMs ?? Infinity))[0];

  const topThree = ranked.slice(0, 3);

  const topWinner = ranked[0];
  const isDraw =
    ranked.length > 1 &&
    ranked[0].score === ranked[1].score &&
    ranked[0].correctCount === ranked[1].correctCount;
  const didIWin = Boolean(topWinner && topWinner.id === myPlayerId);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'finished' ? 'Podium Akhir Trivia' : 'Peringkat Sementara'}
      className={`fixed inset-0 ${mode === 'finished' ? 'z-50' : 'z-40'} bg-slate-900/55 flex items-center justify-center p-4`}
    >
      <div className="card-flip-in bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="text-center space-y-1">
          <span className="inline-block px-3 py-0.5 rounded-full bg-[#183B56] text-white text-[11px] font-bold uppercase tracking-wide">
            {mode === 'finished'
              ? 'Hasil Akhir Kuis'
              : `Peringkat Sementara • Soal ${roundIndex + 1}/${totalRounds}`}
          </span>
          <h2 className="text-xl font-extrabold text-[#183B56] pt-1">
            {mode === 'finished' && ranked[0]
              ? `${ranked[0].name} Juara 1!`
              : 'Klasemen Sementara'}
          </h2>
        </div>

        {/* Podium 1-2-3 di akhir kuis */}
        {mode === 'finished' && topThree.length > 0 && (
          <div className="grid grid-cols-3 gap-2 items-end pt-2">
            {[topThree[1], topThree[0], topThree[2]].map((p, visualIdx) => {
              if (!p) return <div key={`empty-${visualIdx}`} />;
              const place = visualIdx === 1 ? 1 : visualIdx === 0 ? 2 : 3;
              const heightClass =
                place === 1 ? 'py-4 bg-amber-50 border-amber-400' : place === 2 ? 'py-3 bg-slate-50 border-slate-300' : 'py-2.5 bg-orange-50/60 border-orange-200';
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border px-2 text-center space-y-1 ${heightClass}`}
                >
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[#183B56] text-white text-[10px] font-extrabold">
                    Juara {place}
                  </span>
                  <p className="text-xs sm:text-sm font-extrabold text-[#183B56] truncate">
                    {p.name}
                  </p>
                  <p className="text-xs font-extrabold text-emerald-700 tabular-nums">
                    {p.score.toLocaleString('id-ID')} poin
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Daftar peringkat lengkap */}
        <div className="space-y-1.5">
          {ranked.map((p, idx) => {
            const isMe = p.id === myPlayerId;
            return (
              <div
                key={p.id}
                className={[
                  'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs',
                  isMe
                    ? 'bg-slate-100 border-[#183B56] font-bold text-[#183B56]'
                    : 'bg-white border-slate-200 text-slate-700',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-extrabold tabular-nums">
                    #{idx + 1}
                  </span>
                  <span className="truncate font-bold text-[#183B56]">
                    {p.name}
                    {isMe ? ' (Anda)' : ''}
                  </span>
                  {p.streak >= 3 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                      Streak x{p.streak}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  {p.lastRoundPoints > 0 && mode === 'interim' && (
                    <span className="text-emerald-700 font-bold">
                      +{p.lastRoundPoints}
                    </span>
                  )}
                  <span className="font-extrabold text-[#183B56]">
                    {p.score.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Statistik pemain tercepat */}
        {mode === 'finished' && fastestPlayer && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
            <span>Respon tercepat sesi ini:</span>
            <strong className="text-[#183B56] tabular-nums">
              {fastestPlayer.name} ({((fastestPlayer.bestResponseMs ?? 0) / 1000).toFixed(2)} dtk)
            </strong>
          </div>
        )}

        {mode === 'finished' && (
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {isHost ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex-1 min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4"
              >
                Main Lagi (Soal Baru)
              </button>
            ) : (
              <p className="flex-1 text-xs text-slate-500 text-center self-center">
                Menunggu Host memulai ronde baru...
              </p>
            )}
            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold px-4"
            >
              Keluar
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'finished') {
    return (
      <GameResultSplash
        eventKey={`trv-${topWinner?.id ?? 'end'}-${topWinner?.score ?? 0}-${totalRounds}`}
        outcome={isDraw ? 'draw' : didIWin ? 'victory' : 'defeat'}
        sublabel={isDraw ? 'Pertandingan Imbang' : 'Juara 1 Kuis Trivia'}
        winnerName={isDraw ? 'Hasil Seri' : (topWinner?.name ?? 'Pemenang')}
        badgeText={topWinner ? `${topWinner.score} POIN` : undefined}
      >
        {modalContent}
      </GameResultSplash>
    );
  }

  return modalContent;
}
