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

const modes = [
  { id: 'move', label: 'Gerak Bidak', shortLabel: 'Gerak Bidak', icon: 'M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-2 7-2 6m6-6 2 6M7 20v-3h10v3z' },
  { id: 'H', label: 'Tembok Horizontal', shortLabel: 'Horizontal', icon: 'M3 9h18v6H3zM9 9v6m6-6v6' },
  { id: 'V', label: 'Tembok Vertikal', shortLabel: 'Vertikal', icon: 'M9 3h6v18H9zM9 9h6m-6 6h6' },
] as const;

export function Controls({
  isMyTurn, isPlaying, wallsLeft, actionMode, pendingWall,
  onChangeMode, onConfirmPendingWall, onCancelPendingWall,
}: ControlsProps) {
  return (
    <footer className="game-dock relative z-20 shrink-0 border-t px-2.5 pt-2.5 pb-[max(.65rem,env(safe-area-inset-bottom))]">
      {isMyTurn && isPlaying && pendingWall && (
        <div className="pointer-events-none absolute inset-x-2 bottom-full mb-2 flex justify-center">
          <div className="game-panel pointer-events-auto grid w-full max-w-xs gap-2 p-2.5">
            <p role="status" className={`text-center text-sm font-bold ${pendingWall.valid ? 'text-emerald-800' : 'text-red-800'}`}>
              {pendingWall.valid
                ? `Tembok ${pendingWall.orientation === 'H' ? 'horizontal' : 'vertikal'} di (${pendingWall.r + 1}, ${pendingWall.c + 1})`
                : 'Tembok tidak bisa dipasang di sini'}
            </p>
            <div className="flex gap-2">
              {pendingWall.valid && (
                <button type="button" onClick={onConfirmPendingWall}
                  className="min-h-11 flex-1 rounded-lg bg-emerald-800 px-3 text-sm font-bold text-white hover:bg-emerald-900">
                  Pasang Tembok
                </button>
              )}
              <button type="button" onClick={onCancelPendingWall}
                className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-800 hover:bg-slate-100">
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="quoridor-modes mx-auto max-w-2xl" role="group" aria-label="Aksi Quoridor">
        {modes.map(({ id, label, shortLabel, icon }) => (
          <button key={id} type="button" className="quoridor-mode"
            data-wall={id === 'move' ? undefined : ''}
            disabled={!isMyTurn || !isPlaying || (id !== 'move' && wallsLeft <= 0)}
            aria-pressed={actionMode === id && isMyTurn && isPlaying}
            aria-label={label} onClick={() => onChangeMode(id)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon} />
            </svg>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
    </footer>
  );
}
