import { useMemo, useRef, useState } from 'react';
import {
  coordKey,
  getLegalStepsForState,
  getMovablePieceCoords,
  isDarkSquare,
  sameCoord,
} from '../moveGenerator';
import type {
  BoardTheme,
  CheckersState,
  Coord,
  PieceColor,
} from '../types';
import { Piece } from './Piece';

interface BoardProps {
  state: CheckersState;
  myColor: PieceColor | null;
  theme: BoardTheme;
  selectedFrom: Coord | null;
  onSelectFrom: (coord: Coord | null) => void;
  onExecuteMove: (from: Coord, to: Coord) => void;
}

const BOARD_THEME_STYLES: Record<
  BoardTheme,
  {
    frameBg: string;
    frameBorder: string;
    coordText: string;
    lightBg: string;
    darkBg: string;
    lastMoveBg: string;
  }
> = {
  cyan: {
    frameBg: '#0E2432',
    frameBorder: '#1E465E',
    coordText: '#A8D8EA',
    lightBg: '#44B6D6',
    darkBg: '#16658A',
    lastMoveBg: 'rgba(253, 224, 71, 0.26)',
  },
  wood: {
    frameBg: '#3D2514',
    frameBorder: '#5C381F',
    coordText: '#EAD1B1',
    lightBg: '#E6CCA3',
    darkBg: '#7C4B2A',
    lastMoveBg: 'rgba(250, 204, 21, 0.28)',
  },
  slate: {
    frameBg: '#1E293B',
    frameBorder: '#334155',
    coordText: '#CBD5E1',
    lightBg: '#DCE3EC',
    darkBg: '#475569',
    lastMoveBg: 'rgba(251, 191, 36, 0.25)',
  },
};

