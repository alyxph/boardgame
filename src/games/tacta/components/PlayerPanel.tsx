import { TACTA_COLOR_META, type TactaPlayStyle, type TactaPublicPlayer } from '../types';

interface PlayerPanelProps {
  players: readonly TactaPublicPlayer[];
  currentTurnIndex: number;
  playStyle?: TactaPlayStyle;
  myPlayerId: string;
  canInspectDots: boolean;
  highlightedPlayerId: string | null;
  onHighlightPlayer: (playerId: string | null) => void;
}

export function PlayerPanel({
  players,
  currentTurnIndex,
  playStyle = 'standard',
  myPlayerId,
  canInspectDots,
  highlightedPlayerId,
  onHighlightPlayer,
}: PlayerPanelProps) {
  return (
    <section
      aria-label="Daftar pemain"
      className="shrink-0 bg-white border-b border-slate-200 px-3 py-2"
    >
      <div className="max-w-6xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar">
        {playStyle === 'free_play' && (
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-extrabold text-amber-900">
            Mode Bebas
          </span>
        )}
        {players.map((player, idx) => {
          const isTurn =
            playStyle === 'free_play'
              ? player.remainingCards > 0
              : idx === currentTurnIndex;
          const isMe = player.id === myPlayerId;
          const isHighlighted = highlightedPlayerId === player.id;
          const meta = TACTA_COLOR_META[player.color];

          return (
            <button
              key={player.id}
              type="button"
              disabled={!canInspectDots}
              onMouseEnter={() => {
                if (canInspectDots) onHighlightPlayer(player.id);
              }}
              onMouseLeave={() => {
                if (canInspectDots && highlightedPlayerId === player.id) {
                  onHighlightPlayer(null);
                }
              }}
              onClick={() => {
                if (!canInspectDots) return;
                onHighlightPlayer(isHighlighted ? null : player.id);
              }}
              className={[
                'flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left shrink-0 transition-colors',
                isTurn
                  ? 'border-[#183B56] bg-slate-100 ring-1 ring-[#183B56]'
                  : 'border-slate-200 bg-slate-50',
                isHighlighted ? 'ring-2 ring-cyan-500' : '',
                !canInspectDots ? 'cursor-default' : 'hover:bg-slate-100',
              ].join(' ')}
            >
              <span className={`w-3 h-3 rounded-full shrink-0 ${meta.dotClass}`} />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-extrabold text-[#183B56] truncate max-w-[7.5rem]">
                    {player.name}
                  </span>
                  {isMe && (
                    <span className="text-[10px] font-bold px-1 rounded bg-slate-200 text-slate-700">
                      Anda
                    </span>
                  )}
                  {player.isBot && (
                    <span className="text-[10px] font-bold px-1 rounded bg-amber-100 text-amber-800">
                      Bot
                    </span>
                  )}
                  {!player.connected && (
                    <span className="text-[10px] font-bold px-1 rounded bg-red-100 text-red-700">
                      Off
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-600 font-medium">
                  <span>{player.remainingCards} kartu</span>
                  {player.score !== null && (
                    <span className="font-bold text-[#183B56]">
                      {player.score} poin
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
