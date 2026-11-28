import { useEffect, useMemo, useState } from 'react';
import { BOARD_SIZE } from '../boardTransitions';
import { getAllLegalRugPlacements } from '../gameEngine';
import {
  MARRAKECH_COLOR_META,
  type AssamPosition,
  type Coord,
  type Direction,
  type MarrakechState,
} from '../types';

interface MarrakechBoardProps {
  state: MarrakechState;
  myPlayerId: string;
  isMyTurn: boolean;
  firstCell: Coord | null;
  secondCell: Coord | null;
  onSelectCell: (coord: Coord) => void;
}

const PAD = 81;
const INNER = 738;
const CELL = INNER / 7;

function cellCenter(index: number): number {
  return PAD + (index + 0.5) * CELL;
}

function buildEdgeCurvePaths(): string[] {
  const paths: string[] = [];
  const near = PAD;
  const far = PAD + INNER;

  // Sudut kiri atas: (0,0) UP <-> LEFT
  paths.push(
    `M ${cellCenter(0)} ${near} C ${cellCenter(0)} 22, 22 ${cellCenter(0)}, ${near} ${cellCenter(0)}`,
  );
  // Pasangan sisi atas: 1<->2, 3<->4, 5<->6
  for (const [a, b] of [
    [1, 2],
    [3, 4],
    [5, 6],
  ]) {
    const x1 = cellCenter(a);
    const x2 = cellCenter(b);
    paths.push(`M ${x1} ${near} C ${x1} 20, ${x2} 20, ${x2} ${near}`);
  }

  // Pasangan sisi kiri: 1<->2, 3<->4, 5<->6
  for (const [a, b] of [
    [1, 2],
    [3, 4],
    [5, 6],
  ]) {
    const y1 = cellCenter(a);
    const y2 = cellCenter(b);
    paths.push(`M ${near} ${y1} C 20 ${y1}, 20 ${y2}, ${near} ${y2}`);
  }

  // Sudut kanan bawah: (6,6) DOWN <-> RIGHT
  paths.push(
    `M ${cellCenter(6)} ${far} C ${cellCenter(6)} 878, 878 ${cellCenter(6)}, ${far} ${cellCenter(6)}`,
  );
  // Pasangan sisi bawah: 0<->1, 2<->3, 4<->5
  for (const [a, b] of [
    [0, 1],
    [2, 3],
    [4, 5],
  ]) {
    const x1 = cellCenter(a);
    const x2 = cellCenter(b);
    paths.push(`M ${x1} ${far} C ${x1} 880, ${x2} 880, ${x2} ${far}`);
  }

  // Pasangan sisi kanan: 0<->1, 2<->3, 4<->5
  for (const [a, b] of [
    [0, 1],
    [2, 3],
    [4, 5],
  ]) {
    const y1 = cellCenter(a);
    const y2 = cellCenter(b);
    paths.push(`M ${far} ${y1} C 880 ${y1}, 880 ${y2}, ${far} ${y2}`);
  }

  return paths;
}

const EDGE_CURVE_PATHS = buildEdgeCurvePaths();

const DIR_ROTATION: Record<Direction, number> = {
  UP: 0,
  RIGHT: 90,
  DOWN: 180,
  LEFT: 270,
};

