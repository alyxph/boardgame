import { useCallback, useEffect, useRef, useState } from 'react';
import { DrawFlipOverlay, type DrawFlipFlight } from '../../components/DrawFlipOverlay';
import { DominoTileView } from './DominoTileView';
import { formatDominoLabel, getPlayableSides, hasPlayableTile } from './rules';
import type { DominoSanitizedState, DominoSide, DominoTile } from './types';

function DominoTileBack() {
  return (
    <div className="w-10 h-20 sm:w-11 sm:h-[88px] rounded-lg bg-[#183B56] border-2 border-[#FFFDF7] p-1.5 shadow-2xl flex items-center justify-center">
      <div className="w-full h-full rounded-[5px] border border-amber-300/60 bg-gradient-to-b from-[#1e496b] to-[#0f2940] flex items-center justify-center">
        <div className="w-4 h-4 rotate-45 border border-amber-300/80 bg-amber-400/20" />
      </div>
    </div>
  );
}

interface DominoHandProps {
  state: DominoSanitizedState;
  isMyTurn: boolean;
  selectedTileId: string | null;
  onSelectTile: (tileId: string | null) => void;
  onPlayTile: (tileId: string, side: DominoSide) => void;
  onDrawTile: () => void;
  onPassTurn: () => void;
}

