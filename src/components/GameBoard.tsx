import type { BoardCell, Coord, LastMove, SequenceLine, TeamColor } from '../types/game';
import { SUIT_SYMBOLS } from '../types/game';
import { isRedSuit, parseCardCode } from '../game/deck';
import { SuitIcon } from './SuitIcon';

interface GameBoardProps {
  board: BoardCell[][];
  sequences: readonly SequenceLine[];
  validTargets: Coord[];
  highlightMode: 'place' | 'remove' | null;
  lastMove: LastMove | null;
  disabled: boolean;
  zoomed?: boolean;
  onCellClick: (row: number, col: number) => void;
}

const CHIP_STYLE: Record<
  TeamColor,
  { bg: string; border: string; innerRing: string; innerDashed: boolean }
> = {
  blue: {
    bg: '#1E40AF',
    border: '#1E3A8A',
    innerRing: 'rgba(191, 219, 254, 0.65)',
    innerDashed: false,
  },
  green: {
    bg: '#16A34A',
    border: '#15803D',
    innerRing: 'rgba(167, 243, 208, 0.65)',
    innerDashed: true,
  },
  red: {
    bg: '#DC2626',
    border: '#991B1B',
    innerRing: 'rgba(254, 202, 202, 0.65)',
    innerDashed: false,
  },
};

const SEQ_STYLE: Record<
  TeamColor,
  { tintBg: string; tintBorder: string; lineColor: string }
> = {
  blue: {
    tintBg: '#E9EEFA',
    tintBorder: '#93C5FD',
    lineColor: '#1E40AF',
  },
  green: {
    tintBg: '#E8F9EE',
    tintBorder: '#86EFAC',
    lineColor: '#16A34A',
  },
  red: {
    tintBg: '#FEE2E2',
    tintBorder: '#FCA5A5',
    lineColor: '#DC2626',
  },
};

