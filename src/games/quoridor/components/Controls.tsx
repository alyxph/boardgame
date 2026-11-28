import type { ActionMode, PendingWall } from './Board3D';

interface ControlsProps {
  isMyTurn: boolean;
  isPlaying: boolean;
  wallsLeft: number;
  actionMode: ActionMode;
  pendingWall: PendingWall | null;
  onChangeMode: (mode: ActionMode) => void;
  onConfirmPendingWall: () => void;
  onCancelPendingWall: () => void;
}

export function Controls({
  isMyTurn,
  isPlaying,
  wallsLeft,
  actionMode,
  pendingWall,
  onChangeMode,
  onConfirmPendingWall,
  onCancelPendingWall,
}: ControlsProps) {
  return (
            <footer className="relative shrink-0 bg-white border-t border-slate-200 px-3 py-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] z-20">
              {isMyTurn && isPlaying && pendingWall && (
                <div className="pointer-events-none absolute bottom-full left-2 right-2 mb-2 z-30 flex justify-center">
                  <div className="pointer-events-auto max-w-xl bg-white/95 backdrop-blur-xs border border-slate-200 shadow-lg rounded-xl px-3 py-2 flex items-center justify-center gap-2 flex-wrap">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg ${pendingWall.valid
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                    >
                      {pendingWall.valid
                        ? `Tembok ${pendingWall.orientation === 'H' ? 'Horizontal' : 'Vertikal'
                        } (${pendingWall.r + 1},${pendingWall.c + 1}) siap dipasang`
                        : 'Posisi tembok ilegal / memblokir jalan'}
                    </span>
                    {pendingWall.valid && (
                      <button
                        type="button"
                        onClick={onConfirmPendingWall}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold transition-colors"
                      >
                        Pasang Tembok
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onCancelPendingWall}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}

              <div className="max-w-3xl mx-auto space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!isMyTurn || !isPlaying}
                    onClick={() => onChangeMode('move')}
                    className={[
                      'min-h-[42px] rounded-xl text-xs sm:text-sm font-bold border transition-colors',
                      actionMode === 'move' && isMyTurn
                        ? 'bg-[#183B56] border-[#183B56] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#183B56] hover:bg-slate-100 disabled:opacity-50',
                    ].join(' ')}
                  >
                    Gerak Bidak
                  </button>

                  <button
                    type="button"
                    disabled={!isMyTurn || !isPlaying || wallsLeft <= 0}
                    onClick={() => onChangeMode('H')}
                    className={[
                      'min-h-[42px] rounded-xl text-xs sm:text-sm font-bold border transition-colors',
                      actionMode === 'H' && isMyTurn
                        ? 'bg-[#B45309] border-[#92400E] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#183B56] hover:bg-slate-100 disabled:opacity-50',
                    ].join(' ')}
                  >
                    Tembok Horizontal
                  </button>

                  <button
                    type="button"
                    disabled={!isMyTurn || !isPlaying || wallsLeft <= 0}
                    onClick={() => onChangeMode('V')}
                    className={[
                      'min-h-[42px] rounded-xl text-xs sm:text-sm font-bold border transition-colors',
                      actionMode === 'V' && isMyTurn
                        ? 'bg-[#B45309] border-[#92400E] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#183B56] hover:bg-slate-100 disabled:opacity-50',
                    ].join(' ')}
                  >
                    Tembok Vertikal
                  </button>
                </div>

                <p className="hidden sm:block text-[11px] text-slate-500 text-center">
                  Geser/drag papan untuk memutar sudut pandang • Shortcut: <strong>R</strong> putar
                  tembok, <strong>V</strong> ganti sudut kamera (2.5D / Atas).
                </p>
              </div>
            </footer>
            );
}
