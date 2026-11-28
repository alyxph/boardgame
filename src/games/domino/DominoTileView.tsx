import type { DominoTile } from './types';

interface DominoTileViewProps {
  tile: DominoTile;
  /** Nilai sisi pertama (atas untuk vertikal, kiri untuk horizontal). Default: tile.a */
  firstVal?: number;
  /** Nilai sisi kedua (bawah untuk vertikal, kanan untuk horizontal). Default: tile.b */
  secondVal?: number;
  orientation?: 'vertical' | 'horizontal';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  highlightLast?: boolean;
  onClick?: () => void;
  className?: string;
}

const VERTICAL_PIP_MAP: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const HORIZONTAL_PIP_MAP: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 1, 2, 6, 7, 8],
};

const SIZE_CLASSES = {
  vertical: {
    xs: 'w-6 h-12 rounded-[4px]',
    sm: 'w-7 h-14 rounded-[5px]',
    md: 'w-10 h-20 sm:w-11 sm:h-[88px] rounded-lg',
    lg: 'w-12 h-24 rounded-xl',
  },
  horizontal: {
    xs: 'w-12 h-6 rounded-[4px]',
    sm: 'w-14 h-7 rounded-[5px]',
    md: 'w-20 h-10 sm:w-[88px] sm:h-11 rounded-lg',
    lg: 'w-24 h-12 rounded-xl',
  },
} as const;

const PIP_SIZE_CLASS = {
  xs: 'w-1 h-1',
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
} as const;

const PIP_COLOR_BY_VALUE: Record<number, string> = {
  0: 'bg-transparent',
  1: 'bg-[#C62828]',
  2: 'bg-[#183B56]',
  3: 'bg-[#15803D]',
  4: 'bg-[#1D63DC]',
  5: 'bg-[#B45309]',
  6: 'bg-[#183B56]',
};

function PipHalf({
  value,
  orientation,
  size,
}: {
  value: number;
  orientation: 'vertical' | 'horizontal';
  size: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const activeIndices =
    orientation === 'vertical'
      ? VERTICAL_PIP_MAP[value] ?? []
      : HORIZONTAL_PIP_MAP[value] ?? [];
  const activeSet = new Set(activeIndices);
  const pipColor = PIP_COLOR_BY_VALUE[value] ?? 'bg-[#183B56]';
  const pipSize =
    value === 1 && (size === 'md' || size === 'lg')
      ? 'w-2.5 h-2.5 sm:w-3 sm:h-3'
      : PIP_SIZE_CLASS[size];

  return (
    <div
      className={[
        'grid grid-cols-3 grid-rows-3 place-items-center',
        size === 'xs'
          ? 'p-[2px]'
          : size === 'sm'
            ? 'p-[3px]'
            : 'p-1.5',
        orientation === 'vertical' ? 'w-full h-1/2' : 'w-1/2 h-full',
      ].join(' ')}
    >
      {Array.from({ length: 9 }, (_, idx) => (
        <span
          key={idx}
          className={[
            'rounded-full block',
            pipSize,
            activeSet.has(idx) ? pipColor : 'opacity-0',
          ].join(' ')}
        />
      ))}
    </div>
  );
}

export function DominoTileView({
  tile,
  firstVal,
  secondVal,
  orientation = 'vertical',
  size = 'md',
  selected = false,
  playable = false,
  dimmed = false,
  highlightLast = false,
  onClick,
  className = '',
}: DominoTileViewProps) {
  const v1 = firstVal ?? tile.a;
  const v2 = secondVal ?? tile.b;
  const interactive = Boolean(onClick);

  const borderClass = selected
    ? 'border-2 border-[#183B56] ring-2 ring-[#1D74F5]/60 -translate-y-2 shadow-lg'
    : highlightLast
      ? 'border-2 border-amber-400 ring-2 ring-amber-300/60 shadow-md'
      : playable
        ? 'border-2 border-emerald-500 shadow-sm hover:-translate-y-0.5'
        : 'border border-slate-300 shadow-[0_2px_4px_rgba(15,23,42,0.18)]';

  const content = (
    <>
      <PipHalf value={v1} orientation={orientation} size={size} />
      <div
        aria-hidden="true"
        className={
          orientation === 'vertical'
            ? 'w-[76%] h-[1.5px] bg-slate-400/80 mx-auto shrink-0'
            : 'h-[76%] w-[1.5px] bg-slate-400/80 my-auto shrink-0'
        }
      />
      <PipHalf value={v2} orientation={orientation} size={size} />
    </>
  );

  const sharedClasses = [
    'relative bg-[#FFFDF7] flex select-none shrink-0 transition-all duration-150',
    orientation === 'vertical' ? 'flex-col' : 'flex-row',
    SIZE_CLASSES[orientation][size],
    borderClass,
    dimmed ? 'opacity-45' : 'opacity-100',
    interactive ? 'cursor-pointer' : 'cursor-default',
    className,
  ].join(' ');

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Kartu domino ${tile.a} dan ${tile.b}`}
        aria-pressed={selected}
        className={sharedClasses}
      >
        {content}
      </button>
    );
  }

  return (
    <div aria-label={`Kartu domino ${v1} | ${v2}`} className={sharedClasses}>
      {content}
    </div>
  );
}

export function DominoTileBack({ count }: { count: number }) {
  return (
    <div className="inline-flex items-center gap-1" title={`${count} kartu tersisa`}>
      <span
        aria-hidden="true"
        className="w-3.5 h-5 rounded-[3px] bg-[#183B56] border border-amber-300/60 shadow-xs inline-flex items-center justify-center"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-300/80" />
      </span>
      <span className="text-[11px] font-bold tabular-nums">{count}</span>
    </div>
  );
}