export function GameBoard({
  board,
  sequences,
  validTargets,
  highlightMode,
  lastMove,
  disabled,
  zoomed = false,
  onCellClick,
}: GameBoardProps) {
  const validSet = new Set(validTargets.map((c) => `${c.row},${c.col}`));
  const sequenceCellTeam = new Map<string, TeamColor>();
  for (const seq of sequences) {
    for (const pt of seq.cells) {
      sequenceCellTeam.set(`${pt.row},${pt.col}`, seq.team);
    }
  }

  const gridElement = (
    <div
      className={[
        'sequence-board sequence-board-frame border-2 rounded-xl',
        zoomed
          ? 'w-[560px] max-w-none p-2'
          : 'w-full aspect-square max-w-[660px] mx-auto p-1.5 sm:p-2.5',
      ].join(' ')}
    >
      {/* Container 10×10 strictly square dengan gap: 0 agar koordinat SVG viewBox="0 0 1000 1000" sejajar presisi */}
      <div className="relative aspect-square w-full bg-[#CBD5E1] rounded-[8px] overflow-hidden border border-[#CBD5E1]">
        {/* Lapisan 1: Petak kartu & tint latar pastel Sequence */}
        <div
          role="grid"
          aria-label="Papan Sequence 10 kali 10"
          className="relative z-0 grid grid-cols-10 grid-rows-10 gap-0 w-full h-full"
        >
          {board.map((row) =>
            row.map((cell) => {
              const key = `${cell.row},${cell.col}`;
              const isValid = !disabled && validSet.has(key);
              const seqTeam = sequenceCellTeam.get(key) ?? null;
              const isLast =
                lastMove?.row === cell.row &&
                lastMove?.col === cell.col &&
                (lastMove.action === 'place' || lastMove.action === 'remove');

              if (cell.card === 'FREE') {
                const seqTint = seqTeam ? SEQ_STYLE[seqTeam] : null;
                return (
                  <div key={key} className="p-[0.5px] sm:p-[1px] w-full h-full">
                    <div
                      role="gridcell"
                      aria-label="Kotak sudut FREE (Joker)"
                      style={{
                        backgroundColor: seqTint ? seqTint.tintBg : '#FFFBEB',
                        borderColor: seqTint ? seqTint.tintBorder : '#D97706',
                        borderWidth: '1.5px',
                      }}
                      className="relative w-full h-full flex flex-col items-center justify-center rounded-[6px] select-none overflow-hidden"
                    >
                      <span
                        aria-hidden="true"
                        className="text-[11px] sm:text-sm font-bold leading-none text-[#92400E]"
                      >
                        ★
                      </span>
                      <span className="text-[6.5px] sm:text-[8px] font-extrabold tracking-tight uppercase text-[#92400E] leading-none mt-[2px]">
                        FREE
                      </span>
                    </div>
                  </div>
                );
              }

              const { rank, suit } = parseCardCode(cell.card);
              const red = isRedSuit(suit);
              const suitSymbol = SUIT_SYMBOLS[suit];
              const seqTint = seqTeam ? SEQ_STYLE[seqTeam] : null;

              let bgColor = '#FFFFFF';
              let borderColor = '#E2E8F0';
              let borderWidth = '1px';

              if (isValid) {
                if (highlightMode === 'remove') {
                  bgColor = '#FEF2F2';
                  borderColor = '#DC2626';
                  borderWidth = '2px';
                } else {
                  bgColor = '#F0F9FF';
                  borderColor = '#0284C7';
                  borderWidth = '2px';
                }
              } else if (seqTint) {
                bgColor = seqTint.tintBg;
                borderColor = seqTint.tintBorder;
              }

              const lastMoveShadow =
                isLast && !isValid ? 'inset 0 0 0 2.5px #0EA5E9' : undefined;

              return (
                <div key={key} className="p-[0.5px] sm:p-[1px] w-full h-full">
                  <button
                    type="button"
                    role="gridcell"
                    disabled={!isValid}
                    onClick={() => onCellClick(cell.row, cell.col)}
                    aria-label={`Kotak ${rank}${suitSymbol}${
                      cell.chip ? `, chip ${cell.chip}${cell.locked ? ' terkunci' : ''}` : ''
                    }`}
                    style={{
                      backgroundColor: bgColor,
                      borderColor,
                      borderWidth,
                      boxShadow: lastMoveShadow,
                    }}
                    className={[
                      'relative w-full h-full flex flex-col items-center justify-center rounded-[6px] select-none overflow-hidden transition-colors',
                      isValid ? 'cursor-pointer hover:brightness-97 z-10' : 'cursor-default',
                    ].join(' ')}
                  >
                    {/* Indeks kiri atas mini-kartu */}
                    <div
                      className={[
                        'absolute top-[1.5px] left-[2.5px] sm:top-[3px] sm:left-[4px] flex flex-col items-center leading-none',
                        red ? 'text-[#B91C1C]' : 'text-[#1E293B]',
                        cell.chip ? 'opacity-40' : 'opacity-100',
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
                        red ? 'text-[#B91C1C]' : 'text-[#1E293B]',
                        cell.chip ? 'opacity-40' : 'opacity-100',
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
                        red ? 'text-[#B91C1C]' : 'text-[#1E293B]',
                        cell.chip ? 'opacity-40' : 'opacity-75',
                      ].join(' ')}
                    >
                      {rank}
                    </span>
                  </button>
                </div>
              );
            }),
          )}
        </div>

        {/* Lapisan 2: Garis penghubung SVG presisi tepat di atas petak dan di bawah chip */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 w-full h-full"
        >
          {sequences.map((seq) => {
            if (seq.cells.length < 2) return null;
            const first = seq.cells[0];
            const last = seq.cells[seq.cells.length - 1];
            const lineColor = SEQ_STYLE[seq.team].lineColor;
            return (
              <line
                key={seq.id}
                x1={first.col * 100 + 50}
                y1={first.row * 100 + 50}
                x2={last.col * 100 + 50}
                y2={last.row * 100 + 50}
                stroke={lineColor}
                strokeWidth={14}
                strokeLinecap="round"
                strokeOpacity={0.68}
              />
            );
          })}
        </svg>

        {/* Lapisan 3: Chip tim flat taktil dengan tanda terkunci putih halus di tengah */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 grid grid-cols-10 grid-rows-10 gap-0 w-full h-full"
        >
          {board.map((row) =>
            row.map((cell) => {
              const key = `chip-${cell.row},${cell.col}`;
              if (!cell.chip) {
                return <div key={key} className="w-full h-full" />;
              }

              const chip = CHIP_STYLE[cell.chip];
              const isRemovable =
                !disabled &&
                highlightMode === 'remove' &&
                validSet.has(`${cell.row},${cell.col}`);

              return (
                <div
                  key={key}
                  className="relative w-full h-full flex items-center justify-center"
                >
                  <div
                    style={{
                      backgroundColor: chip.bg,
                      borderColor: chip.border,
                      boxShadow: '0 2px 4px rgba(15, 23, 42, 0.2)',
                    }}
                    className="w-[72%] aspect-square rounded-full border-2 flex items-center justify-center"
                  >
                    <div
                      style={{ borderColor: chip.innerRing }}
                      className={`w-[62%] h-[62%] rounded-full border ${
                        chip.innerDashed ? 'border-dashed' : 'border-solid'
                      } flex items-center justify-center`}
                    >
                      {cell.locked && (
                        <svg
                          viewBox="0 0 16 16"
                          className="w-[52%] h-[52%] opacity-90"
                          fill="#FFFFFF"
                          aria-hidden="true"
                        >
                          <title>Chip terkunci dalam Sequence</title>
                          <path d="M8 1.4l1.95 4.08 4.48.62-3.26 3.14.79 4.46L8 11.56l-3.96 2.14.79-4.46-3.26-3.14 4.48-.62L8 1.4z" />
                        </svg>
                      )}
                    </div>
                  </div>
                  {isRemovable && (
                    <span className="absolute top-[10%] right-[10%] w-2 h-2 rounded-full bg-[#DC2626] ring-1 ring-white" />
                  )}
                </div>
              );
            }),
          )}
        </div>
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
