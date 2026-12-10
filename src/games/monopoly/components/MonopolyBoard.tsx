import React, { useId, useMemo, useState } from 'react';
import {
  BOARD_TILES,
  COLOR_GROUP_META,
  MONOPOLY_TOKENS,
  getBoardGridPosition,
} from '../boardData';
import { getBuildingLabel } from '../rules';
import type {
  MonopolyPlayer,
  MonopolySanitizedState,
  PropertyOwnership,
} from '../types';
import { Building3DSvg } from './Building3DSvg';
import {
  CardsIcon,
  Cube25DIcon,
  FestivalIcon,
  Grid2DIcon,
  JackpotIcon,
  TileKindIcon,
} from './MonopolyIcons';

export interface MonopolyBoardProps {
  gameState: MonopolySanitizedState;
  isMyTurn: boolean;
  displayPositions: Record<string, number>;
  movingPlayerId: string | null;
  visualDice: [number, number] | null;
  dicePhase: 'idle' | 'rolling' | 'reveal' | 'moving';
  isAnimatingMove: boolean;
  boardShake: boolean;
  onSelectTile: (tileIndex: number) => void;
  hasHiddenPendingAction: boolean;
  onOpenPendingAction: () => void;
  onDrawCard: () => void;
}

const TOTAL_GRID_UNITS = 11.84;

