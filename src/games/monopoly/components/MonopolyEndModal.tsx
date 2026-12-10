import { GameResultSplash } from '../../../components/GameResultSplash';
import { MONOPOLY_TOKENS } from '../boardData';
import { calculatePlayerNetWorth } from '../rules';
import type { MonopolySanitizedState } from '../types';

interface MonopolyEndModalProps {
  gameState: MonopolySanitizedState;
  isHost: boolean;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function MonopolyEndModal({
  gameState,
  isHost,
  onPlayAgain,
  onLeave,
}: MonopolyEndModalProps) {
  if (gameState.phase !== 'finished') return null;

  const winner = gameState.players.find((p) => p.id === gameState.winnerId);
  const ranked = [...gameState.players]
    .map((p) => ({
      player: p,
      netWorth: calculatePlayerNetWorth(gameState, p.id),
    }))
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1;
      return b.netWorth - a.netWorth;
    });

  return (
    <GameResultSplash
      eventKey={`mnp-${gameState.winnerId ?? 'end'}-${gameState.roundNumber}`}
      outcome={
        !gameState.winnerId
          ? 'draw'
          : gameState.winnerId === gameState.myPlayerId
            ? 'victory'
            : 'defeat'
      }
      sublabel={!gameState.winnerId ? 'Pertandingan Imbang' : 'Juara Monopoli'}
      winnerName={!gameState.winnerId ? 'Hasil Seri' : (winner?.name ?? 'Pemenang')}
      badgeText={gameState.winReason ?? `${gameState.roundNumber} Ronde`}
    >
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mnp-end-title"
      >
        <div className="card-flip-in w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
        <div className="text-center">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold uppercase text-amber-800">
            Permainan Selesai
          </span>
          <h2 id="mnp-end-title" className="mt-2 text-2xl font-black text-slate-900">
            {winner?.name ?? 'Pemenang'} Merajai Monopoli!
          </h2>
          {gameState.winReason && (
            <p className="mt-1 inline-block rounded-full bg-emerald-100 border border-emerald-300 px-3 py-0.5 text-xs font-extrabold text-emerald-900">
              {gameState.winReason}
            </p>
          )}
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Total {gameState.roundNumber} ronde dimainkan.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-bold">Pemain</th>
                <th className="px-3 py-2 font-bold text-right">Kas</th>
                <th className="px-3 py-2 font-bold text-right">Kekayaan Bersih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ranked.map(({ player, netWorth }) => {
                const tok = MONOPOLY_TOKENS[player.tokenIndex % MONOPOLY_TOKENS.length];
                const isWinner = player.id === gameState.winnerId;
                return (
                  <tr
                    key={player.id}
                    className={isWinner ? 'bg-emerald-50 font-bold' : 'bg-white'}
                  >
                    <td className="px-3 py-2 flex items-center gap-2">
                      <span
                        style={{ backgroundColor: tok.bg }}
                        className="h-5 w-5 rounded-full inline-flex items-center justify-center text-[10px] font-black text-white shrink-0"
                      >
                        {tok.symbol}
                      </span>
                      <span className={player.bankrupt ? 'line-through text-slate-400' : ''}>
                        {player.name}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">
                      {player.bankrupt ? 'Bangkrut' : `$${player.cash}`}
                    </td>
                    <td className="px-3 py-2 text-right font-extrabold text-slate-900">
                      ${netWorth}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-2">
          {isHost ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className="w-full min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-sm font-extrabold text-white shadow-sm cursor-pointer"
            >
              Main Lagi
            </button>
          ) : (
            <p className="text-center text-xs text-slate-600 py-1">
              Menunggu Host memulai permainan baru...
            </p>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            Keluar ke Lobi
          </button>
        </div>
      </div>
    </div>
    </GameResultSplash>
  );
}