export function Board({
  state,
  myColor,
  theme,
  selectedFrom,
  onSelectFrom,
  onExecuteMove,
}: BoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [dragInfo, setDragInfo] = useState<{
    from: Coord;
    pieceColor: PieceColor;
    pieceIsKing: boolean;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    active: boolean;
  } | null>(null);

  const size = state.boardSize;
  const orientationColor: PieceColor = myColor ?? 'white';
  const flippedForBlack = orientationColor === 'black';
  const palette = BOARD_THEME_STYLES[theme];

  const isMyTurn =
    state.phase === 'playing' &&
    myColor !== null &&
    state.currentTurn === myColor;

  const legalSteps = useMemo(
    () => (isMyTurn ? getLegalStepsForState(state) : []),
    [isMyTurn, state],
  );

  const movableSet = useMemo(() => {
    const set = new Set<string>();
    if (!isMyTurn) return set;
    for (const c of getMovablePieceCoords(state)) {
      set.add(coordKey(c));
    }
    return set;
  }, [isMyTurn, state]);

  const activeSource = useMemo(() => {
    if (!isMyTurn) return null;
    if (dragInfo?.active) return dragInfo.from;
    if (state.multiJump) return state.multiJump.piecePos;
    return selectedFrom;
  }, [dragInfo, isMyTurn, selectedFrom, state.multiJump]);

  const legalDestinations = useMemo(() => {
    if (!activeSource) return [];
    return legalSteps.filter((s) => sameCoord(s.from, activeSource));
  }, [activeSource, legalSteps]);

  const legalDestMap = useMemo(() => {
    const map = new Map<string, (typeof legalDestinations)[number]>();
    for (const s of legalDestinations) {
      map.set(coordKey(s.to), s);
    }
    return map;
  }, [legalDestinations]);

  const pendingCapturedSet = useMemo(() => {
    const set = new Set<string>();
    if (!state.multiJump) return set;
    for (const c of state.multiJump.capturedCoords) {
      set.add(coordKey(c));
    }
    return set;
  }, [state.multiJump]);

  const targetCaptureSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of legalDestinations) {
      if (s.captured) set.add(coordKey(s.captured));
    }
    return set;
  }, [legalDestinations]);

  const rowIndices = useMemo(
    () =>
      flippedForBlack
        ? Array.from({ length: size }, (_, i) => size - 1 - i)
        : Array.from({ length: size }, (_, i) => i),
    [flippedForBlack, size],
  );

  const colIndices = useMemo(
    () =>
      flippedForBlack
        ? Array.from({ length: size }, (_, i) => size - 1 - i)
        : Array.from({ length: size }, (_, i) => i),
    [flippedForBlack, size],
  );

  const resolveCellFromPoint = (clientX: number, clientY: number): Coord | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const visualCol = Math.min(
      size - 1,
      Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * size)),
    );
    const visualRow = Math.min(
      size - 1,
      Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * size)),
    );
    return {
      row: rowIndices[visualRow],
      col: colIndices[visualCol],
    };
  };

  const handleSquareClick = (coord: Coord) => {
    if (!isMyTurn) return;

    const legalTo = legalDestMap.get(coordKey(coord));
    if (legalTo && activeSource) {
      onExecuteMove(activeSource, coord);
      onSelectFrom(null);
      return;
    }

    if (state.multiJump) {
      if (sameCoord(coord, state.multiJump.piecePos)) {
        onSelectFrom(coord);
      }
      return;
    }

    if (movableSet.has(coordKey(coord))) {
      if (selectedFrom && sameCoord(selectedFrom, coord)) {
        onSelectFrom(null);
      } else {
        onSelectFrom(coord);
      }
      return;
    }

    onSelectFrom(null);
  };

  return (
    <div
      className="w-full max-w-[min(100%,540px)] mx-auto rounded-2xl p-2 sm:p-3 shadow-lg border-2 select-none"
      style={{
        backgroundColor: palette.frameBg,
        borderColor: palette.frameBorder,
      }}
    >
      {/* Label kolom atas */}
      <div
        className="grid px-5 sm:px-6 pb-1"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          color: palette.coordText,
        }}
      >
        {colIndices.map((c) => (
          <span
            key={`top-${c}`}
            className="text-center text-[10px] sm:text-[11px] font-bold uppercase opacity-80"
          >
            {String.fromCharCode(97 + c)}
          </span>
        ))}
      </div>

      <div className="flex items-stretch">
        {/* Label baris kiri */}
        <div
          className="grid pr-1.5 sm:pr-2 w-5 sm:w-6 shrink-0"
          style={{
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
            color: palette.coordText,
          }}
        >
          {rowIndices.map((r) => (
            <span
              key={`left-${r}`}
              className="flex items-center justify-center text-[10px] sm:text-[11px] font-bold opacity-80"
            >
              {size - r}
            </span>
          ))}
        </div>

        {/* Grid papan */}
        <div
          ref={boardRef}
          role="grid"
          aria-label={`Papan Checkers ${size}x${size}`}
          className="relative flex-1 aspect-square grid rounded-md overflow-hidden border border-black/30"
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
          onPointerMove={(e) => {
            if (!dragInfo) return;
            const movedDist = Math.hypot(
              e.clientX - dragInfo.startX,
              e.clientY - dragInfo.startY,
            );
            const isNowActive = dragInfo.active || movedDist > 6;
            if (isNowActive && !dragInfo.active) {
              onSelectFrom(dragInfo.from);
            }
            setDragInfo((prev) =>
              prev
                ? {
                    ...prev,
                    clientX: e.clientX,
                    clientY: e.clientY,
                    active: isNowActive,
                  }
                : null,
            );
          }}
          onPointerUp={(e) => {
            if (!dragInfo) return;
            const wasActive = dragInfo.active;
            const from = dragInfo.from;
            setDragInfo(null);

            if (!wasActive) return;
            const target = resolveCellFromPoint(e.clientX, e.clientY);
            if (target && legalSteps.some((s) => sameCoord(s.from, from) && sameCoord(s.to, target))) {
              onExecuteMove(from, target);
              onSelectFrom(null);
            }
          }}
          onPointerCancel={() => setDragInfo(null)}
        >
          {rowIndices.map((r) =>
            colIndices.map((c) => {
              const coord: Coord = { row: r, col: c };
              const k = coordKey(coord);
              const dark = isDarkSquare(r, c);
              const piece = state.board[r][c];
              const isMovable = movableSet.has(k);
              const isSelected = Boolean(activeSource && sameCoord(activeSource, coord));
              const isLockedChain = Boolean(
                state.multiJump && sameCoord(state.multiJump.piecePos, coord),
              );
              const legalStep = legalDestMap.get(k) ?? null;
              const isLastMoveSquare = Boolean(
                state.lastMove &&
                  (sameCoord(state.lastMove.from, coord) ||
                    sameCoord(state.lastMove.to, coord)),
              );
              const isDraggedSource = Boolean(
                dragInfo?.active && sameCoord(dragInfo.from, coord),
              );

              return (
                <button
                  key={k}
                  type="button"
                  role="gridcell"
                  aria-label={`${String.fromCharCode(97 + c)}${size - r}`}
                  onClick={() => handleSquareClick(coord)}
                  onPointerDown={(e) => {
                    if (!isMyTurn || !piece || !isMovable) return;
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    try {
                      (e.currentTarget as HTMLElement).releasePointerCapture(
                        e.pointerId,
                      );
                    } catch {
                      // abaikan
                    }
                    setDragInfo({
                      from: coord,
                      pieceColor: piece.color,
                      pieceIsKing: piece.isKing,
                      startX: e.clientX,
                      startY: e.clientY,
                      clientX: e.clientX,
                      clientY: e.clientY,
                      active: false,
                    });
                  }}
                  style={{
                    backgroundColor: dark ? palette.darkBg : palette.lightBg,
                    touchAction: isMovable ? 'none' : 'manipulation',
                  }}
                  className={[
                    'relative flex items-center justify-center focus:outline-none',
                    isMovable || legalStep ? 'cursor-pointer' : 'cursor-default',
                  ].join(' ')}
                >
                  {/* Sorotan langkah terakhir */}
                  {isLastMoveSquare && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{ backgroundColor: palette.lastMoveBg }}
                    />
                  )}

                  {/* Indikator petak tujuan legal */}
                  {legalStep && !piece && (
                    <span
                      aria-hidden="true"
                      className={[
                        'rounded-full pointer-events-none transition-transform duration-150',
                        legalStep.captured
                          ? 'w-[42%] h-[42%] border-[3px] border-amber-300 bg-amber-300/35 shadow-sm'
                          : 'w-[30%] h-[30%] bg-emerald-200/85 ring-2 ring-emerald-950/20',
                      ].join(' ')}
                    />
                  )}

                  {/* Bidak */}
                  {piece && !isDraggedSource && (
                    <Piece
                      color={piece.color}
                      isKing={piece.isKing}
                      isMovable={isMovable}
                      isSelected={isSelected}
                      isLockedChain={isLockedChain}
                      isPendingCaptured={pendingCapturedSet.has(k)}
                      isTargetCaptured={targetCaptureSet.has(k)}
                    />
                  )}
                </button>
              );
            }),
          )}
        </div>

        {/* Label baris kanan */}
        <div
          className="grid pl-1.5 sm:pl-2 w-5 sm:w-6 shrink-0"
          style={{
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
            color: palette.coordText,
          }}
        >
          {rowIndices.map((r) => (
            <span
              key={`right-${r}`}
              className="flex items-center justify-center text-[10px] sm:text-[11px] font-bold opacity-80"
            >
              {size - r}
            </span>
          ))}
        </div>
      </div>

      {/* Label kolom bawah */}
      <div
        className="grid px-5 sm:px-6 pt-1"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          color: palette.coordText,
        }}
      >
        {colIndices.map((c) => (
          <span
            key={`bot-${c}`}
            className="text-center text-[10px] sm:text-[11px] font-bold uppercase opacity-80"
          >
            {String.fromCharCode(97 + c)}
          </span>
        ))}
      </div>

      {/* Bidak mengambang saat drag-and-drop */}
      {dragInfo?.active && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none"
          style={{
            width: boardRef.current ? boardRef.current.clientWidth / size : 48,
            height: boardRef.current ? boardRef.current.clientHeight / size : 48,
            left: dragInfo.clientX,
            top: dragInfo.clientY,
            transform: 'translate(-50%, -50%) scale(1.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Piece
            color={dragInfo.pieceColor}
            isKing={dragInfo.pieceIsKing}
            isSelected
            isDragging
          />
        </div>
      )}
    </div>
  );
}
