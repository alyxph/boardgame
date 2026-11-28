import type { SanitizedGameState, TeamColor } from '../types/game';
import { TEAM_LABELS } from '../types/game';

interface GameOverModalProps {
  state: SanitizedGameState;
  isHost: boolean;
  onReturnToWaitingRoom: () => void;
  onLeaveRoom: () => void;
}

const WINNER_BADGE: Record<TeamColor, string> = {
  blue: 'bg-[#1D63DC] text-white',
  green: 'bg-[#15803D] text-white',
  red: 'bg-[#DC2626] text-white',
};

export function GameOverModal({
  state,
  isHost,
  onReturnToWaitingRoom,
  onLeaveRoom,
}: GameOverModalProps) {
  if (!state.winnerTeam) return null;

  const winners = state.players.filter((p) => p.team === state.winnerTeam);
  const myPlayer = state.players.find((p) => p.id === state.myPlayerId);
  const didIWin = myPlayer?.team === state.winnerTeam;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-over-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-lg p-6 space-y-4">
        <div className="space-y-2">
          <span
            className={`inline-block text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded ${WINNER_BADGE[state.winnerTeam]}`}
          >
            {TEAM_LABELS[state.winnerTeam]} Menang
          </span>
          <h2 id="game-over-title" className="text-xl font-bold text-[#183B56]">
            {didIWin ? 'Selamat, Tim Anda Menang!' : 'Permainan Selesai'}
          </h2>
          <p className="text-sm text-slate-600">
            {TEAM_LABELS[state.winnerTeam]} berhasil menyelesaikan{' '}
            <strong>{state.targetSequences} Sequence</strong> lebih dulu.
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Anggota Tim Pemenang
          </p>
          <p className="text-sm font-semibold text-[#183B56]">
            {winners.map((p) => p.name).join(', ')}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          {isHost ? (
            <button
              type="button"
              onClick={onReturnToWaitingRoom}
              className="flex-1 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-semibold py-2.5 px-4 transition-colors"
            >
              Main Lagi (Ruang Tunggu)
            </button>
          ) : (
            <p className="flex-1 text-xs text-slate-500 self-center">
              Menunggu Host memulai ulang permainan...
            </p>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="rounded-lg border border-slate-300 hover:bg-slate-50 text-[#183B56] text-sm font-semibold py-2.5 px-4 transition-colors"
          >
            Keluar Room
          </button>
        </div>
      </div>
    </div>
  );
}
