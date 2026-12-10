import type { SanitizedGameState, SequenceFinishReason, TeamColor } from '../types/game';
import { TEAM_LABELS } from '../types/game';
import { getTeamsForCount } from '../game/rules';
import { GameResultSplash } from './GameResultSplash';

interface GameOverModalProps {
  state: SanitizedGameState;
  isHost: boolean;
  onReturnToWaitingRoom: () => void;
  onLeaveRoom: () => void;
}

const WINNER_BADGE: Record<TeamColor, string> = {
  blue: 'bg-[#1E40AF] text-white',
  green: 'bg-[#16A34A] text-white',
  red: 'bg-[#DC2626] text-white',
};

const TEAM_DOT: Record<TeamColor, string> = {
  blue: 'bg-[#1E40AF]',
  green: 'bg-[#16A34A]',
  red: 'bg-[#DC2626]',
};

function describeFinishReason(
  state: SanitizedGameState,
  reason: SequenceFinishReason | null,
): string {
  if (state.winMode === 'exhaust') {
    const prefix =
      reason === 'board_full'
        ? 'Papan sudah penuh.'
        : reason === 'cards_exhausted'
          ? 'Seluruh kartu telah habis dimainkan.'
          : 'Tidak ada langkah valid tersisa.';
    if (state.winnerTeam) {
      return `${prefix} ${TEAM_LABELS[state.winnerTeam]} unggul dengan Sequence terbanyak.`;
    }
    return `${prefix} Semua tim mencatat jumlah Sequence yang sama.`;
  }

  return state.winnerTeam
    ? `${TEAM_LABELS[state.winnerTeam]} berhasil menyelesaikan ${state.targetSequences} Sequence lebih dulu.`
    : 'Permainan telah selesai.';
}

export function GameOverModal({
  state,
  isHost,
  onReturnToWaitingRoom,
  onLeaveRoom,
}: GameOverModalProps) {
  if (state.phase !== 'finished') return null;

  const teams = getTeamsForCount(state.teamCount);
  const winners = state.winnerTeam
    ? state.players.filter((p) => p.team === state.winnerTeam)
    : [];
  const myPlayer = state.players.find((p) => p.id === state.myPlayerId);
  const didIWin = Boolean(state.winnerTeam && myPlayer?.team === state.winnerTeam);

  return (
    <GameResultSplash
      eventKey={`seq-${state.winnerTeam ?? 'draw'}-${state.sequences.length}-${state.finishReason ?? ''}`}
      outcome={!state.winnerTeam ? 'draw' : didIWin ? 'victory' : 'defeat'}
      sublabel={state.winnerTeam ? 'Juara Pertandingan Sequence' : 'Pertandingan Imbang'}
      winnerName={state.winnerTeam ? TEAM_LABELS[state.winnerTeam] : 'Hasil Seri'}
      badgeText={winners.length > 0 ? winners.map((p) => p.name).join(', ') : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-over-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      >
        <div className="card-flip-in w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-lg p-6 space-y-4">
        <div className="space-y-2">
          <span
            className={`inline-block text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded ${
              state.winnerTeam ? WINNER_BADGE[state.winnerTeam] : 'bg-slate-700 text-white'
            }`}
          >
            {state.winnerTeam ? `${TEAM_LABELS[state.winnerTeam]} Menang` : 'Hasil Seri'}
          </span>
          <h2 id="game-over-title" className="text-xl font-bold text-[#183B56]">
            {state.winnerTeam
              ? didIWin
                ? 'Selamat, Tim Anda Menang!'
                : 'Permainan Selesai'
              : 'Pertandingan Berakhir Seri!'}
          </h2>
          <p className="text-sm text-slate-600">
            {describeFinishReason(state, state.finishReason)}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Skor Akhir Sequence
          </p>
          <div className="grid grid-cols-2 gap-2">
            {teams.map((team) => {
              const score = state.sequences.filter((s) => s.team === team).length;
              return (
                <div
                  key={team}
                  className="flex items-center justify-between rounded-md bg-white border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#183B56]">
                    <span className={`w-2.5 h-2.5 rounded-full ${TEAM_DOT[team]}`} />
                    {TEAM_LABELS[team]}
                  </span>
                  <span className="font-bold text-[#183B56] tabular-nums">{score}</span>
                </div>
              );
            })}
          </div>
        </div>

        {winners.length > 0 && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
              Anggota Tim Pemenang
            </p>
            <p className="text-sm font-semibold text-[#183B56]">
              {winners.map((p) => p.name).join(', ')}
            </p>
          </div>
        )}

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
    </GameResultSplash>
  );
}