function getTrackAnchor(pos1Based: number, axis: 'row' | 'col'): string {
  const edge = `var(--mnp-${axis}-edge, ${(1.42 / TOTAL_GRID_UNITS) * 100}%)`;
  if (pos1Based === 1) return `calc(${edge} / 2)`;
  if (pos1Based === 11) return `calc(100% - ${edge} / 2)`;
  return `calc(${edge} + (100% - 2 * ${edge}) * ${(pos1Based - 1.5) / 9})`;
}

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const DiceFace: React.FC<{
  value: number;
  isDouble?: boolean;
  animClass?: string;
  isDropping?: boolean;
}> = ({ value, isDouble = false, animClass = '', isDropping = false }) => {
  const pips = PIP_LAYOUTS[Math.max(1, Math.min(6, value))] ?? PIP_LAYOUTS[1];
  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl border-2 shadow-[0_6px_0_rgba(15,23,42,0.22),0_10px_18px_rgba(15,23,42,0.35)] ${isDouble
          ? 'bg-gradient-to-br from-amber-50 to-amber-100 border-amber-400'
          : 'bg-gradient-to-br from-white to-slate-100 border-slate-300'
          } ${animClass}`}
      >
        {pips.map(([x, y], idx) => (
          <span
            key={idx}
            style={{ left: `${x}%`, top: `${y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${value === 1
              ? 'w-2.5 h-2.5 bg-rose-600'
              : isDouble
                ? 'w-2 h-2 bg-amber-600'
                : 'w-2 h-2 bg-slate-800'
              }`}
          />
        ))}
      </div>
      <div
        className={`w-9 h-2 mt-1 rounded-full bg-slate-950/35 blur-[2px] ${isDropping ? 'mnp-dice-shadow-drop' : 'opacity-45'
          }`}
      />
    </div>
  );
};

const PAWN_HIGHLIGHT_COLORS: Record<string, string> = {
  '#DC2626': '#FCA5A5',
  '#2563EB': '#93C5FD',
  '#EAB308': '#FEF08A',
  '#16A34A': '#86EFAC',
  '#9333EA': '#D8B4FE',
  '#EA580C': '#FDBA74',
};

const Pawn3DFigure: React.FC<{
  player: MonopolyPlayer;
  isActive: boolean;
  isMoving: boolean;
}> = ({ player, isActive, isMoving }) => {
  const uid = useId().replace(/:/g, '');
  const token =
    MONOPOLY_TOKENS[player.tokenIndex % MONOPOLY_TOKENS.length] ?? MONOPOLY_TOKENS[0];
  const highlightColor = PAWN_HIGHLIGHT_COLORS[token.bg] ?? '#F8FAFC';
  const headGradId = `pawn-head-${uid}`;
  const bodyGradId = `pawn-body-${uid}`;
  const symbolShadowId = `pawn-sym-shadow-${uid}`;

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Halo pemain aktif tetap menempel di permukaan papan */}
      {isActive && (
        <span
          className="mnp-pawn-halo pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-9 h-3.5 rounded-full animate-pulse blur-[1px]"
          style={{
            backgroundColor: '#facc15',
            boxShadow: '0 0 12px rgba(250, 204, 21, 0.9)',
          }}
        />
      )}

      {/* Bayangan jatuh 2.5D di permukaan papan */}
      <span className="mnp-pawn-shadow pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-[44%] w-7 h-2.5 rounded-full bg-slate-950/35 blur-[1.5px]" />

      {/* Bidak berdiri 2.5D dengan kepala bulat mengilap dan alas pedestal */}
      <div
        className={`relative flex flex-col items-center ${isMoving ? 'mnp-pawn-bob' : ''} ${isActive ? 'scale-110' : 'scale-95'
          }`}
      >
        <svg
          viewBox="0 0 48 62"
          className="mnp-pawn-svg relative w-9 h-11 sm:w-10 sm:h-12 overflow-visible drop-shadow-[0_3px_4px_rgba(15,23,42,0.42)]"
          role="img"
          aria-label={`${player.name} (${token.label})`}
        >
          <title>{`${player.name} (${token.label})`}</title>
          <defs>
            <radialGradient id={headGradId} cx="34%" cy="26%" r="70%">
              <stop offset="0%" stopColor={highlightColor} />
              <stop offset="48%" stopColor={token.bg} />
              <stop offset="100%" stopColor={token.border} />
            </radialGradient>
            <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={highlightColor} />
              <stop offset="38%" stopColor={token.bg} />
              <stop offset="82%" stopColor={token.border} />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <filter id={symbolShadowId} x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1" stdDeviation="0.8" floodColor="#0F172A" floodOpacity="0.65" />
            </filter>
          </defs>

          {/* Oklusi kontak di dasar bidak */}
          <ellipse cx="24" cy="54.2" rx="13.5" ry="4.4" fill="rgba(15,23,42,0.34)" />

          {/* Ketebalan samping alas pedestal 2.5D */}
          <path
            d="M 10.5 49.5 L 10.5 53.2 A 13.5 4.8 0 0 0 37.5 53.2 L 37.5 49.5 Z"
            fill={token.border}
            stroke="rgba(15,23,42,0.45)"
            strokeWidth="1"
          />
          <ellipse
            cx="24"
            cy="49.5"
            rx="13.5"
            ry="4.8"
            fill={`url(#${bodyGradId})`}
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.2"
          />

          {/* Badan bidak melengkung */}
          <path
            d="M 17.5 29 C 16.8 36.5, 13.5 43, 12.2 48.8 A 11.8 3.9 0 0 0 35.8 48.8 C 34.5 43, 31.2 36.5, 30.5 29 Z"
            fill={`url(#${bodyGradId})`}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M 19.6 31.2 C 18.7 37, 16.5 42.5, 15.6 47.2"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M 29.2 31.2 C 30.1 37, 32.3 42.5, 33.4 47.0"
            fill="none"
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />

          {/* Cincin leher bidak */}
          <ellipse
            cx="24"
            cy="29.5"
            rx="7.6"
            ry="2.6"
            fill="rgba(255,255,255,0.92)"
            stroke={token.border}
            strokeWidth="1"
          />

          {/* Kepala bola mengilap + simbol token */}
          <circle
            cx="24"
            cy="16.8"
            r="12.8"
            fill={`url(#${headGradId})`}
            stroke={isActive ? '#FEF08A' : '#FFFFFF'}
            strokeWidth={isActive ? 2.4 : 2}
          />
          <ellipse
            cx="19"
            cy="10.6"
            rx="4.2"
            ry="2.1"
            transform="rotate(-28 19 10.6)"
            fill="rgba(255,255,255,0.55)"
          />
          <text
            x="24"
            y="17.8"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#FFFFFF"
            fontSize="13.5"
            fontWeight="900"
            filter={`url(#${symbolShadowId})`}
          >
            {token.symbol}
          </text>
        </svg>
      </div>
    </div>
  );
};

interface BoardTilesLayerProps {
  gameState: MonopolySanitizedState;
  playerMap: Map<string, MonopolyPlayer>;
  activePlayer: MonopolyPlayer | null;
  playersByTile: Map<number, MonopolyPlayer[]>;
  selectableFestivalIndices: Set<number>;
  onSelectTile: (tileIndex: number) => void;
}

const BoardTilesLayer: React.FC<BoardTilesLayerProps> = React.memo(
  ({ gameState, playerMap, activePlayer, playersByTile, selectableFestivalIndices, onSelectTile }) => {
    const activeLandedIndex = activePlayer?.position ?? -1;

    return (
      <>
        {BOARD_TILES.map((tile) => {
          const pos = getBoardGridPosition(tile.index);
          const ownership = gameState.properties[tile.index] as PropertyOwnership | undefined;
          const owner = ownership ? playerMap.get(ownership.ownerId) : undefined;
          const ownerColor = owner
            ? (MONOPOLY_TOKENS[owner.tokenIndex % MONOPOLY_TOKENS.length]?.bg ?? '#2563EB')
            : undefined;
          const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
          const isFestival = gameState.festivalTileIndex === tile.index;
          const isActiveTile = activeLandedIndex === tile.index;
          const isSelectableFestival = selectableFestivalIndices.has(tile.index);
          const isCorner = pos.side === 'corner';

          return (
            <button
              key={tile.index}
              type="button"
              onClick={() => onSelectTile(tile.index)}
              style={{
                gridRowStart: pos.row,
                gridColumnStart: pos.col,
              }}
              className={`group relative flex flex-col justify-between overflow-hidden text-left border transition-colors focus:outline-none ${isCorner ? 'p-0.5 sm:p-1' : 'p-0.5'
                } ${isSelectableFestival
                  ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-400 animate-pulse z-20 cursor-pointer'
                  : isFestival
                    ? 'bg-gradient-to-br from-amber-50 to-yellow-100 border-amber-400'
                    : isActiveTile
                      ? 'bg-sky-50 border-sky-500'
                      : 'bg-[#f8fafc] hover:bg-amber-50/90 border-slate-300/90'
                }`}
              title={`${tile.name}${tile.price ? ` ($${tile.price})` : ''}`}
              data-side={pos.side}
              data-has-marker={Boolean(owner) || playersByTile.has(tile.index)}
            >
              {/* Strip warna grup properti */}
              {groupMeta && (
                <div
                  className="mnp-group-strip w-full h-1.5 sm:h-2.5 shrink-0 rounded-[2px] border-b border-black/15 shadow-inner"
                  style={{ backgroundColor: groupMeta.color }}
                />
              )}

              {/* Indikator pemilik */}
              {ownerColor && (
                <div
                  className="mnp-owner-strip absolute inset-x-0 bottom-0 h-1 sm:h-1.5"
                  style={{ backgroundColor: ownerColor }}
                />
              )}

              {/* Isi petak (selalu tegak agar mudah dibaca) */}
              <div className="mnp-tile-content flex-1 flex flex-col items-center justify-center text-center leading-tight px-0.5">
                {(!groupMeta || isCorner) && (
                  <span className="mnp-tile-icon flex items-center justify-center mb-0.5">
                    <TileKindIcon kind={tile.kind} />
                  </span>
                )}
                <span
                  className={`mnp-tile-name font-extrabold text-slate-800 tracking-tight break-words line-clamp-2 ${isCorner ? 'text-[8px] sm:text-[10.5px]' : 'text-[7.5px] sm:text-[10px]'
                    }`}
                >
                  {tile.shortName}
                </span>
                {tile.price && !isCorner && (
                  <span className="mnp-tile-price text-[6.5px] sm:text-[8.5px] font-bold text-slate-500 mt-0.5">
                    ${tile.price}
                  </span>
                )}
              </div>

              {/* Badge Festival x2 di pojok petak */}
              {isFestival && (
                <span className="absolute top-0.5 right-0.5 px-1 rounded bg-amber-500 text-white text-[7px] font-black leading-tight shadow">
                  ×2
                </span>
              )}
            </button>
          );
        })}
      </>
    );
  },
);

BoardTilesLayer.displayName = 'BoardTilesLayer';

export const MonopolyBoard: React.FC<MonopolyBoardProps> = ({
  gameState,
  isMyTurn,
  displayPositions,
  movingPlayerId,
  visualDice,
  dicePhase,
  isAnimatingMove,
  boardShake,
  onSelectTile,
  hasHiddenPendingAction,
  onOpenPendingAction,
  onDrawCard,
}) => {
  const [is25D, setIs25D] = useState(() => !window.matchMedia('(max-width: 639px) and (orientation: portrait)').matches);

  const playerMap = useMemo(
    () => new Map(gameState.players.map((p) => [p.id, p])),
    [gameState.players],
  );

  const activePlayer =
    gameState.players[gameState.currentTurnIndex] ?? null;

  const activePlayers = useMemo(
    () => gameState.players.filter((p) => !p.bankrupt),
    [gameState.players],
  );

  // Kelompokkan pemain per petak untuk penyebaran bidak di satu petak yang sama
  const playersByTile = useMemo(() => {
    const grouped = new Map<number, MonopolyPlayer[]>();
    for (const player of activePlayers) {
      const tileIdx = displayPositions[player.id] ?? player.position;
      const list = grouped.get(tileIdx) ?? [];
      list.push(player);
      grouped.set(tileIdx, list);
    }
    return grouped;
  }, [activePlayers, displayPositions]);

  // Hitung petak properti milik pemain aktif yang bisa dipilih untuk Festival (mode select_festival)
  const selectableFestivalIndices = useMemo(() => {
    if (!isMyTurn || gameState.turnStage !== 'select_festival' || !activePlayer) {
      return new Set<number>();
    }
    const indices = new Set<number>();
    for (const [idxStr, ownership] of Object.entries(gameState.properties)) {
      if (ownership.ownerId === activePlayer.id) {
        indices.add(Number(idxStr));
      }
    }
    return indices;
  }, [activePlayer, gameState.properties, gameState.turnStage, isMyTurn]);

  const currentTile = activePlayer
    ? BOARD_TILES[activePlayer.position]
    : undefined;

  const landedDeckKind =
    currentTile?.kind === 'chance'
      ? 'chance'
      : currentTile?.kind === 'community'
        ? 'community'
        : null;
  const canDrawDeckFromBoard =
    isMyTurn && gameState.turnStage === 'draw_card' && !isAnimatingMove;

  return (
    <div
      className={`relative isolate z-0 rounded-xl sm:rounded-2xl overflow-hidden border border-sky-900/50 shadow-2xl select-none ${is25D ? '' : 'mnp-flat'} ${boardShake ? 'table-shake' : ''
        }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #0e7490 0%, #0b4a6f 52%, #072f49 100%)',
      }}
    >
      {/* Dekorasi peta samudra ala Get Rich (ringan, SVG statis) */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 800 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle cx="400" cy="300" r="240" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="6 6" />
        <circle cx="400" cy="300" r="320" fill="none" stroke="#7dd3fc" strokeWidth="0.8" />
        <path d="M60 110 Q140 70 210 125 T135 205 Q75 185 60 110 Z" fill="#38bdf8" />
        <path d="M600 95 Q690 75 735 145 T645 215 Q585 180 600 95 Z" fill="#38bdf8" />
        <path d="M95 430 Q170 400 225 465 T140 535 Q75 505 95 430 Z" fill="#38bdf8" />
        <path d="M590 420 Q685 390 740 465 T630 540 Q560 495 590 420 Z" fill="#38bdf8" />
      </svg>

      {/* Top Bar melayang di pojok atas agar papan lebih besar */}
      <div className="mnp-toolbar pointer-events-none absolute top-1.5 inset-x-1.5 z-20 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {gameState.freeParkingPool > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/95 text-slate-950 text-[10px] sm:text-[11px] font-black shadow border border-amber-300">
              <JackpotIcon className="w-3.5 h-3.5" />
              <span>Jackpot ${gameState.freeParkingPool}</span>
            </span>
          )}
          {gameState.festivalTileIndex !== null && BOARD_TILES[gameState.festivalTileIndex] && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] sm:text-[11px] font-bold shadow border border-rose-300/60">
              <FestivalIcon className="w-3 h-3" />
              <span>Festival: {BOARD_TILES[gameState.festivalTileIndex].shortName} ×2</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIs25D((prev) => !prev)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-slate-900/80 hover:bg-slate-900 text-sky-100 text-[11px] sm:text-xs font-bold border border-sky-400/40 shadow transition cursor-pointer"
          title="Ubah sudut pandang papan antara Diamond 2.5D dan 2D Datar"
        >
          {is25D ? (
            <>
              <Cube25DIcon className="w-3.5 h-3.5 text-sky-300" />
              <span>POV 2.5D</span>
            </>
          ) : (
            <>
              <Grid2DIcon className="w-3.5 h-3.5 text-sky-300" />
              <span>POV 2D</span>
            </>
          )}
        </button>
      </div>

      {/* Panggung Utama Papan Monopoli */}
      <div
        className={`relative w-full flex items-center justify-center ${is25D ? 'aspect-[1.28/1] mnp-stage-iso py-1' : 'mnp-flat-stage pt-7 pb-1 px-0.5 sm:px-2 sm:py-2'
          }`}
      >
        {/* Papan Persegi (Diamond 2.5D atau 2D Datar) */}
        <div
          className={`relative aspect-square transition-transform duration-300 ease-out ${is25D
            ? 'w-[69%] mnp-board-iso rounded-xl'
            : 'mnp-flat-board w-full max-w-[min(86vh,820px)] rounded-xl shadow-[0_14px_34px_rgba(15,23,42,0.45)]'
            }`}
          style={{
            background: 'linear-gradient(135deg, #fde68a 0%, #f59e0b 100%)',
            padding: is25D ? '5px' : '4px',
          }}
        >
          {/* Grid 11×11 */}
          <div
            className="relative w-full h-full grid rounded-lg bg-[#e0f2fe] border-2 border-amber-700/60"
            style={{
              gridTemplateColumns: 'var(--mnp-col-edge, 1.42fr) repeat(9, minmax(0, 1fr)) var(--mnp-col-edge, 1.42fr)',
              gridTemplateRows: 'var(--mnp-row-edge, 1.42fr) repeat(9, 1fr) var(--mnp-row-edge, 1.42fr)',
            }}
          >
            <BoardTilesLayer
              gameState={gameState}
              playerMap={playerMap}
              activePlayer={activePlayer}
              playersByTile={playersByTile}
              selectableFestivalIndices={selectableFestivalIndices}
              onSelectTile={onSelectTile}
            />

            {/* Area Tengah Papan + Tumpukan Kartu Dana Umum & Kesempatan */}
            <div className="col-start-2 col-end-11 row-start-2 row-end-11 relative overflow-hidden bg-gradient-to-br from-sky-100 via-cyan-50 to-emerald-50 border border-sky-200 flex items-center justify-center">
              {/* Watermark tengah (ikut sudut papan, diputar -45deg di mode diamond agar terbaca alami) */}
              <div
                className={`pointer-events-none flex flex-col items-center justify-center text-center opacity-25 ${is25D ? '-rotate-45' : ''
                  }`}
              >
                <span className="text-[10px] sm:text-xs font-black tracking-[0.26em] text-sky-900 uppercase">
                  MONOPOLI
                </span>
                <span className="text-lg sm:text-2xl font-black tracking-tight text-sky-800">
                  GET RICH
                </span>
              </div>

              {/* Tumpukan Kartu Dana Umum (kiri atas tengah papan) */}
              <button
                type="button"
                disabled={!canDrawDeckFromBoard}
                onClick={onDrawCard}
                className={`absolute top-[11%] left-[11%] w-[24%] h-[20%] rounded-lg border-2 flex flex-col items-center justify-center p-1 shadow-[3px_3px_0_#0284c7] transition ${canDrawDeckFromBoard && landedDeckKind === 'community'
                  ? 'bg-sky-500 text-white border-yellow-300 ring-4 ring-yellow-300/80 animate-pulse cursor-pointer z-20 scale-105'
                  : canDrawDeckFromBoard
                    ? 'bg-sky-500/95 text-white border-white cursor-pointer hover:scale-105'
                    : 'bg-sky-500/90 text-white border-sky-200 cursor-default'
                  } ${is25D ? '-rotate-45' : '-rotate-12'}`}
                title="Tumpukan Kartu Dana Umum"
              >
                <CardsIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                <span className="text-[6.5px] sm:text-[8.5px] font-black uppercase tracking-tight mt-0.5 leading-none">
                  Dana Umum
                </span>
              </button>

              {/* Tumpukan Kartu Kesempatan (kanan bawah tengah papan) */}
              <button
                type="button"
                disabled={!canDrawDeckFromBoard}
                onClick={onDrawCard}
                className={`absolute bottom-[11%] right-[11%] w-[24%] h-[20%] rounded-lg border-2 flex flex-col items-center justify-center p-1 shadow-[3px_3px_0_#d97706] transition ${canDrawDeckFromBoard && landedDeckKind === 'chance'
                  ? 'bg-amber-500 text-slate-950 border-yellow-200 ring-4 ring-yellow-300/90 animate-pulse cursor-pointer z-20 scale-105'
                  : canDrawDeckFromBoard
                    ? 'bg-amber-400 text-slate-950 border-white cursor-pointer hover:scale-105'
                    : 'bg-amber-400/95 text-slate-950 border-amber-100 cursor-default'
                  } ${is25D ? '-rotate-45' : '-rotate-12'}`}
                title="Tumpukan Kartu Kesempatan"
              >
                <span className="text-sm sm:text-lg font-black leading-none text-slate-900">?</span>
                <span className="text-[6.5px] sm:text-[8.5px] font-black uppercase tracking-tight mt-0.5 leading-none">
                  Kesempatan
                </span>
              </button>
            </div>

            {/* Layer 3D Overlay: Bangunan Berdiri (SVG) */}
            <div
              className={`pointer-events-none absolute inset-0 ${is25D ? 'mnp-preserve-3d' : ''
                }`}
            >
              {Object.entries(gameState.properties).map(([idxStr, ownership]) => {
                const tileIndex = Number(idxStr);
                const tile = BOARD_TILES[tileIndex];
                if (!tile) return null;
                const owner = playerMap.get(ownership.ownerId);
                if (!owner) return null;

                const pos = getBoardGridPosition(tileIndex);
                const painterZ = 10 + pos.row + pos.col;
                const ownerColor =
                  MONOPOLY_TOKENS[owner.tokenIndex % MONOPOLY_TOKENS.length]?.bg ?? '#2563EB';

                return (
                  <div
                    key={`bld-${tileIndex}`}
                    style={{
                      left: getTrackAnchor(pos.col, 'col'),
                      top: getTrackAnchor(pos.row, 'row'),
                      zIndex: painterZ,
                      transformOrigin: is25D ? '0 0' : '50% 100%',
                      transform: is25D
                        ? 'translate3d(0, 0, 4px) rotateZ(-45deg) rotateX(-46deg) translate(-50%, -90%)'
                        : 'var(--mnp-building-transform, translate(-50%, -82%))',
                    }}
                    className="mnp-building absolute"
                    data-shared-tile={playersByTile.has(tileIndex)}
                  >
                    <Building3DSvg
                      houses={ownership.houses}
                      tile={tile}
                      playerColor={ownerColor}
                      sizeClass={
                        ownership.houses >= 5
                          ? 'w-10 h-10 sm:w-12 sm:h-12'
                          : 'w-8 h-8 sm:w-10 sm:h-10'
                      }
                      title={`${tile.name} · ${getBuildingLabel(ownership.houses)} (${owner.name})`}
                    />
                  </div>
                );
              })}

              {/* Layer 3D Overlay: Bidak Pemain Berdiri */}
              {Array.from(playersByTile.entries()).map(([tileIdx, group]) => {
                const pos = getBoardGridPosition(tileIdx);
                const baseLeft = getTrackAnchor(pos.col, 'col');
                const baseTop = getTrackAnchor(pos.row, 'row');
                const painterZ = 30 + pos.row + pos.col;

                return group.map((player, slotIdx) => {
                  const spreadAngle = (slotIdx / Math.max(1, group.length)) * Math.PI * 2;
                  const spreadRadius = group.length > 1 ? 1.85 : 0;
                  const offsetLeft = Math.cos(spreadAngle) * spreadRadius;
                  const offsetTop = Math.sin(spreadAngle) * spreadRadius;
                  const isActive = activePlayer?.id === player.id;
                  const isMoving = movingPlayerId === player.id;

                  return (
                    <div
                      key={`pawn-${player.id}`}
                      data-shared-tile={Boolean(gameState.properties[tileIdx])}
                      style={{
                        left: `calc(${baseLeft} + var(--mnp-pawn-spread, 1) * ${offsetLeft}%)`,
                        top: `calc(${baseTop} + var(--mnp-pawn-spread, 1) * ${offsetTop}%)`,
                        zIndex: painterZ + Math.round(offsetTop * 2) + (isActive ? 6 : slotIdx),
                        transformOrigin: is25D ? '0 0' : 'var(--mnp-pawn-origin, 50% 88%)',
                        transform: is25D
                          ? 'translate3d(0, 0, 6px) rotateZ(-45deg) rotateX(-46deg) translate(-50%, -90%)'
                          : 'var(--mnp-pawn-transform, translate(-50%, -78%))',
                      }}
                      className="mnp-pawn absolute transition-all duration-150 ease-out"
                    >
                      <Pawn3DFigure
                        player={player}
                        isActive={isActive}
                        isMoving={isMoving}
                      />
                    </div>
                  );
                });
              })}
            </div>
          </div>
        </div>

        {/* Overlay UI Tegak di Tengah Panggung: Dadu Jatuh & Aksi Mengambang */}
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-4">
          {/* Dadu 2D/2.5D Jatuh dari Atas (tersembunyi sebelum dilempar & saat selesai) */}
          {visualDice && dicePhase !== 'idle' && (
            <div className="mb-2 flex flex-col items-center">
              <div className="flex items-center gap-3">
                <DiceFace
                  value={visualDice[0]}
                  isDouble={visualDice[0] === visualDice[1]}
                  isDropping={dicePhase === 'rolling'}
                  animClass={
                    dicePhase === 'rolling'
                      ? 'mnp-dice-drop-left'
                      : dicePhase === 'reveal'
                        ? 'mnp-dice-land'
                        : ''
                  }
                />
                <DiceFace
                  value={visualDice[1]}
                  isDouble={visualDice[0] === visualDice[1]}
                  isDropping={dicePhase === 'rolling'}
                  animClass={
                    dicePhase === 'rolling'
                      ? 'mnp-dice-drop-right'
                      : dicePhase === 'reveal'
                        ? 'mnp-dice-land'
                        : ''
                  }
                />
              </div>

              {dicePhase !== 'rolling' && (
                <div className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-950/85 text-white text-[11px] font-black border border-white/20 shadow mnp-result-pop">
                  {visualDice[0] + visualDice[1]}
                  {visualDice[0] === visualDice[1] ? ' · KEMBAR!' : ''}
                </div>
              )}
            </div>
          )}

          {canDrawDeckFromBoard ? (
            <button
              type="button"
              onClick={onDrawCard}
              className="pointer-events-auto px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black border-2 border-yellow-100 shadow-xl cursor-pointer"
            >
              Ambil Kartu {landedDeckKind === 'chance' ? 'Kesempatan' : 'Dana Umum'}
            </button>
          ) : (
            hasHiddenPendingAction && (
              <button
                type="button"
                onClick={onOpenPendingAction}
                className="pointer-events-auto px-4 py-2 rounded-full bg-slate-900/90 hover:bg-slate-900 text-amber-300 text-xs font-black border border-amber-300/60 shadow-xl cursor-pointer"
              >
                {gameState.turnStage === 'select_festival'
                  ? 'Pilih Kota Festival'
                  : gameState.turnStage === 'resolve_debt'
                    ? 'Lunasi Tagihan'
                    : gameState.turnStage === 'await_roll' && activePlayer?.inJail
                      ? 'Opsi Pulau Terpencil'
                      : 'Lanjutkan Aksi'}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};
