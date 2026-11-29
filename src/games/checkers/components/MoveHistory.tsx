import type { MoveHistoryEntry } from '../types';

interface MoveHistoryProps {
  history: readonly MoveHistoryEntry[];
}

export function MoveHistory({ history }: MoveHistoryProps) {
  return (
    <div className="bg-[#fffefa] rounded-xl border border-[#dfdfd5] p-3.5 space-y-2 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wide text-[#182621]">
          Riwayat Langkah
        </h2>
        <span className="text-[11px] font-semibold text-[#53635a]">
          {history.length} giliran
        </span>
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-[#67756d] italic">Belum ada langkah.</p>
      ) : (
        <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
          {[...history].reverse().map((item) => (
            <div
              key={`${item.moveNumber}-${item.notation}`}
              className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#efeee6] last:border-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-mono text-[#67756d] w-6 shrink-0">
                  {item.moveNumber}.
                </span>
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-full shrink-0 border ${
                    item.color === 'black'
                      ? 'bg-slate-900 border-slate-700'
                      : 'bg-white border-slate-400'
                  }`}
                />
                <span className="font-mono font-bold text-[#182621] truncate">
                  {item.notation}
                </span>
              </div>
              {item.capturedCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                  +{item.capturedCount}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
