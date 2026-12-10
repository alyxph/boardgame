import { UNO_COLOR_META, formatUnoCardLabel } from '../deck';
import type { UnoCard, UnoCardValue } from '../types';

interface UnoCardViewProps {
  card?: UnoCard;
  faceDown?: boolean;
  playable?: boolean;
  shaking?: boolean;
  isNew?: boolean;
  enterAnim?: boolean;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-14 h-20 rounded-lg text-xs',
  md: 'w-[5rem] h-[7.2rem] sm:w-[5.75rem] sm:h-[8.3rem] rounded-xl text-sm',
  lg: 'w-28 h-40 sm:w-32 sm:h-44 rounded-2xl text-base',
};

function cornerLabel(value: UnoCardValue): string {
  if (value === 'draw2') return '+2';
  if (value === 'wild4') return '+4';
  if (value === 'wild') return 'W';
  if (value === 'skip') return '⊘';
  if (value === 'reverse') return '⇄';
  return value;
}

function CenterSymbol({ card }: { card: UnoCard }) {
  const accentColor =
    card.color === 'wild' ? '#0F172A' : UNO_COLOR_META[card.color].darkBg;

  if (card.value === 'skip') {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9" aria-hidden="true">
        <circle cx="20" cy="20" r="13" fill="none" stroke={accentColor} strokeWidth="4.5" />
        <line
          x1="10.5"
          y1="29.5"
          x2="29.5"
          y2="10.5"
          stroke={accentColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (card.value === 'reverse') {
    return (
      <svg viewBox="0 0 44 44" className="w-8 h-8 sm:w-9 sm:h-9" aria-hidden="true">
        <g
          fill="none"
          stroke={accentColor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 16h21l-5-5m5 5-5 5" />
          <path d="M34 28H13l5-5m-5 5 5 5" />
        </g>
      </svg>
    );
  }

  if (card.value === 'draw2') {
    return (
      <div className="flex flex-col items-center leading-none">
        <span
          className="font-black tracking-tighter text-2xl sm:text-3xl"
          style={{ color: accentColor }}
        >
          +2
        </span>
      </div>
    );
  }

  if (card.value === 'wild') {
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-10 sm:h-10" aria-hidden="true">
        <path d="M24 24 L24 4 A20 20 0 0 1 44 24 Z" fill="#EAB308" />
        <path d="M24 24 L44 24 A20 20 0 0 1 24 44 Z" fill="#16A34A" />
        <path d="M24 24 L24 44 A20 20 0 0 1 4 24 Z" fill="#2563EB" />
        <path d="M24 24 L4 24 A20 20 0 0 1 24 4 Z" fill="#DC2626" />
        <circle cx="24" cy="24" r="20" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      </svg>
    );
  }

  if (card.value === 'wild4') {
    return (
      <div className="relative w-10 h-10 flex items-center justify-center">
        <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-10 sm:h-10" aria-hidden="true">
          <rect x="6" y="13" width="14" height="20" rx="2.5" fill="#DC2626" stroke="#fff" strokeWidth="1.5" />
          <rect x="14" y="7" width="14" height="20" rx="2.5" fill="#2563EB" stroke="#fff" strokeWidth="1.5" />
          <rect x="21" y="19" width="14" height="20" rx="2.5" fill="#EAB308" stroke="#fff" strokeWidth="1.5" />
          <rect x="28" y="12" width="14" height="20" rx="2.5" fill="#16A34A" stroke="#fff" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  const needsUnderline = card.value === '6' || card.value === '9';
  return (
    <span
      className={`font-black text-3xl sm:text-4xl leading-none select-none ${
        needsUnderline ? 'underline decoration-2 underline-offset-4' : ''
      }`}
      style={{ color: accentColor }}
    >
      {card.value}
    </span>
  );
}

export function UnoCardView({
  card,
  faceDown = false,
  playable = false,
  shaking = false,
  isNew = false,
  enterAnim = false,
  size = 'md',
  disabled = false,
  onClick,
  className = '',
}: UnoCardViewProps) {
  const interactive = Boolean(onClick) && !disabled;

  if (faceDown || !card) {
    const Wrapper = onClick ? 'button' : 'div';
    return (
      <Wrapper
        {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
        aria-label={onClick ? 'Ambil kartu dari dek' : 'Kartu UNO tertutup'}
        className={`${SIZE_CLASS[size]} relative shrink-0 bg-white p-[3px] sm:p-1 shadow-md border border-slate-300 transition-transform ${
          interactive
            ? 'cursor-pointer hover:-translate-y-1 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400'
            : ''
        } ${className}`}
      >
        <div className="w-full h-full rounded-[inherit] bg-[#0F172A] relative overflow-hidden flex items-center justify-center">
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/25"
            aria-hidden="true"
          />
          <div
            className="w-[78%] h-[68%] rounded-[50%] bg-[#DC2626] -rotate-[22deg] flex items-center justify-center shadow-inner border-2 border-amber-300/80"
          >
            <span className="font-black italic tracking-tight text-amber-300 text-sm sm:text-lg drop-shadow">
              UNO
            </span>
          </div>
        </div>
      </Wrapper>
    );
  }

  const fillHex =
    card.color === 'wild' ? '#0F172A' : UNO_COLOR_META[card.color].bg;
  const corner = cornerLabel(card.value);
  const label = formatUnoCardLabel(card);
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      aria-label={label}
      title={label}
      className={`${SIZE_CLASS[size]} relative shrink-0 bg-white p-[3px] sm:p-1 shadow-md border transition-transform duration-150 select-none ${
        enterAnim ? 'uno-hand-card-enter' : ''
      } ${
        playable
          ? 'border-amber-300 ring-2 ring-amber-300 -translate-y-3 sm:-translate-y-4 shadow-[0_10px_22px_rgba(250,204,21,0.38)]'
          : 'border-slate-300'
      } ${shaking ? 'card-shake-nope border-red-500 ring-2 ring-red-400' : ''} ${
        interactive
          ? 'cursor-pointer hover:-translate-y-5 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400'
          : ''
      } ${className}`}
    >
      {isNew && (
        <span className="absolute -top-2 right-1 z-20 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950 shadow">
          Baru
        </span>
      )}
      <div
        className="w-full h-full rounded-[inherit] relative overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: fillHex }}
      >
        {/* Kilau ringan kartu */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-black/15"
          aria-hidden="true"
        />
        {/* Sudut kiri atas */}
        <span
          className={`absolute top-1 left-1.5 font-black leading-none text-white drop-shadow-sm ${
            size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-sm'
          } ${card.color === 'wild' ? 'text-amber-300' : ''}`}
        >
          {corner}
        </span>

        {/* Oval miring putih */}
        <div className="w-[78%] h-[70%] rounded-[50%] bg-white/95 rotate-[22deg] flex items-center justify-center shadow-inner">
          <div className="-rotate-[22deg] flex items-center justify-center">
            <CenterSymbol card={card} />
          </div>
        </div>

        {/* Sudut kanan bawah */}
        <span
          className={`absolute bottom-1 right-1.5 font-black leading-none text-white drop-shadow-sm rotate-180 ${
            size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-sm'
          } ${card.color === 'wild' ? 'text-amber-300' : ''}`}
        >
          {corner}
        </span>
      </div>
    </Wrapper>
  );
}
