import type { PieceColor } from '../types';

interface PieceProps {
  color: PieceColor;
  isKing: boolean;
  isMovable?: boolean;
  isSelected?: boolean;
  isLockedChain?: boolean;
  isPendingCaptured?: boolean;
  isTargetCaptured?: boolean;
  isDragging?: boolean;
}

export function Piece({
  color,
  isKing,
  isMovable = false,
  isSelected = false,
  isLockedChain = false,
  isPendingCaptured = false,
  isTargetCaptured = false,
  isDragging = false,
}: PieceProps) {
  const isWhite = color === 'white';

  const discStyle: React.CSSProperties = isWhite
    ? {
        background:
          'radial-gradient(circle at 34% 28%, #FFFFFF 0%, #EEF2F5 62%, #CBD5E1 100%)',
        border: '2px solid #CBD5E1',
        boxShadow: isDragging
          ? '0 10px 18px rgba(15, 23, 42, 0.42), inset 0 -2px 4px rgba(100, 116, 139, 0.28)'
          : '0 3px 6px rgba(15, 23, 42, 0.34), inset 0 -2px 3px rgba(100, 116, 139, 0.25)',
      }
    : {
        background:
          'radial-gradient(circle at 34% 28%, #475569 0%, #1E293B 58%, #0B111A 100%)',
        border: '2px solid #475569',
        boxShadow: isDragging
          ? '0 10px 18px rgba(2, 6, 23, 0.58), inset 0 -2px 4px rgba(0, 0, 0, 0.55)'
          : '0 3px 6px rgba(2, 6, 23, 0.48), inset 0 -2px 3px rgba(0, 0, 0, 0.5)',
      };

  const ringClass = isLockedChain
    ? 'ring-3 ring-amber-400 ring-offset-1 ring-offset-transparent'
    : isSelected
      ? 'ring-3 ring-amber-300 ring-offset-1 ring-offset-transparent scale-105'
      : isTargetCaptured
        ? 'ring-3 ring-red-400/90'
        : isMovable
          ? 'ring-2 ring-emerald-300/85'
          : '';

  return (
    <div
      className={[
        'relative w-[78%] h-[78%] rounded-full flex items-center justify-center transition-all duration-200 select-none',
        ringClass,
        isPendingCaptured ? 'opacity-40 scale-90 grayscale' : '',
      ].join(' ')}
      style={discStyle}
    >
      {/* Cincin ukiran konsentris taktil */}
      <span
        aria-hidden="true"
        className={`absolute inset-[15%] rounded-full border ${
          isWhite ? 'border-slate-400/60' : 'border-slate-500/55'
        }`}
      />
      <span
        aria-hidden="true"
        className={`absolute inset-[29%] rounded-full border ${
          isWhite ? 'border-slate-400/45' : 'border-slate-500/40'
        }`}
      />

      {isKing && (
        <svg
          viewBox="0 0 24 24"
          aria-label="Raja"
          className="relative z-10 w-[52%] h-[52%] drop-shadow-xs"
          fill={isWhite ? '#D97706' : '#F59E0B'}
          stroke={isWhite ? '#92400E' : '#FDE68A'}
          strokeWidth="1.2"
          strokeLinejoin="round"
        >
          <path d="M4 18h16l1.5-9-5 4-4.5-6.5L7.5 13l-5-4L4 18Z" />
        </svg>
      )}
    </div>
  );
}