export function MarrakechBoard({
  state,
  isMyTurn,
  firstCell,
  secondCell,
  onSelectCell,
}: MarrakechBoardProps) {
  const [animatedAssam, setAnimatedAssam] = useState<AssamPosition>(state.assam);
  const [highlightedRentEventId, setHighlightedRentEventId] = useState<number | null>(
    null,
  );

  // Animasi pergerakan Assam langkah demi langkah agar perjalanan melewati lengkungan tepi terbaca jelas
  useEffect(() => {
    const rollEv = state.lastRollEvent;
    if (!rollEv || rollEv.path.length === 0) {
      setAnimatedAssam(state.assam);
      return;
    }

    let stepIdx = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const advance = () => {
      if (stepIdx < rollEv.path.length) {
        setAnimatedAssam(rollEv.path[stepIdx]);
        stepIdx += 1;
        timers.push(setTimeout(advance, 220));
      } else {
        setAnimatedAssam(state.assam);
      }
    };
    timers.push(setTimeout(advance, 40));

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [state.assam, state.lastRollEvent]);

  // Highlight klaster sewa BFS selama 3.5 detik setiap kali terjadi sewa
  useEffect(() => {
    if (!state.lastRentEvent) return;
    const evId = state.lastRentEvent.eventId;
    setHighlightedRentEventId(evId);
    const timer = setTimeout(() => {
      setHighlightedRentEventId((cur) => (cur === evId ? null : cur));
    }, 3500);
    return () => clearTimeout(timer);
  }, [state.lastRentEvent]);

  const ownerColorMap = useMemo(() => {
    const map = new Map<string, (typeof MARRAKECH_COLOR_META)[keyof typeof MARRAKECH_COLOR_META]>();
    for (const p of state.players) {
      map.set(p.id, MARRAKECH_COLOR_META[p.color]);
    }
    return map;
  }, [state.players]);

  const isPlacing =
    state.phase === 'playing' && isMyTurn && state.turnPhase === 'PLACE_RUG';

  const legalPlacements = useMemo(() => {
    if (!isPlacing) return [];
    return getAllLegalRugPlacements(state.board, state.assam);
  }, [isPlacing, state.assam, state.board]);

  const legalFirstKeys = useMemo(() => {
    const set = new Set<string>();
    for (const p of legalPlacements) {
      set.add(`${p.cell1.r},${p.cell1.c}`);
      set.add(`${p.cell2.r},${p.cell2.c}`);
    }
    return set;
  }, [legalPlacements]);

  const legalSecondKeys = useMemo(() => {
    const set = new Set<string>();
    if (!firstCell) return set;
    for (const p of legalPlacements) {
      if (p.cell1.r === firstCell.r && p.cell1.c === firstCell.c) {
        set.add(`${p.cell2.r},${p.cell2.c}`);
      } else if (p.cell2.r === firstCell.r && p.cell2.c === firstCell.c) {
        set.add(`${p.cell1.r},${p.cell1.c}`);
      }
    }
    return set;
  }, [firstCell, legalPlacements]);

  const rentClusterSet = useMemo(() => {
    const set = new Set<string>();
    if (
      state.lastRentEvent &&
      highlightedRentEventId === state.lastRentEvent.eventId
    ) {
      for (const c of state.lastRentEvent.cluster) {
        set.add(`${c.r},${c.c}`);
      }
    }
    return set;
  }, [highlightedRentEventId, state.lastRentEvent]);

  const activeRentBadge =
    state.lastRentEvent && highlightedRentEventId === state.lastRentEvent.eventId
      ? state.lastRentEvent
      : null;

  return (
    <div className="relative h-full w-auto max-w-full max-h-[min(100%,460px)] lg:w-full lg:h-auto lg:max-w-[540px] lg:max-h-none aspect-square mx-auto bg-[#EFE6D5] rounded-2xl border-2 border-[#C8B496] shadow-md select-none">
      {/* SVG jalur lengkung pembalik arah di tepi papan */}
      <svg
        viewBox="0 0 900 900"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {EDGE_CURVE_PATHS.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="#8B6F4E"
            strokeWidth="5"
            strokeDasharray="10 6"
            strokeLinecap="round"
            opacity="0.72"
          />
        ))}
      </svg>

      {/* Grid 7x7 tepat di area tengah (inset 9% menyisakan trek lengkung tepi) */}
      <div
        role="grid"
        aria-label="Papan pasar Marrakech 7 kali 7"
        className="absolute inset-[9%] grid grid-cols-7 grid-rows-7 gap-[2px] bg-[#D6C6AE] p-[2px] rounded-lg border border-[#A68B67]"
      >
        {Array.from({ length: BOARD_SIZE }, (_, r) =>
          Array.from({ length: BOARD_SIZE }, (_, c) => {
            const key = `${r},${c}`;
            const cell = state.board[r][c];
            const colorMeta = cell ? ownerColorMap.get(cell.ownerId) : null;

            const isAssamHere = animatedAssam.r === r && animatedAssam.c === c;
            const isFirstSelected = firstCell?.r === r && firstCell?.c === c;
            const isSecondSelected = secondCell?.r === r && secondCell?.c === c;
            const isLegalFirst = isPlacing && !firstCell && legalFirstKeys.has(key);
            const isLegalSecond = isPlacing && Boolean(firstCell) && legalSecondKeys.has(key);
            const isRentHighlighted = rentClusterSet.has(key);
            const canClick = isLegalFirst || isLegalSecond || isFirstSelected;

            // Gabungkan dua petak karpet dengan rugId yang sama tanpa garis batas tengah
            const sameTop = Boolean(cell && state.board[r - 1]?.[c]?.rugId === cell.rugId);
            const sameBottom = Boolean(cell && state.board[r + 1]?.[c]?.rugId === cell.rugId);
            const sameLeft = Boolean(cell && state.board[r]?.[c - 1]?.rugId === cell.rugId);
            const sameRight = Boolean(cell && state.board[r]?.[c + 1]?.rugId === cell.rugId);

            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                disabled={!canClick}
                onClick={() => canClick && onSelectCell({ r, c })}
                aria-label={`Petak ${r + 1},${c + 1}${
                  colorMeta ? `, karpet ${colorMeta.label}` : ', kosong'
                }`}
                className={[
                  'relative flex items-center justify-center transition-all overflow-visible',
                  !cell ? 'bg-[#F8F3EA] rounded-[3px]' : colorMeta?.bg ?? 'bg-slate-400',
                  cell && !sameTop ? 'border-t-2 border-t-black/45' : '',
                  cell && !sameBottom ? 'border-b-2 border-b-black/45' : '',
                  cell && !sameLeft ? 'border-l-2 border-l-black/45' : '',
                  cell && !sameRight ? 'border-r-2 border-r-black/45' : '',
                  canClick ? 'cursor-pointer hover:brightness-105' : 'cursor-default',
                  isRentHighlighted ? 'ring-2 ring-amber-300 brightness-110 z-10' : '',
                ].join(' ')}
              >
                {/* Efek sambungan visual halus di tengah karpet 1x2 agar tetap menyatu */}
                {cell && sameRight && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: colorMeta?.hex }}
                    className="absolute -right-[3px] top-[2px] bottom-[2px] w-[4px] z-10 pointer-events-none"
                  />
                )}
                {cell && sameBottom && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: colorMeta?.hex }}
                    className="absolute -bottom-[3px] left-[2px] right-[2px] h-[4px] z-10 pointer-events-none"
                  />
                )}

                {/* Highlight petak legal saat fase pasang karpet */}
                {(isLegalFirst || isLegalSecond) && !isFirstSelected && !isSecondSelected && (
                  <span
                    aria-hidden="true"
                    className={[
                      'absolute inset-[3px] rounded border-2 pointer-events-none z-20',
                      isLegalSecond
                        ? 'border-emerald-300 bg-emerald-400/30 animate-pulse'
                        : 'border-[#183B56]/70 bg-white/35',
                    ].join(' ')}
                  />
                )}

                {/* Preview karpet terpilih */}
                {(isFirstSelected || isSecondSelected) && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#183B56]/35 ring-2 ring-[#183B56] z-20 pointer-events-none flex items-center justify-center"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-white shadow" />
                  </span>
                )}

                {/* Token Assam dengan panah arah hadap yang jelas */}
                {isAssamHere && (
                  <div
                    aria-label={`Assam di baris ${r + 1} kolom ${c + 1} menghadap ${animatedAssam.dir}`}
                    className="relative z-30 w-[82%] h-[82%] rounded-full bg-[#183B56] border-2 border-amber-300 shadow-md flex items-center justify-center transition-transform duration-150"
                    style={{ transform: `rotate(${DIR_ROTATION[animatedAssam.dir]}deg)` }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4/5 h-4/5 text-amber-300"
                      fill="currentColor"
                    >
                      <path d="M12 3l6.5 9h-4v8h-5v-8h-4L12 3z" />
                    </svg>
                  </div>
                )}
              </button>
            );
          }),
        )}
      </div>

      {/* Badge pemberitahuan sewa BFS sementara */}
      {activeRentBadge && (
        <div
          role="status"
          className={[
            'absolute top-2.5 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full text-white text-[11px] sm:text-xs font-extrabold shadow-lg border whitespace-nowrap max-w-[92%] truncate',
            activeRentBadge.bankrupted
              ? 'bg-red-700 border-red-200'
              : 'bg-[#183B56] border-amber-300',
          ].join(' ')}
        >
          {activeRentBadge.bankrupted
            ? `${activeRentBadge.payerName} BANGKRUT! Bayar sisa ${activeRentBadge.amountPaid}/${activeRentBadge.amountDue} Dirham ke ${activeRentBadge.receiverName}`
            : `Menginjak karpet ${activeRentBadge.receiverName}: ${activeRentBadge.payerName} bayar ${activeRentBadge.amountPaid} Dirham`}
        </div>
      )}
    </div>
  );
}
