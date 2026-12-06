import React, { useMemo, useState } from 'react';
import {
  BOARD_TILES,
  COLOR_GROUP_META,
  MONOPOLY_TOKENS,
  getBoardGridPosition,
} from '../boardData';
import {
  getBuildingLabel,
  getMinNextUpgradeTarget,
  getTakeoverCost,
  getUpgradeCost,
} from '../rules';
import type {
  BoardTile,
  MonopolyEmoteEvent,
  MonopolyPlayer,
  MonopolySanitizedState,
  PropertyOwnership,
} from '../types';
import { Building3DSvg } from './Building3DSvg';

export interface MonopolyBoardProps {
  gameState: MonopolySanitizedState;
  isMyTurn: boolean;
  displayPositions: Record<string, number>;
  movingPlayerId: string | null;
  visualDice: [number, number] | null;
  dicePhase: 'idle' | 'rolling' | 'reveal' | 'moving';
  isAnimatingMove: boolean;
  boardCallout: { id: number; text: string; tone: 'emerald' | 'red' | 'amber' } | null;
  boardShake: boolean;
  activeEmotes: MonopolyEmoteEvent[];
  onSelectTile: (tileIndex: number) => void;
  showRollCta: boolean;
  onDrawCard: () => void;
  onBuyProperty: (buildLevel?: number) => void;
  onDeclineProperty: () => void;
  onUpgradeProperty: (targetLevel: number) => void;
  onSkipUpgrade: () => void;
  onTakeoverProperty: () => void;
  onDeclineTakeover: () => void;
  onSkipFestival: () => void;
  onPayJailFine: () => void;
  onUseJailCard: () => void;
  onPayDebt: () => void;
  onEndTurn?: () => void;
}

const TOTAL_GRID_UNITS = 11.84;

function getTrackAnchor(pos1Based: number, axis: 'row' | 'col'): string {
  const edge = `var(--mnp-${axis}-edge, ${(1.42 / TOTAL_GRID_UNITS) * 100}%)`;
  if (pos1Based === 1) return `calc(${edge} / 2)`;
  if (pos1Based === 11) return `calc(100% - ${edge} / 2)`;
  return `calc(${edge} + (100% - 2 * ${edge}) * ${(pos1Based - 1.5) / 9})`;
}

function getSpecialTileVisual(tile: BoardTile): { icon: string; badgeBg: string } {
  switch (tile.kind) {
    case 'go':
      return { icon: '🏁', badgeBg: 'bg-emerald-100 text-emerald-800' };
    case 'jail':
      return { icon: '🏝️', badgeBg: 'bg-amber-100 text-amber-800' };
    case 'free_parking':
      return { icon: '🎉', badgeBg: 'bg-rose-100 text-rose-800' };
    case 'go_to_jail':
      return { icon: '✈️', badgeBg: 'bg-sky-100 text-sky-800' };
    case 'chance':
      return { icon: '❓', badgeBg: 'bg-amber-100 text-amber-800' };
    case 'community':
      return { icon: '🎁', badgeBg: 'bg-sky-100 text-sky-800' };
    case 'tax':
      return { icon: '💸', badgeBg: 'bg-slate-200 text-slate-800' };
    case 'railroad':
      return { icon: '🏖️', badgeBg: 'bg-cyan-100 text-cyan-800' };
    case 'utility':
      return { icon: '⚡', badgeBg: 'bg-indigo-100 text-indigo-800' };
    default:
      return { icon: '🏙️', badgeBg: 'bg-slate-100 text-slate-700' };
  }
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
        className={`w-9 h-2 mt-1 rounded-full bg-slate-950/35 blur-[2px] ${
          isDropping ? 'mnp-dice-shadow-drop' : 'opacity-45'
        }`}
      />
    </div>
  );
};