export function DominoHand({
  state,
  isMyTurn,
  selectedTileId,
  onSelectTile,
  onPlayTile,
  onDrawTile,
  onPassTurn,
}: DominoHandProps) {
  const hand = state.myHand;
  const dockRef = useRef<HTMLElement | null>(null);
  const handRowRef = useRef<HTMLDivElement | null>(null);
  const tileRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevHandIdsRef = useRef<Set<string> | null>(null);
  const flightTileMapRef = useRef<Map<string, string>>(new Map());
  const rafRef = useRef<number | null>(null);

  const [flights, setFlights] = useState<DrawFlipFlight[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleFlightComplete = useCallback((flightId: string) => {
    setFlights((cur) => cur.filter((f) => f.id !== flightId));
    const tileId = flightTileMapRef.current.get(flightId);
    if (tileId) {
      flightTileMapRef.current.delete(flightId);
      setHiddenIds((cur) => {
        if (!cur.has(tileId)) return cur;
        const next = new Set(cur);
        next.delete(tileId);
        return next;
      });
    }
  }, []);

  useEffect(() => {
    const nextIds = new Set(hand.map((t) => t.id));
    if (state.phase !== 'playing' || hand.length === 0) {
      prevHandIdsRef.current = nextIds;
      flightTileMapRef.current.clear();
      setFlights([]);
      setHiddenIds(new Set());
      return;
    }

    const prevIds = prevHandIdsRef.current;
    prevHandIdsRef.current = nextIds;
    if (!prevIds || prevIds.size === 0) return;

    const addedTiles = hand.filter((t) => !prevIds.has(t.id));
    if (addedTiles.length === 0 || addedTiles.length > 3) return;

    const addedIds = addedTiles.map((t) => t.id);
    setHiddenIds((cur) => new Set([...cur, ...addedIds]));

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const rowEl = handRowRef.current;
      if (rowEl && rowEl.scrollWidth > rowEl.clientWidth) {
        rowEl.scrollLeft = rowEl.scrollWidth;
      }

      const dockRect = dockRef.current?.getBoundingClientRect();
      const originX = window.innerWidth / 2;
      const originY = dockRect
        ? Math.max(96, dockRect.top - 150)
        : window.innerHeight * 0.42;

      const spawned: DrawFlipFlight[] = [];
      addedTiles.forEach((tile, i) => {
        const slotEl = tileRefsMap.current.get(tile.id);
        const slotRect = slotEl?.getBoundingClientRect();
        const targetX = slotRect ? slotRect.left + slotRect.width / 2 : window.innerWidth - 56;
        const targetY = slotRect ? slotRect.top + slotRect.height / 2 : window.innerHeight - 64;
        const fid = `dom-draw-${tile.id}-${Date.now()}`;
        flightTileMapRef.current.set(fid, tile.id);

        spawned.push({
          id: fid,
          fromX: originX,
          fromY: originY,
          toX: targetX,
          toY: targetY,
          arcLift: 38,
          curveX: 24,
          fromScale: 0.9,
          toScale: 1,
          fromRot: -6,
          toRot: 0,
          durationMs: 600,
          delayMs: i * 90,
          shadowClassName: 'w-10 h-20 sm:w-11 sm:h-[88px] rounded-lg',
          backFace: <DominoTileBack />,
          frontFace: <DominoTileView tile={tile} orientation="vertical" size="md" />,
        });
      });

      setFlights((cur) => [...cur.slice(-5), ...spawned]);
    });
  }, [hand, state.phase]);

  const selectedTile: DominoTile | null =
    hand.find((t) => t.id === selectedTileId) ?? null;
  const currentTurnPlayer =
    state.players.find((p) => p.id === state.currentTurnPlayerId) ?? null;
  const myPlayer = state.players.find((p) => p.id === state.myPlayerId) ?? null;

  const hasLegal = hasPlayableTile(hand, state.leftEnd, state.rightEnd);
  const canDraw = isMyTurn && !hasLegal && state.boneyardCount > 0;
  const canPass = isMyTurn && !hasLegal && state.boneyardCount === 0;

  const selectedSides =
    isMyTurn && selectedTile
      ? getPlayableSides(selectedTile, state.leftEnd, state.rightEnd)
      : [];

  const myTeamDot =
    myPlayer?.team === 'green' ? 'bg-[#15803D]' : 'bg-[#1D63DC]';
  const sectionTopBorder =
    isMyTurn && state.phase === 'playing'
      ? myPlayer?.team === 'green'
        ? 'border-t-2 border-t-[#15803D]'
        : 'border-t-2 border-t-[#1D63DC]'
      : 'border-t border-slate-200';

  const topSoloScore = Math.max(0, ...state.players.map((p) => p.score));

  return (
    <section
      ref={dockRef}
      aria-label="Kartu domino di tangan Anda"
      className={`game-dock relative z-20 shrink-0 ${sectionTopBorder} px-2.5 pt-2.5 pb-[calc(0.85rem+env(safe-area-inset-bottom))] lg:rounded-xl lg:border lg:p-4`}
    >
      {/* Baris 1: Skor kiri, status giliran tengah, sisa tumpukan kanan */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 min-h-[28px]">
        <div className="flex items-center gap-1 justify-self-start lg:hidden">
          {state.mode === 'team2v2' ? (
            <>
              <span className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-bold text-[#183B56] tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#1D63DC]" />
                {state.teamScores.blue}/{state.targetScore}
              </span>
              <span className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-bold text-[#183B56] tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                {state.teamScores.green}/{state.targetScore}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded text-[11px] font-bold text-[#183B56] tabular-nums">
              Skor: {myPlayer?.score ?? 0} • Top {topSoloScore}/{state.targetScore}
            </span>
          )}
        </div>

        <div className="justify-self-center min-w-0 max-w-full">
          {state.phase !== 'playing' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold">
              {state.phase === 'round_over' ? 'Ronde Selesai' : 'Permainan Selesai'}
            </span>
          ) : isMyTurn ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#183B56] text-white text-[11px] sm:text-xs font-extrabold uppercase tracking-wide shadow-xs"
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${myTeamDot} ring-1 ring-white/80`}
              />
              GILIRAN ANDA
            </span>
          ) : currentTurnPlayer ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#183B56] text-[11px] sm:text-xs font-bold max-w-[155px] sm:max-w-none"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  currentTurnPlayer.team === 'green'
                    ? 'bg-[#15803D]'
                    : currentTurnPlayer.team === 'blue'
                      ? 'bg-[#1D63DC]'
                      : 'bg-slate-500'
                }`}
              />
              <span className="truncate">Giliran {currentTurnPlayer.name}</span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1 justify-self-end">
          {state.boneyardCount > 0 && (
            <span className="px-2 py-0.5 rounded bg-slate-100 text-[#183B56] text-[11px] font-bold tabular-nums">
              Sisa: {state.boneyardCount}
            </span>
          )}
        </div>
      </div>

      {/* Baris 2: Aksi cepat kartu terpilih, ambil kartu, atau lewati giliran */}
      {(selectedTile || canDraw || canPass) && (
        <div className="mt-1.5 flex items-center justify-center flex-wrap gap-1.5 min-h-[28px]">
          {selectedTile && isMyTurn && selectedSides.length > 0 && (
            <>
              {state.board.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onPlayTile(selectedTile.id, 'left')}
                  className="px-3 py-1 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs font-bold transition-colors"
                >
                  Taruh {formatDominoLabel(selectedTile)}
                </button>
              ) : selectedSides.length === 1 ? (
                <button
                  type="button"
                  onClick={() => onPlayTile(selectedTile.id, selectedSides[0])}
                  className="px-3 py-1 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs font-bold transition-colors"
                >
                  Pasang {formatDominoLabel(selectedTile)} ke{' '}
                  {selectedSides[0] === 'left'
                    ? `Kiri (${state.leftEnd})`
                    : `Kanan (${state.rightEnd})`}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onPlayTile(selectedTile.id, 'left')}
                    className="px-2.5 py-1 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs font-bold transition-colors"
                  >
                    ← Kiri ({state.leftEnd})
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayTile(selectedTile.id, 'right')}
                    className="px-2.5 py-1 rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white text-xs font-bold transition-colors"
                  >
                    Kanan ({state.rightEnd}) →
                  </button>
                </>
              )}
            </>
          )}

          {selectedTile && isMyTurn && selectedSides.length === 0 && (
            <span className="text-[11px] font-medium text-red-600">
              Kartu {formatDominoLabel(selectedTile)} tidak cocok di kedua ujung ({state.leftEnd} /{' '}
              {state.rightEnd}).
            </span>
          )}

          {canDraw && (
            <button
              type="button"
              onClick={onDrawTile}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
            >
              Ambil Kartu ({state.boneyardCount})
            </button>
          )}

          {canPass && (
            <button
              type="button"
              onClick={onPassTurn}
              className="px-3 py-1 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
            >
              Lewati Giliran
            </button>
          )}
        </div>
      )}

      {/* Daftar kartu di tangan */}
      <div
        ref={handRowRef}
        className="mt-1 flex min-h-[86px] items-center justify-center-safe gap-1.5 overflow-x-auto px-1.5 pb-1 pt-2 sm:gap-2"
      >
        {hand.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">Tidak ada kartu di tangan.</p>
        ) : (
          hand.map((tile) => {
            const sides = isMyTurn
              ? getPlayableSides(tile, state.leftEnd, state.rightEnd)
              : [];
            const playable = isMyTurn && sides.length > 0;
            const selected = selectedTileId === tile.id;

            return (
              <div
                key={tile.id}
                ref={(el) => {
                  if (el) tileRefsMap.current.set(tile.id, el);
                  else tileRefsMap.current.delete(tile.id);
                }}
                className={`shrink-0 ${
                  hiddenIds.has(tile.id) ? 'opacity-0 pointer-events-none' : ''
                }`}
              >
                <DominoTileView
                  tile={tile}
                  orientation="vertical"
                  size="md"
                  selected={selected}
                  playable={playable}
                  dimmed={isMyTurn && !playable && !selected}
                  onClick={() => onSelectTile(selected ? null : tile.id)}
                />
              </div>
            );
          })
        )}
      </div>

      <DrawFlipOverlay flights={flights} onComplete={handleFlightComplete} />
    </section>
  );
}
