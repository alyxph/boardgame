import { getAllowedDirections } from '../boardTransitions';
import {
  MARRAKECH_COLOR_META,
  type Coord,
  type Direction,
  type MarrakechState,
} from '../types';

interface MarrakechControlsProps {
  state: MarrakechState;
  isMyTurn: boolean;
  firstCell: Coord | null;
  secondCell: Coord | null;
  onChooseDirection: (dir: Direction) => void;
  onRollDice: () => void;
  onConfirmRug: () => void;
  onResetRugSelection: () => void;
}

const DIR_SHORT_ARROW: Record<Direction, string> = {
  UP: '↑ Atas',
  DOWN: '↓ Bawah',
  LEFT: '← Kiri',
  RIGHT: '→ Kanan',
};

export function MarrakechControls({
  state,
  isMyTurn,
  firstCell,
  secondCell,
  onChooseDirection,
  onRollDice,
  onConfirmRug,
  onResetRugSelection,
}: MarrakechControlsProps) {
  const activePlayer = state.players[state.currentTurnIndex] ?? null;
  const activeColor = activePlayer ? MARRAKECH_COLOR_META[activePlayer.color] : null;
  const { straight, left, right } = getAllowedDirections(state.assam.dir);

  const phaseText =
    state.phase !== 'playing'
      ? 'Permainan berakhir.'
      : !isMyTurn
        ? 'Menunggu langkah pemain aktif...'
        : state.turnPhase === 'CHOOSE_DIRECTION'
          ? 'Pilih arah hadap Assam (lurus, kiri 90°, atau kanan 90°).'
          : state.turnPhase === 'ROLL_DICE'
            ? 'Lempar dadu untuk menggerakkan Assam.'
            : !firstCell
              ? 'Ketuk petak ber-highlight di sekitar Assam untuk karpet 1×2.'
              : !secondCell
                ? 'Ketuk petak kedua berwarna hijau yang bersebelahan.'
                : 'Konfirmasi pemasangan karpet 1×2 Anda.';

  return (
    <section
      aria-label="Kontrol Giliran Marrakech"
      className={[
        'bg-white border-t border-slate-200 px-3 py-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] lg:rounded-xl lg:border lg:p-4 lg:shadow-xs space-y-2',
        isMyTurn && state.phase === 'playing' ? 'border-t-2 border-t-[#183B56]' : '',
      ].join(' ')}
    >
      {/* Baris status giliran & dadu terakhir */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-[28px]">
        <div className="justify-self-start text-[11px] font-semibold text-slate-600">
          {state.lastRollEvent && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[#183B56] font-bold">
              Dadu: {state.lastRollEvent.roll}
            </span>
          )}
        </div>

        <div className="justify-self-center">
          {state.phase !== 'playing' ? (
            <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
              Selesai
            </span>
          ) : isMyTurn ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#183B56] text-white text-xs font-extrabold uppercase tracking-wide"
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${activeColor?.bg ?? 'bg-amber-400'} ring-1 ring-white/80`}
              />
              GILIRAN ANDA
            </span>
          ) : activePlayer ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#183B56] text-xs font-bold"
            >
              <span
                className={`w-2 h-2 rounded-full ${activeColor?.bg ?? 'bg-slate-400'}`}
              />
              Giliran {activePlayer.name}
            </span>
          ) : null}
        </div>

        <div className="justify-self-end text-[11px] font-bold text-[#183B56]">
          {activePlayer && state.phase === 'playing' && (
            <span>Sisa karpet: {activePlayer.rugsLeft}</span>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-600 text-center">{phaseText}</p>

      {/* Tombol Aksi Sesuai Fase */}
      {isMyTurn && state.phase === 'playing' && (
        <div className="flex items-center justify-center flex-wrap gap-2">
          {state.turnPhase === 'CHOOSE_DIRECTION' && (
            <>
              <button
                type="button"
                onClick={() => onChooseDirection(left)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#183B56] text-xs font-bold transition-colors"
              >
                Belok Kiri ({DIR_SHORT_ARROW[left]})
              </button>
              <button
                type="button"
                onClick={() => onChooseDirection(straight)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-xs font-extrabold transition-colors"
              >
                Lurus ({DIR_SHORT_ARROW[straight]})
              </button>
              <button
                type="button"
                onClick={() => onChooseDirection(right)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#183B56] text-xs font-bold transition-colors"
              >
                Belok Kanan ({DIR_SHORT_ARROW[right]})
              </button>
            </>
          )}

          {state.turnPhase === 'ROLL_DICE' && (
            <button
              type="button"
              onClick={onRollDice}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-extrabold shadow-xs transition-colors"
            >
              Lempar Dadu (1–4)
            </button>
          )}

          {state.turnPhase === 'PLACE_RUG' && (
            <>
              {firstCell && secondCell && (
                <button
                  type="button"
                  onClick={onConfirmRug}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#134E4A] text-white text-xs font-extrabold transition-colors"
                >
                  Konfirmasi Pasang Karpet
                </button>
              )}
              {firstCell && (
                <button
                  type="button"
                  onClick={onResetRugSelection}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                >
                  Ulangi Pilihan
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