const Pawn3DFigure: React.FC<{
  player: MonopolyPlayer;
  isActive: boolean;
  isMoving: boolean;
}> = ({ player, isActive, isMoving }) => {
  const token =
    MONOPOLY_TOKENS[player.tokenIndex % MONOPOLY_TOKENS.length] ?? MONOPOLY_TOKENS[0];

  return (
    <div
      className={`relative flex flex-col items-center select-none ${isMoving ? 'mnp-pawn-bob' : ''
        }`}
    >
      {/* Halo pemain aktif */}
      {isActive && (
        <span
          className="mnp-pawn-halo absolute -bottom-0.5 w-8 h-3 rounded-full animate-pulse blur-[1px]"
          style={{
            backgroundColor: '#facc15',
            boxShadow: '0 0 12px rgba(250, 204, 21, 0.9)',
          }}
        />
      )}

      {/* Bidak 2.5D dengan simbol token */}
      <div
        className={`relative flex flex-col items-center drop-shadow-[0_4px_5px_rgba(15,23,42,0.55)] ${isActive ? 'scale-110' : 'scale-95'
          }`}
      >
        <div
          className="mnp-pawn-head w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white flex items-center justify-center text-sm sm:text-base font-black text-white shadow-md"
          style={{
            background: `linear-gradient(145deg, ${token.bg}, #0f172a 180%)`,
            boxShadow: isActive
              ? '0 0 0 2px #fde047, 0 4px 10px rgba(15,23,42,0.45)'
              : '0 3px 6px rgba(15,23,42,0.4)',
          }}
          title={`${player.name} (${token.label})`}
        >
          <span className="leading-none">{token.symbol}</span>
        </div>
        {/* Leher & alas bidak 2.5D */}
        <div
          className="mnp-pawn-base w-4 h-2.5 -mt-1 rounded-b-lg border-x border-b border-white/80"
          style={{ backgroundColor: token.bg }}
        />
        <div className="mnp-pawn-base w-6 h-1.5 -mt-0.5 rounded-full bg-slate-900/45 border border-white/50" />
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
          const visual = getSpecialTileVisual(tile);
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
                  <span className="mnp-tile-icon text-[10px] sm:text-sm leading-none mb-0.5">
                    {visual.icon}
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
  boardCallout,
  boardShake,
  activeEmotes,
  onSelectTile,
  showRollCta,
  onDrawCard,
  onBuyProperty,
  onDeclineProperty,
  onUpgradeProperty,
  onSkipUpgrade,
  onTakeoverProperty,
  onDeclineTakeover,
  onSkipFestival,
  onPayJailFine,
  onUseJailCard,
  onPayDebt,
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
  const currentOwnership = currentTile
    ? gameState.properties[currentTile.index]
    : undefined;

  // Siapkan data tombol aksi kontekstual di bar bawah (untuk fallback cepat bila modal ditutup)
  const upgradeTarget = currentOwnership
    ? getMinNextUpgradeTarget(currentOwnership.houses)
    : null;
  const upgradeCost =
    currentTile && currentOwnership && upgradeTarget !== null
      ? getUpgradeCost(currentTile, currentOwnership.houses, upgradeTarget)
      : 0;
  const takeoverCost =
    currentTile && currentOwnership
      ? getTakeoverCost(currentTile, currentOwnership)
      : 0;

  const landedDeckKind =
    currentTile?.kind === 'chance'
      ? 'chance'
      : currentTile?.kind === 'community'
        ? 'community'
        : null;
  const canDrawDeckFromBoard =
    isMyTurn && gameState.turnStage === 'draw_card' && !isAnimatingMove;

  const hasBottomActions =
    (isMyTurn &&
      gameState.turnStage === 'await_roll' &&
      Boolean(activePlayer?.inJail) &&
      !isAnimatingMove) ||
    canDrawDeckFromBoard ||
    (isMyTurn && gameState.turnStage === 'buy_or_pass' && Boolean(currentTile?.price)) ||
    (isMyTurn && gameState.turnStage === 'upgrade_property' && upgradeTarget !== null) ||
    (isMyTurn && gameState.turnStage === 'takeover_or_pass' && Boolean(currentTile)) ||
    (isMyTurn && gameState.turnStage === 'select_festival') ||
    (isMyTurn && gameState.turnStage === 'resolve_debt' && Boolean(gameState.pendingDebt)) ||
    gameState.turnStage === 'turn_end';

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
              <span>💰</span>
              <span>Jackpot ${gameState.freeParkingPool}</span>
            </span>
          )}
          {gameState.festivalTileIndex !== null && BOARD_TILES[gameState.festivalTileIndex] && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] sm:text-[11px] font-bold shadow border border-rose-300/60">
              <span>🎉</span>
              <span>Festival: {BOARD_TILES[gameState.festivalTileIndex].shortName} ×2</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIs25D((prev) => !prev)}
          className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-0.5 sm:py-1 rounded-full bg-slate-900/80 hover:bg-slate-900 text-sky-100 text-[11px] sm:text-xs font-bold border border-sky-400/40 shadow transition cursor-pointer"
          title="Ubah sudut pandang papan antara Diamond 2.5D dan 2D Datar"
        >
          <span>{is25D ? '💎 POV 2.5D' : '🗺️ POV 2D'}</span>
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
                <span className="text-xs sm:text-base leading-none">🎁</span>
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
                <span className="text-xs sm:text-base leading-none">❓</span>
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
                        zIndex: painterZ + (isActive ? 5 : slotIdx),
                        transformOrigin: is25D ? '0 0' : 'var(--mnp-pawn-origin, 50% 100%)',
                        transform: is25D
                          ? 'translate3d(0, 0, 6px) rotateZ(-45deg) rotateX(-46deg) translate(-50%, -92%)'
                          : 'var(--mnp-pawn-transform, translate(-50%, -86%))',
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

        {/* Overlay UI Tegak di Tengah Panggung: Dadu Jatuh, Tombol Lempar Dadu, Callout, Emote */}
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-4">
          {/* Emote melayang */}
          {activeEmotes.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
              {activeEmotes.map((em) => (
                <div
                  key={em.id}
                  className="px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-xs font-bold shadow-lg border border-amber-300 mnp-result-pop"
                >
                  <span className="mr-1">{em.emoji}</span>
                  <span className="text-slate-600 font-semibold">{em.playerName}</span>
                </div>
              ))}
            </div>
          )}

          {/* Banner Callout Momen Penting */}
          {boardCallout && (
            <div
              key={boardCallout.id}
              className={`mb-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-black shadow-xl border-2 banner-burst ${boardCallout.tone === 'emerald'
                ? 'bg-emerald-500 text-white border-emerald-200'
                : boardCallout.tone === 'red'
                  ? 'bg-rose-600 text-white border-rose-200'
                  : 'bg-amber-400 text-slate-950 border-amber-100'
                }`}
            >
              {boardCallout.text}
            </div>
          )}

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
                  {visualDice[0] === visualDice[1] ? ' · KEMBAR! 🎉' : ''}
                </div>
              )}
            </div>
          )}

          {/* Info singkat saat bot/lawan atau sedang memilih festival */}
          {!showRollCta && activePlayer && gameState.phase === 'playing' && (
            <div className="mt-1 px-3 py-1 rounded-full bg-slate-950/70 text-sky-100 text-[11px] font-bold border border-white/15 backdrop-blur-[2px]">
              {gameState.turnStage === 'select_festival' && isMyTurn
                ? '🎉 Klik salah satu kota milikmu di papan!'
                : canDrawDeckFromBoard
                  ? '🃏 Klik tumpukan kartu di tengah papan!'
                  : isMyTurn
                    ? `Giliranmu · ${activePlayer.name}`
                    : `Menunggu ${activePlayer.name}...`}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar: hanya muncul saat ada aksi kontekstual atau transisi giliran */}
      {hasBottomActions && (
        <div className="relative z-20 flex flex-wrap items-center justify-end gap-1.5 px-3 py-1.5 bg-slate-950/75 border-t border-sky-300/20 text-xs">
          {/* Opsi Penjara saat giliran melempar */}
          {isMyTurn && gameState.turnStage === 'await_roll' && activePlayer?.inJail && !isAnimatingMove && (
            <>
              <button
                type="button"
                onClick={onPayJailFine}
                disabled={activePlayer.cash < 50}
                className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold cursor-pointer"
              >
                Bayar $50
              </button>
              {activePlayer.jailFreeCards > 0 && (
                <button
                  type="button"
                  onClick={onUseJailCard}
                  className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
                >
                  Kartu Bebas ({activePlayer.jailFreeCards})
                </button>
              )}
            </>
          )}

          {/* Ambil kartu */}
          {canDrawDeckFromBoard && (
            <button
              type="button"
              onClick={onDrawCard}
              className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
            >
              Ambil Kartu {landedDeckKind === 'chance' ? 'Kesempatan' : 'Dana Umum'}
            </button>
          )}

          {/* Beli / Lewati properti */}
          {isMyTurn && gameState.turnStage === 'buy_or_pass' && currentTile?.price && (
            <>
              <button
                type="button"
                onClick={() => onBuyProperty(0)}
                disabled={(activePlayer?.cash ?? 0) < currentTile.price}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white font-black cursor-pointer"
              >
                Beli ${currentTile.price}
              </button>
              <button
                type="button"
                onClick={onDeclineProperty}
                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold cursor-pointer"
              >
                Lewati
              </button>
            </>
          )}

          {/* Upgrade properti */}
          {isMyTurn && gameState.turnStage === 'upgrade_property' && upgradeTarget !== null && (
            <>
              <button
                type="button"
                onClick={() => onUpgradeProperty(upgradeTarget)}
                disabled={(activePlayer?.cash ?? 0) < upgradeCost}
                className="px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white font-black cursor-pointer"
              >
                Upgrade → {getBuildingLabel(upgradeTarget)} (${upgradeCost})
              </button>
              <button
                type="button"
                onClick={onSkipUpgrade}
                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold cursor-pointer"
              >
                Nanti Saja
              </button>
            </>
          )}

          {/* Takeover properti lawan */}
          {isMyTurn && gameState.turnStage === 'takeover_or_pass' && currentTile && (
            <>
              <button
                type="button"
                onClick={onTakeoverProperty}
                disabled={(activePlayer?.cash ?? 0) < takeoverCost}
                className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-black cursor-pointer"
              >
                Ambil Alih (${takeoverCost})
              </button>
              <button
                type="button"
                onClick={onDeclineTakeover}
                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold cursor-pointer"
              >
                Lewati
              </button>
            </>
          )}

          {/* Pilih Festival */}
          {isMyTurn && gameState.turnStage === 'select_festival' && (
            <button
              type="button"
              onClick={onSkipFestival}
              className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold cursor-pointer"
            >
              Lewati Festival
            </button>
          )}

          {/* Bayar utang */}
          {isMyTurn && gameState.turnStage === 'resolve_debt' && gameState.pendingDebt && (
            <button
              type="button"
              onClick={onPayDebt}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
            >
              Lunasi Utang (${gameState.pendingDebt.amount})
            </button>
          )}

          {/* Status otomatis saat akhir giliran */}
          {gameState.turnStage === 'turn_end' && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 text-sky-200 font-bold">
              Lanjut giliran...
            </span>
          )}
        </div>
      )}
    </div>
  );
};
