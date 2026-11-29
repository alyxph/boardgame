import { QUORIDOR_COLOR_META, type QuoridorState } from '../types';

interface PlayerStatusProps {
  state: QuoridorState;
  myPlayerId: string;
}

export function PlayerStatus({ state, myPlayerId }: PlayerStatusProps) {
  return (
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto" role="group" aria-label="Pemain dan sisa tembok" tabIndex={0}>
        {state.players.map((p, idx) => {
          const meta = QUORIDOR_COLOR_META[p.color];
          const isActive =
            state.phase === 'playing' && idx === state.currentTurnIndex;
          return (
            <div
              key={p.id}
              className={[
                'shrink-0 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition-colors',
                isActive
                  ? 'bg-amber-50 border-amber-400 font-bold text-[#183B56]'
                  : 'bg-white border-slate-200 text-slate-700',
                !p.connected && !p.isBot ? 'opacity-55' : '',
              ].join(' ')}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
              <span className="truncate max-w-[74px] sm:max-w-[110px]">
                {p.name}
                {p.id === myPlayerId && p.name !== 'Anda' ? ' (Anda)' : ''}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#183B56] font-extrabold tabular-nums" title={`${p.wallsLeft} tembok tersisa`}>
                {p.wallsLeft} T
              </span>
            </div>
          );
        })}
      </div>
      );
}
