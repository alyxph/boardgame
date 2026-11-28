import type { BoardCell, Coord, LastMove, TeamColor } from '../types/game';
import { SUIT_SYMBOLS } from '../types/game';
import { isRedSuit, parseCardCode } from '../game/deck';
import { SuitIcon } from './SuitIcon';

interface GameBoardProps {
  board: BoardCell[][];
  validTargets: Coord[];
  highlightMode: 'place' | 'remove' | null;
  lastMove: LastMove | null;
  disabled: boolean;
  zoomed?: boolean;
  onCellClick: (row: number, col: number) => void;
}

const CHIP_STYLE: Record<TeamColor, { fill: string; ring: string; lockedBg: string }> = {
  blue: {
    fill: 'bg-[#1D63DC]',
    ring: 'border-[#0F3F96]',
    lockedBg: 'bg-blue-50',
  },
  green: {
    fill: 'bg-[#15803D]',
    ring: 'border-[#0B5226]',
    lockedBg: 'bg-emerald-50',
  },
  red: {
    fill: 'bg-[#DC2626]',
    ring: 'border-[#991B1B]',
    lockedBg: 'bg-red-50',
  },
};

export function GameBoard({
  board,
  validTargets,
  highlightMode,
  lastMove,
  disabled,
  zoomed = false,
  onCellClick,
}: GameBoardProps) {
  const validSet = new Set(validTargets.map((c) => `${c.row},${c.col}`));

  const gridElement = (
    <div
      className={[
        'bg-[#102A43] border-2 border-[#0B1E33] ring-1 ring-inset ring-amber-300/35 rounded-xl shadow-md',
        zoomed
          ? 'w-[560px] max-w-none p-2'
          : 'w-full h-full max-w-[660px] max-h-[min(100%,calc(100vw_*_1.42),740px)] lg:h-auto lg:max-h-none mx-auto p-1 sm:p-2',
      ].join(' ')}
    >
      <div
        role="grid"
        aria-label="Papan Sequence 10 kali 10"
        className={
          zoomed
            ? 'grid grid-cols-10 gap-[2px] sm:gap-1 aspect-square'
            : 'grid grid-cols-10 grid-rows-[repeat(10,minmax(0,1fr))] gap-[2px] sm:gap-1 w-full h-full lg:h-auto lg:aspect-square'
        }
      >
        {board.map((row) =>
          row.map((cell) => {
            const key = `${cell.row},${cell.col}`;
            const isValid = !disabled && validSet.has(key);
            const isLast =
              lastMove?.row === cell.row &&
              lastMove?.col === cell.col &&
              (lastMove.action === 'place' || lastMove.action === 'remove');

            if (cell.card === 'FREE') {
              return (
                <div
                  key={key}
                  role="gridcell"
                  aria-label="Kotak sudut FREE (Joker)"
                  className="relative flex flex-col items-center justify-center rounded-[4px] sm:rounded-[5px] bg-white border border-amber-400 shadow-[0_1px_2px_rgba(0,0,0,0.28)] select-none overflow-hidden"
                >
                  <span
                    aria-hidden="true"
                    className="hidden sm:block absolute inset-[3px] rounded-[2px] border border-amber-400/60 bg-amber-50/40 pointer-events-none"
                  />
                  {/* Indeks pojok kiri atas & kanan bawah bertuliskan JOKER/★ */}
                  <span
                    aria-hidden="true"
                    className="absolute top-[1.5px] left-[2.5px] sm:top-[2.5px] sm:left-[3.5px] text-[7px] sm:text-[9px] font-extrabold text-[#C62828] leading-none"
                  >
                    ★
                  </span>
                  <span
                    aria-hidden="true"
                    className="hidden sm:block rotate-180 absolute bottom-[2.5px] right-[3.5px] text-[9px] font-extrabold text-[#C62828] leading-none"
                  >
                    ★
                  </span>

                  {/* Ilustrasi topi Jester / Joker */}
                  <svg
                    viewBox="0 0 32 26"
                    aria-hidden="true"
                    className="w-4 h-3.5 sm:w-6 sm:h-5 mt-0.5"
                  >
                    {/* Topi jester 3 puncak */}
                    <path
                      d="M5 17C5 10 9 5 12 10L16 4L20 10C23 5 27 10 27 17Z"
                      fill="#183B56"
                      stroke="#D97706"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12 10L16 4L20 10L16 16Z"
                      fill="#C62828"
                    />
                    {/* Lonceng ujung topi */}
                    <circle cx="5" cy="9" r="1.8" fill="#F59E0B" />
                    <circle cx="16" cy="3.5" r="1.9" fill="#F59E0B" />
                    <circle cx="27" cy="9" r="1.8" fill="#F59E0B" />
                    {/* Kerah jester */}
                    <path
                      d="M8 17H24L22 22H10Z"
                      fill="#F59E0B"
                      stroke="#183B56"
                      strokeWidth="1"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <span className="text-[6.5px] sm:text-[8px] font-extrabold tracking-tight uppercase text-[#183B56] leading-none mt-[1px]">
                    FREE
                  </span>
                </div>
              );
            }

            const { rank, suit } = parseCardCode(cell.card);
            const red = isRedSuit(suit);
            const suitSymbol = SUIT_SYMBOLS[suit];
            const chipInfo = cell.chip ? CHIP_STYLE[cell.chip] : null;
            const isRoyalMini = rank === 'Q' || rank === 'K';

            const cellBg = isValid
              ? highlightMode === 'remove'
                ? 'bg-red-100 ring-2 ring-red-500 z-10'
                : 'bg-amber-100 ring-2 ring-amber-400 z-10'
              : cell.locked && chipInfo
                ? chipInfo.lockedBg
                : 'bg-white';

            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                disabled={!isValid}
                onClick={() => onCellClick(cell.row, cell.col)}
                aria-label={`Kotak ${rank}${suitSymbol}${
                  cell.chip ? `, chip ${cell.chip}${cell.locked ? ' terkunci' : ''}` : ''
                }`}
                className={[
                  'relative flex flex-col items-center justify-center rounded-[4px] sm:rounded-[5px] border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.28)] select-none overflow-hidden transition-colors',
                  cellBg,
                  isValid && highlightMode !== 'remove'
                    ? 'border-amber-400'
                    : '',
                  isLast && !isValid ? 'ring-2 ring-sky-400 z-10' : '',
                  isValid ? 'cursor-pointer hover:brightness-95' : 'cursor-default',
                ].join(' ')}
              >
                {/* Bingkai & aksen mahkota tipis bergaya kartu gambar untuk Q dan K */}
                {isRoyalMini && !cell.chip && (
                  <>
                    <span
                      aria-hidden="true"
                      className="hidden sm:block absolute inset-[3px] rounded-[2px] border border-amber-400/60 bg-amber-50/45 pointer-events-none"
                    />
                    <svg
                      viewBox="0 0 16 12"
                      aria-hidden="true"
                      className="hidden sm:block absolute top-[3px] right-[3px] w-2.5 h-2 text-amber-600/80 pointer-events-none"
                      fill="currentColor"
                    >
                      <path d="M1 10L2.5 3L5.5 6.5L8 2L10.5 6.5L13.5 3L15 10Z" />
                    </svg>
                  </>
                )}

                {/* Indeks kiri atas mini-kartu */}
                <div
                  className={[
                    'absolute top-[1.5px] left-[2.5px] sm:top-[3px] sm:left-[4px] flex flex-col items-center leading-none',
                    red ? 'text-[#C62828]' : 'text-[#1A202C]',
                    cell.chip ? 'opacity-25' : 'opacity-100',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'font-extrabold tracking-tighter leading-none',
                      zoomed ? 'text-[11px] sm:text-xs' : 'text-[10px] sm:text-xs',
                    ].join(' ')}
                  >
                    {rank}
                  </span>
                  <SuitIcon
                    suit={suit}
                    className={
                      zoomed
                        ? 'w-2 h-2 mt-[1px]'
                        : 'hidden sm:block w-2 h-2 mt-[1px]'
                    }
                  />
                </div>

                {/* Simbol suit utama di tengah */}
                <div
                  className={[
                    'flex items-center justify-center mt-2 sm:mt-1',
                    red ? 'text-[#C62828]' : 'text-[#1A202C]',
                    cell.chip ? 'opacity-25' : 'opacity-100',
                  ].join(' ')}
                >
                  <SuitIcon
                    suit={suit}
                    className={
                      zoomed ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-3.5 h-3.5 sm:w-5 sm:h-5'
                    }
                  />
                </div>

                {/* Indeks kanan bawah terbalik 180 derajat pada layar desktop / mode zoom */}
                <span
                  aria-hidden="true"
                  className={[
                    'rotate-180 absolute bottom-[2px] right-[3px] font-bold tracking-tighter leading-none',
                    zoomed ? 'block text-[9px]' : 'hidden sm:block text-[9px]',
                    red ? 'text-[#C62828]' : 'text-[#1A202C]',
                    cell.chip ? 'opacity-25' : 'opacity-80',
                  ].join(' ')}
                >
                  {rank}
                </span>

                {/* Chip fisik bergaya token Sequence */}
                {chipInfo && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div
                      className={[
                        'w-[74%] max-h-[74%] aspect-square rounded-full border-2 flex items-center justify-center',
                        'shadow-[inset_0_2px_3px_rgba(255,255,255,0.42),inset_0_-2px_4px_rgba(0,0,0,0.38),0_2px_4px_rgba(0,0,0,0.4)]',
                        chipInfo.fill,
                        cell.locked
                          ? 'border-amber-300 ring-2 ring-amber-400'
                          : chipInfo.ring,
                      ].join(' ')}
                    >
                      <div className="w-[54%] h-[54%] rounded-full border border-white/45 flex items-center justify-center">
                        {cell.locked && (
                          <span
                            className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-amber-200 shadow-xs"
                            title="Chip terkunci dalam Sequence"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tanda target cabut untuk One-Eyed Jack */}
                {isValid && highlightMode === 'remove' && (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-red-600 ring-1 ring-white" />
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );

  if (zoomed) {
    return (
      <div className="w-full h-full overflow-auto touch-pan-x touch-pan-y">
        {gridElement}
      </div>
    );
  }

  return gridElement;
}
