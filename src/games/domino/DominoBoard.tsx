import { DominoTileBack, DominoTileView } from './DominoTileView';
import {
  DOMINO_TEAM_LABELS,
  type DominoPlayerPublic,
  type DominoSanitizedState,
  type DominoSide,
  type DominoTile,
  type PlacedDomino,
} from './types';
import { getPlayableSides } from './rules';

interface DominoBoardProps {
  state: DominoSanitizedState;
  selectedTile: DominoTile | null;
  isMyTurn: boolean;
  onPlayOnSide: (side: DominoSide) => void;
}

const TILES_PER_ROW = 5;

function chunkBoardRows(board: PlacedDomino[], size: number): PlacedDomino[][] {
  const rows: PlacedDomino[][] = [];
  for (let i = 0; i < board.length; i += size) {
    rows.push(board.slice(i, i + size));
  }
  return rows;
}

function SeatBadge({
  player,
  isActive,
}: {
  player: DominoPlayerPublic;
  isActive: boolean;
}) {
  const teamDot =
    player.team === 'blue'
      ? 'bg-[#3B82F6]'
      : player.team === 'green'
        ? 'bg-[#22C55E]'
        : 'bg-slate-300';

  return (
    <div
      className={[
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-all max-w-full',
        isActive
          ? 'bg-amber-400/20 border-amber-300 text-white shadow-xs'
          : 'bg-white/10 border-white/15 text-slate-200',
        !player.connected && !player.isBot ? 'opacity-60' : '',
      ].join(' ')}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${teamDot}`} />
      <span className="font-semibold truncate max-w-[90px] sm:max-w-[120px]">
        {player.name}
      </span>
      {player.isBot && (
        <span className="text-[9px] uppercase font-bold px-1 rounded bg-white/15 text-amber-200">
          Bot
        </span>
      )}
      {player.team && (
        <span className="hidden sm:inline text-[10px] text-slate-300">
          ({DOMINO_TEAM_LABELS[player.team]})
        </span>
      )}
      <span className="ml-0.5 pl-1 border-l border-white/15">
        <DominoTileBack count={player.handCount} />
      </span>
    </div>
  );
}

function DropZoneButton({
  side,
  endValue,
  onClick,
}: {
  side: DominoSide;
  endValue: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#102A43] text-[11px] font-extrabold shadow-md ring-2 ring-amber-200 animate-pulse shrink-0 transition-transform active:scale-95"
    >
      {side === 'left' ? `← Kiri (${endValue})` : `Kanan (${endValue}) →`}
    </button>
  );
}

export function DominoBoard({
  state,
  selectedTile,
  isMyTurn,
  onPlayOnSide,
}: DominoBoardProps) {
  const myIdx = state.players.findIndex((p) => p.id === state.myPlayerId);
  const rotatedOpponents: DominoPlayerPublic[] = [];
  if (myIdx !== -1) {
    for (let offset = 1; offset < state.players.length; offset++) {
      rotatedOpponents.push(state.players[(myIdx + offset) % state.players.length]);
    }
  } else {
    rotatedOpponents.push(...state.players);
  }

  const playableSides =
    isMyTurn && selectedTile
      ? getPlayableSides(selectedTile, state.leftEnd, state.rightEnd)
      : [];
  const canPlaceLeft = playableSides.includes('left');
  const canPlaceRight = playableSides.includes('right');

  const rows = chunkBoardRows(state.board, TILES_PER_ROW);
  const lastMoveTileId =
    state.lastMove?.action === 'play' ? state.lastMove.tile?.id : null;

  return (
    <div className="domino-tabletop flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl border p-2.5 text-white ring-1 ring-inset ring-amber-300/35 sm:p-4 lg:min-h-[420px]">
      {/* Baris lawan & info ujung rantai */}
      <div className="shrink-0 flex flex-col gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center justify-center flex-wrap gap-1.5">
          {rotatedOpponents.map((opp) => (
            <SeatBadge
              key={opp.id}
              player={opp}
              isActive={state.currentTurnPlayerId === opp.id}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 items-center gap-1 text-center text-xs">
          <span className="px-2 py-0.5 rounded bg-white/10 font-semibold text-slate-200 tabular-nums">
            Ujung Kiri: {state.leftEnd ?? '—'}
          </span>
          <span className="text-amber-50 font-semibold">
            Ronde {state.roundNumber}
            <span className="block font-medium text-amber-100/80">{state.mode === 'team2v2' ? 'Tim 2 vs 2' : 'Solo'}</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-white/10 font-semibold text-slate-200 tabular-nums">
            Ujung Kanan: {state.rightEnd ?? '—'}
          </span>
        </div>
      </div>

      {/* Area meja rantai kartu domino */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center-safe py-3 px-1">
        {state.board.length === 0 ? (
          <div className="text-center space-y-3 py-6">
            <p className="text-sm font-medium text-amber-50">
              {isMyTurn ? 'Pilih ubin untuk membuka ronde.' : 'Menunggu ubin pembuka.'}
            </p>
            {isMyTurn && selectedTile && (
              <button
                type="button"
                onClick={() => onPlayOnSide('left')}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#102A43] text-xs sm:text-sm font-extrabold shadow-md ring-2 ring-amber-200 transition-transform active:scale-95"
              >
                Taruh [{selectedTile.a}|{selectedTile.b}] ke Meja
              </button>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col items-center gap-2 sm:gap-2.5">
            {rows.map((rowTiles, rowIndex) => {
              const isOddRow = rowIndex % 2 === 1;
              const isFirstRow = rowIndex === 0;
              const isLastRow = rowIndex === rows.length - 1;

              return (
                <div
                  key={rowIndex}
                  className={[
                    'flex items-center justify-center gap-1 sm:gap-1.5 flex-wrap sm:flex-nowrap',
                    isOddRow ? 'flex-row-reverse' : 'flex-row',
                  ].join(' ')}
                >
                  {isFirstRow && canPlaceLeft && state.leftEnd !== null && (
                    <DropZoneButton
                      side="left"
                      endValue={state.leftEnd}
                      onClick={() => onPlayOnSide('left')}
                    />
                  )}

                  {rowTiles.map((placed) => {
                    const useVerticalDouble = placed.isDouble;
                    const firstVal = isOddRow ? placed.rightVal : placed.leftVal;
                    const secondVal = isOddRow ? placed.leftVal : placed.rightVal;

                    return (
                      <DominoTileView
                        key={placed.tile.id}
                        tile={placed.tile}
                        firstVal={firstVal}
                        secondVal={secondVal}
                        orientation={useVerticalDouble ? 'vertical' : 'horizontal'}
                        size="sm"
                        highlightLast={placed.tile.id === lastMoveTileId}
                      />
                    );
                  })}

                  {isLastRow && canPlaceRight && state.rightEnd !== null && (
                    <DropZoneButton
                      side="right"
                      endValue={state.rightEnd}
                      onClick={() => onPlayOnSide('right')}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
