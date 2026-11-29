import { useState } from 'react';
import type { BoardTheme, CheckersState, PieceColor } from '../types';

interface ControlsProps {
  state: CheckersState;
  myColor: PieceColor | null;
  isHost: boolean;
  theme: BoardTheme;
  onThemeChange: (theme: BoardTheme) => void;
  onToggleForcedCapture?: (enabled: boolean) => void;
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
  isHost,
  theme,
  onThemeChange,
  onToggleForcedCapture,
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
    <div className="bg-[#fffefa] rounded-xl border border-[#dfdfd5] p-3 space-y-2.5 shadow-xs">
      <div>
        <span className="block text-[11px] font-bold uppercase tracking-wide text-[#53635a] mb-1.5">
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
                  ? 'bg-[#e6f1e8] border-[#3d6b57] text-[#193e30]'
                  : 'bg-[#faf9f4] border-[#dfdfd5] text-[#182621] hover:bg-[#eff3ec]',
              ].join(' ')}
            >
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#dfdfd5]">
        <span className="text-[11px] font-bold uppercase tracking-wide text-[#53635a]">
          Wajib Makan
        </span>
        {isHost && onToggleForcedCapture ? (
          <div className="grid grid-cols-2 gap-1 w-[112px]">
            {([false, true] as const).map((val) => {
              const active = state.settings.forcedCapture === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  disabled={!isPlaying || Boolean(state.multiJump)}
                  aria-pressed={active}
                  onClick={() => onToggleForcedCapture(val)}
                  className={[
                    'py-1 px-2 rounded-lg text-xs font-bold border transition-colors disabled:opacity-50',
                    active
                      ? 'bg-[#e6f1e8] border-[#3d6b57] text-[#193e30]'
                      : 'bg-[#faf9f4] border-[#dfdfd5] text-[#182621] hover:bg-[#eff3ec]',
                  ].join(' ')}
                >
                  {val ? 'On' : 'Off'}
                </button>
              );
            })}
          </div>
        ) : (
          <span
            className={[
              'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
              state.settings.forcedCapture
                ? 'bg-[#e6f1e8] border-[#3d6b57] text-[#193e30]'
                : 'bg-[#faf9f4] border-[#dfdfd5] text-[#53635a]',
            ].join(' ')}
          >
            {state.settings.forcedCapture ? 'On' : 'Off'}
          </span>
        )}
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
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#dfdfd5]">
          <button
            type="button"
            disabled={Boolean(state.drawOffer)}
            onClick={onOfferDraw}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#cbd5cd] bg-[#faf9f4] hover:bg-[#eaf1eb] disabled:opacity-50 text-[#214a3f] text-xs font-bold"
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
                className="min-h-[38px] px-2 py-1.5 rounded-lg border border-[#cbd5cd] bg-[#fffefa] text-[#182621] text-xs font-bold"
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
