import { GameResultSplash } from '../../../components/GameResultSplash';
import { CHECKERS_COLOR_LABEL, type CheckersState, type PieceColor } from '../types';

interface GameOverModalProps {
  state: CheckersState;
  myColor: PieceColor | null;
  isHost: boolean;
  onRematch: () => void;
  onLeave: () => void;
}

const END_REASON_TEXT: Record<NonNullable<CheckersState['endReason']>, string> = {
  no_pieces: 'Seluruh bidak lawan habis dimakan.',
  no_moves: 'Lawan tidak memiliki langkah legal yang tersisa.',
  resign: 'Salah satu pemain menyatakan menyerah.',
  timeout: 'Waktu giliran habis.',
  draw_40_moves: '40 langkah beruntun hanya menggeser Raja tanpa makan/gerak bidak biasa.',
  draw_threefold: 'Posisi papan yang sama terulang 3 kali.',
  draw_agreed: 'Kedua pemain menyetujui hasil seri.',
};

export function GameOverModal({
  state,
  myColor,
  isHost,
  onRematch,
  onLeave,
}: GameOverModalProps) {
  if (state.phase !== 'finished') return null;

  const winnerPlayer = state.winnerColor
    ? state.players.find((p) => p.color === state.winnerColor) ?? null
    : null;
  const didWin = Boolean(state.winnerColor && myColor === state.winnerColor);
  const title = state.isDraw
    ? 'Permainan Seri!'
    : didWin
      ? 'Anda Menang!'
      : winnerPlayer
        ? `${winnerPlayer.name} Menang!`
        : 'Permainan Selesai';

  const reasonText = state.endReason ? END_REASON_TEXT[state.endReason] : '';

  return (
    <GameResultSplash
      eventKey={`chk-${state.winnerColor ?? 'draw'}-${state.endReason ?? ''}-${state.capturedByColor.black}-${state.capturedByColor.white}`}
      outcome={state.isDraw ? 'draw' : didWin ? 'victory' : 'defeat'}
      sublabel={state.isDraw ? 'Pertandingan Imbang' : 'Juara Checkers'}
      winnerName={state.isDraw ? 'Hasil Seri' : (winnerPlayer?.name ?? 'Pemenang')}
      badgeText={
        state.winnerColor ? `Bidak ${CHECKERS_COLOR_LABEL[state.winnerColor]}` : undefined
      }
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chk-gameover-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      >
        <div className="card-flip-in w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-5">
        <div className="text-center space-y-1.5">
          <span
            className={`inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
              state.isDraw
                ? 'bg-slate-100 text-slate-700'
                : didWin
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            {state.isDraw
              ? 'Hasil Imbang'
              : `Pemenang: Bidak ${CHECKERS_COLOR_LABEL[state.winnerColor!]}`}
          </span>
          <h2 id="chk-gameover-title" className="text-2xl font-extrabold text-[#183B56]">
            {title}
          </h2>
          {reasonText && <p className="text-sm text-slate-600">{reasonText}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {state.players.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"
            >
              <div className="flex items-center justify-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`w-3 h-3 rounded-full border ${
                    p.color === 'black'
                      ? 'bg-slate-900 border-slate-700'
                      : 'bg-white border-slate-400'
                  }`}
                />
                <span className="text-xs font-bold text-[#183B56] truncate">
                  {p.name}
                </span>
              </div>
              <p className="text-lg font-extrabold text-[#183B56] mt-1">
                +{state.capturedByColor[p.color]}
              </p>
              <p className="text-[11px] text-slate-500">bidak dimakan</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onRematch}
            className="flex-1 min-h-[44px] rounded-xl bg-[#214a3f] hover:bg-[#15382e] text-white text-sm font-bold py-2.5 px-4 transition-colors"
          >
            {isHost ? 'Main Lagi (Tukar Warna)' : 'Minta Main Lagi'}
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="min-h-[44px] rounded-xl border border-slate-300 hover:bg-slate-50 text-[#183B56] text-sm font-bold py-2.5 px-4"
          >
            Keluar
          </button>
        </div>
      </div>
      </div>
    </GameResultSplash>
  );
}
