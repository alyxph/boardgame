import { GameResultSplash } from '../../../components/GameResultSplash';
import type { UnoSanitizedState } from '../types';

interface UnoScoreModalProps {
  gameState: UnoSanitizedState;
  isHost: boolean;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function UnoScoreModal({
  gameState,
  isHost,
  onNextRound,
  onPlayAgain,
  onLeave,
}: UnoScoreModalProps) {
  if (gameState.phase !== 'round_over' && gameState.phase !== 'finished') {
    return null;
  }

  const isMatchOver = gameState.phase === 'finished';
  const summary = gameState.lastRoundSummary;
  const matchWinner = gameState.players.find((p) => p.id === gameState.winnerId);
  const winnerId = isMatchOver
    ? (gameState.winnerId ?? summary?.winnerId)
    : summary?.winnerId;
  const winnerName =
    (isMatchOver ? matchWinner?.name : summary?.winnerName) ??
    matchWinner?.name ??
    summary?.winnerName ??
    'Pemenang';
  const didIWin = winnerId === gameState.myPlayerId;
  const sortedBreakdowns = summary
    ? [...summary.playerBreakdowns].sort((a, b) => b.totalScore - a.totalScore)
    : [];

  return (
    <GameResultSplash
      eventKey={`${gameState.phase}-${gameState.roundNumber}-${gameState.lastActionSeq}`}
      outcome={didIWin ? 'victory' : isMatchOver ? 'defeat' : 'round_over'}
      sublabel={
        isMatchOver
          ? 'Juara Pertandingan UNO'
          : `Pemenang Ronde ${gameState.roundNumber}`
      }
      winnerName={winnerName}
      badgeText={summary ? `+${summary.pointsEarned} POIN` : undefined}
    >
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uno-score-title"
      >
        <div className="card-flip-in w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 max-h-[90dvh] overflow-y-auto">
          <div className="text-center">
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800">
              {isMatchOver ? 'Pertandingan Selesai' : `Ronde ${gameState.roundNumber} Selesai`}
            </span>
            <h2 id="uno-score-title" className="mt-2 text-2xl font-black text-slate-900">
              {isMatchOver
                ? `${winnerName} Menang!`
                : `${winnerName} Memenangkan Ronde!`}
            </h2>
            {summary && (
              <p className="mt-1 text-sm text-slate-600">
                Meraih <strong>+{summary.pointsEarned} poin</strong> dari sisa kartu lawan.
                {gameState.settings.matchMode === 'target_score' && !isMatchOver
                  ? ` Target kemenangan: ${gameState.settings.targetScore} poin.`
                  : ''}
              </p>
            )}
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-bold">Pemain</th>
                  <th className="px-3 py-2 font-bold text-right">Sisa Kartu</th>
                  <th className="px-3 py-2 font-bold text-right">Beban</th>
                  <th className="px-3 py-2 font-bold text-right">Total Skor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedBreakdowns.map((row) => {
                  const isRoundWinner = row.playerId === summary?.winnerId;
                  const isMe = row.playerId === gameState.myPlayerId;
                  const needsMeTag = isMe && row.playerName.trim().toLowerCase() !== 'anda';
                  return (
                    <tr
                      key={row.playerId}
                      className={isRoundWinner ? 'bg-emerald-50/70 font-bold' : 'bg-white'}
                    >
                      <td className="px-3 py-2 text-slate-900">
                        {row.playerName}
                        {needsMeTag ? ' (Anda)' : ''}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {row.remainingCards}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {isRoundWinner ? '—' : `${row.pointsContributed} pt`}
                      </td>
                      <td className="px-3 py-2 text-right font-extrabold text-slate-900">
                        {row.totalScore}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {isHost ? (
              isMatchOver ? (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="w-full min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-sm font-extrabold text-white shadow-sm cursor-pointer"
                >
                  Main Lagi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextRound}
                  className="w-full min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-sm font-extrabold text-white shadow-sm cursor-pointer"
                >
                  Lanjut Ronde {gameState.roundNumber + 1}
                </button>
              )
            ) : (
              <p className="text-center text-xs sm:text-sm font-medium text-slate-600 py-2">
                {isMatchOver
                  ? 'Menunggu Host memulai pertandingan baru...'
                  : 'Menunggu Host melanjutkan ke ronde berikutnya...'}
              </p>
            )}

            <button
              type="button"
              onClick={onLeave}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Keluar ke Lobi
            </button>
          </div>
        </div>
      </div>
    </GameResultSplash>
  );
}
