import { useState } from 'react';
import type { BoardTheme, CheckersState, PieceColor } from '../types';

interface ControlsProps {
  state: CheckersState;
  myColor: PieceColor | null;
  theme: BoardTheme;
  onThemeChange: (theme: BoardTheme) => void;
  onOfferDraw: () => void;
  onRespondDraw: (accept: boolean) => void;
  onResign: () => void;
}

const THEME_LABELS: Record<BoardTheme, string> = {
  cyan: 'Biru Sian',
  wood: 'Kayu',
  slate: 'Slate',
};

export function Controls({
  state,
  myColor,
  theme,
  onThemeChange,
  onOfferDraw,
  onRespondDraw,
  onResign,
}: ControlsProps) {
  const [confirmResign, setConfirmResign] = useState(false);

  const isPlaying = state.phase === 'playing';
  const pendingFromOpponent = Boolean(
    state.drawOffer && myColor && state.drawOffer.fromColor !== myColor,
  );
  const pendingFromMe = Boolean(
    state.drawOffer && myColor && state.drawOffer.fromColor === myColor,
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3">
      <div>
        <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
          Tema Papan
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['cyan', 'wood', 'slate'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onThemeChange(t)}
              className={[
                'py-1.5 px-2 rounded-lg text-xs font-bold border transition-colors',
                theme === t
                  ? 'bg-[#183B56] border-[#183B56] text-white'
                  : 'bg-slate-50 border-slate-200 text-[#183B56] hover:bg-slate-100',
              ].join(' ')}
            >
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {isPlaying && pendingFromOpponent && state.drawOffer && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
          <p className="text-xs font-bold text-amber-950">
            {state.drawOffer.fromName} menawarkan hasil Seri.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onRespondDraw(true)}
              className="py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
            >
              Terima Seri
            </button>
            <button
              type="button"
              onClick={() => onRespondDraw(false)}
              className="py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold"
            >
              Tolak
            </button>
          </div>
        </div>
      )}

      {isPlaying && pendingFromMe && (
        <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
          Menunggu respons tawaran seri dari lawan...
        </p>
      )}

      {isPlaying && (
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={Boolean(state.drawOffer)}
            onClick={onOfferDraw}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-[#183B56] text-xs font-bold"
          >
            Tawarkan Seri
          </button>

          {confirmResign ? (
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmResign(false);
                  onResign();
                }}
                className="min-h-[38px] px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Ya
              </button>
              <button
                type="button"
                onClick={() => setConfirmResign(false)}
                className="min-h-[38px] px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResign(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
            >
              Menyerah
            </button>
          )}
        </div>
      )}
    </div>
  );
}
