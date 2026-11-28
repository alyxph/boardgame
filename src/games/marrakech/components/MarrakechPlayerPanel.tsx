import { BOARD_SIZE } from '../boardTransitions';
import { MARRAKECH_COLOR_META, type MarrakechState } from '../types';

interface MarrakechPlayerPanelProps {
  state: MarrakechState;
  myPlayerId: string;
}

export function MarrakechPlayerPanel({
  state,
  myPlayerId,
}: MarrakechPlayerPanelProps) {
  const tileCounts: Record<string, number> = {};
  for (const p of state.players) {
    tileCounts[p.id] = 0;
  }
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (cell && tileCounts[cell.ownerId] !== undefined) {
        tileCounts[cell.ownerId] += 1;
      }
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
          Daftar Pemain
        </h2>
        <span className="text-[11px] font-semibold text-slate-500">
          {state.players.length} Pemain
        </span>
      </div>

      <div className="space-y-2">
        {state.players.map((p, idx) => {
          const meta = MARRAKECH_COLOR_META[p.color];
          const isTurn =
            state.phase === 'playing' && idx === state.currentTurnIndex && !p.eliminated;
          const visible = tileCounts[p.id] ?? 0;

          return (
            <div
              key={p.id}
              className={[
                'rounded-xl border p-2.5 space-y-1.5 transition-colors',
                p.eliminated
                  ? 'bg-slate-100 border-slate-200 opacity-60'
                  : isTurn
                    ? 'bg-amber-50/70 border-amber-400'
                    : 'bg-slate-50 border-slate-200',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-3 h-3 rounded-sm shrink-0 ${meta.bg}`} />
                  <span className="text-xs font-bold text-[#183B56] truncate">
                    {p.name}
                  </span>
                  {p.id === myPlayerId && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                      Anda
                    </span>
                  )}
                  {p.isBot && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      Bot
                    </span>
                  )}
                  {p.eliminated && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                      Bangkrut
                    </span>
                  )}
                </div>

                {isTurn && (
                  <span className="text-[10px] font-extrabold uppercase text-[#183B56] bg-amber-200 px-1.5 py-0.5 rounded">
                    Aktif
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 text-[11px] tabular-nums text-slate-700">
                <div className="bg-white rounded border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-[9px] uppercase text-slate-400">Dirham</span>
                  <span className="font-extrabold text-[#183B56]">{p.dirhams}</span>
                </div>
                <div className="bg-white rounded border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-[9px] uppercase text-slate-400">Karpet</span>
                  <span className="font-extrabold text-[#183B56]">{p.rugsLeft}</span>
                </div>
                <div className="bg-white rounded border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-[9px] uppercase text-slate-400">Petak</span>
                  <span className="font-extrabold text-[#183B56]">{visible}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
