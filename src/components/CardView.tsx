import type { CSSProperties } from 'react';
import type { Card, Rank, Suit } from '../types/game';
import { isOneEyedJack, isRedSuit, isTwoEyedJack } from '../game/deck';
import { SuitIcon } from './SuitIcon';

interface CardViewProps {
  card: Card;
  selected?: boolean;
  isDead?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
}

interface PipPos {
  x: number;
  y: number;
  flip?: boolean;
}

/**
 * Tata letak pip standar resmi kartu remi untuk angka 2 sampai 10.
 */
const PIP_LAYOUTS: Partial<Record<Rank, readonly PipPos[]>> = {
  '2': [
    { x: 50, y: 16 },
    { x: 50, y: 84, flip: true },
  ],
  '3': [
    { x: 50, y: 16 },
    { x: 50, y: 50 },
    { x: 50, y: 84, flip: true },
  ],
  '4': [
    { x: 27, y: 16 },
    { x: 73, y: 16 },
    { x: 27, y: 84, flip: true },
    { x: 73, y: 84, flip: true },
  ],
  '5': [
    { x: 27, y: 16 },
    { x: 73, y: 16 },
    { x: 50, y: 50 },
    { x: 27, y: 84, flip: true },
    { x: 73, y: 84, flip: true },
  ],
  '6': [
    { x: 27, y: 16 },
    { x: 73, y: 16 },
    { x: 27, y: 50 },
    { x: 73, y: 50 },
    { x: 27, y: 84, flip: true },
    { x: 73, y: 84, flip: true },
  ],
  '7': [
    { x: 27, y: 15 },
    { x: 73, y: 15 },
    { x: 50, y: 33 },
    { x: 27, y: 50 },
    { x: 73, y: 50 },
    { x: 27, y: 85, flip: true },
    { x: 73, y: 85, flip: true },
  ],
  '8': [
    { x: 27, y: 15 },
    { x: 73, y: 15 },
    { x: 50, y: 33 },
    { x: 27, y: 50 },
    { x: 73, y: 50 },
    { x: 50, y: 67, flip: true },
    { x: 27, y: 85, flip: true },
    { x: 73, y: 85, flip: true },
  ],
  '9': [
    { x: 27, y: 14 },
    { x: 73, y: 14 },
    { x: 27, y: 38 },
    { x: 73, y: 38 },
    { x: 50, y: 50 },
    { x: 27, y: 62, flip: true },
    { x: 73, y: 62, flip: true },
    { x: 27, y: 86, flip: true },
    { x: 73, y: 86, flip: true },
  ],
  '10': [
    { x: 27, y: 14 },
    { x: 73, y: 14 },
    { x: 50, y: 26 },
    { x: 27, y: 38 },
    { x: 73, y: 38 },
    { x: 27, y: 62, flip: true },
    { x: 73, y: 62, flip: true },
    { x: 50, y: 74, flip: true },
    { x: 27, y: 86, flip: true },
    { x: 73, y: 86, flip: true },
  ],
};

/**
 * Ilustrasi vektor bergaya kartu remi klasik untuk kartu gambar (J, Q, K).
 */
function CourtArtwork({ rank, suit }: { rank: 'J' | 'Q' | 'K'; suit: Suit }) {
  const red = isRedSuit(suit);
  const primary = red ? '#B91C1C' : '#1E293B';
  const robe = red ? '#DC2626' : '#1E3A8A';
  const accent = '#D97706';
  const isOneEyed = rank === 'J' && (suit === 'S' || suit === 'H');

  return (
    <div className="relative w-full h-full rounded-[3px] border border-amber-500/70 bg-gradient-to-b from-amber-50/55 via-white to-amber-50/55 overflow-hidden flex items-center justify-center">
      <span className={`absolute top-0.5 right-0.5 ${red ? 'text-[#C62828]' : 'text-[#1A202C]'}`}>
        <SuitIcon suit={suit} className="w-2.5 h-2.5" />
      </span>
      <span
        className={`absolute bottom-0.5 left-0.5 rotate-180 ${
          red ? 'text-[#C62828]' : 'text-[#1A202C]'
        }`}
      >
        <SuitIcon suit={suit} className="w-2.5 h-2.5" />
      </span>

      <svg viewBox="0 0 60 88" className="w-full h-full" aria-hidden="true">
        <line x1="6" y1="44" x2="54" y2="44" stroke="#E2E8F0" strokeWidth="0.8" />

        {rank === 'K' && (
          <g>
            <path
              d="M18 25L20 14L26 19L30 11L34 19L40 14L42 25Z"
              fill={accent}
              stroke={primary}
              strokeWidth="1.2"
            />
            <rect x="18" y="25" width="24" height="3" rx="1" fill={robe} />
            <circle cx="30" cy="36" r="7.5" fill="#FDE6D2" stroke={primary} strokeWidth="1.1" />
            <circle cx="27.5" cy="34.8" r="1" fill={primary} />
            <circle cx="32.5" cy="34.8" r="1" fill={primary} />
            <path
              d="M23.5 39C25.5 44.5 34.5 44.5 36.5 39"
              fill="#E2E8F0"
              stroke={primary}
              strokeWidth="1"
            />
            <path
              d="M15 62C16 50 22 45 30 45C38 45 44 50 45 62L42 74H18Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <path d="M24 46L30 58L36 46" fill={accent} />
            <line x1="48" y1="18" x2="48" y2="66" stroke="#64748B" strokeWidth="1.6" />
            <line x1="44" y1="54" x2="52" y2="54" stroke={accent} strokeWidth="2" />
          </g>
        )}

        {rank === 'Q' && (
          <g>
            <path
              d="M19 25L22 16L27 21L30 13L33 21L38 16L41 25Z"
              fill={accent}
              stroke={primary}
              strokeWidth="1.1"
            />
            <circle cx="30" cy="13" r="1.6" fill={robe} />
            <path d="M21 29C20 38 22 44 25 45H35C38 44 40 38 39 29Z" fill="#92400E" />
            <circle cx="30" cy="35.5" r="7" fill="#FDE6D2" stroke={primary} strokeWidth="1.1" />
            <circle cx="27.6" cy="34.5" r="0.95" fill={primary} />
            <circle cx="32.4" cy="34.5" r="0.95" fill={primary} />
            <path d="M28 38.5Q30 40 32 38.5" fill="none" stroke="#B91C1C" strokeWidth="1" />
            <path
              d="M16 64C18 50 23 45 30 45C37 45 42 50 44 64L41 74H19Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <path d="M23 46L30 56L37 46" fill="#FEF3C7" stroke={accent} strokeWidth="1" />
            <circle cx="46" cy="48" r="3.4" fill="#DC2626" stroke={primary} strokeWidth="0.9" />
            <line x1="46" y1="51.4" x2="46" y2="66" stroke="#15803D" strokeWidth="1.4" />
          </g>
        )}

        {rank === 'J' && !isOneEyed && (
          <g>
            <path
              d="M17 26C19 17 41 17 43 26Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <rect x="17" y="25" width="26" height="3.2" rx="1" fill={accent} />
            <circle cx="30" cy="36" r="7.5" fill="#FDE6D2" stroke={primary} strokeWidth="1.1" />
            <circle cx="27" cy="35" r="1.25" fill={primary} />
            <circle cx="33" cy="35" r="1.25" fill={primary} />
            <path d="M27.5 39.2Q30 40.8 32.5 39.2" fill="none" stroke={primary} strokeWidth="1" />
            <path
              d="M16 64C17 50 22 45 30 45C38 45 43 50 44 64L41 74H19Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <path d="M25 46L30 57L35 46" fill={accent} />
            <line x1="48" y1="16" x2="48" y2="68" stroke="#64748B" strokeWidth="1.5" />
            <path d="M48 13L52 21L48 19L44 21Z" fill={accent} />
          </g>
        )}

        {rank === 'J' && isOneEyed && (
          <g>
            <path
              d="M19 26C21 17 39 17 41 26Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <path d="M37 21C43 15 47 16 46 21" fill="none" stroke={accent} strokeWidth="1.8" />
            <rect x="18" y="25" width="24" height="3" rx="1" fill={accent} />
            <path
              d="M23 30C27 28 36 30 36 36.5C36 41.5 32 43.5 27 43C24.5 42.5 23.5 40.5 23 39L20.5 37.2L23 34.5Z"
              fill="#FDE6D2"
              stroke={primary}
              strokeWidth="1.1"
            />
            <circle cx="26.5" cy="35" r="1.35" fill={primary} />
            <path d="M23.5 39.8H26.5" stroke={primary} strokeWidth="1" />
            <path
              d="M16 64C17 50 22 45 30 45C38 45 43 50 44 64L41 74H19Z"
              fill={robe}
              stroke={primary}
              strokeWidth="1.2"
            />
            <path d="M22 47L32 58L38 47" fill={accent} />
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Kartu remi bergaya klasik realistis dengan sudut kiri atas super jelas saat ditumpuk kipas.
 */
export function CardView({
  card,
  selected = false,
  isDead = false,
  disabled = false,
  compact = false,
  className = '',
  style,
  onClick,
}: CardViewProps) {
  const red = isRedSuit(card.suit);
  const twoEyed = isTwoEyedJack(card);
  const oneEyed = isOneEyedJack(card);
  const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const pips = PIP_LAYOUTS[card.rank];

  const colorClass = red ? 'text-[#C62828]' : 'text-[#1A202C]';

  if (compact) {
    return (
      <div className="relative inline-flex flex-col items-center justify-center w-12 h-[68px] rounded-md bg-white border border-slate-300 shadow-xs select-none overflow-hidden">
        <div
          className={`absolute top-1 left-1 flex flex-col items-center leading-none ${colorClass}`}
        >
          <span className="text-[11px] font-bold tracking-tighter">{card.rank}</span>
          <SuitIcon suit={card.suit} className="w-2.5 h-2.5 mt-[1px]" />
        </div>
        <div className={colorClass}>
          <SuitIcon suit={card.suit} className="w-5 h-5" />
        </div>
        <div
          className={`absolute bottom-1 right-1 rotate-180 flex flex-col items-center leading-none ${colorClass}`}
        >
          <span className="text-[11px] font-bold tracking-tighter">{card.rank}</span>
          <SuitIcon suit={card.suit} className="w-2.5 h-2.5 mt-[1px]" />
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      style={style}
      className={[
        'relative flex flex-col rounded-lg bg-white border select-none shrink-0 overflow-hidden',
        'w-[74px] h-[106px] sm:w-[88px] sm:h-[126px]',
        selected
          ? 'border-[#183B56] ring-2 ring-[#183B56] shadow-[0_14px_28px_rgba(15,23,42,0.34)]'
          : isDead
            ? 'border-amber-500 ring-1 ring-amber-400 shadow-[0_3px_10px_rgba(15,23,42,0.22)]'
            : 'border-slate-300 hover:border-[#183B56]/70 shadow-[0_3px_10px_rgba(15,23,42,0.22)]',
        disabled && !selected ? 'opacity-65 cursor-not-allowed' : '',
        className,
      ].join(' ')}
    >
      {/* Indeks kiri atas tajam agar mudah dibaca meski ditumpuk kipas */}
      <div
        className={`absolute top-1.5 left-1.5 z-10 flex flex-col items-center leading-none ${colorClass}`}
      >
        <span className="text-[13px] sm:text-[15px] font-extrabold tracking-tighter">
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-[1px]" />
      </div>

      {/* Area isi tengah kartu */}
      <div className="relative flex-1 w-full px-[16px] sm:px-[19px] py-[12px] sm:py-[14px]">
        {card.rank === 'A' && (
          <div className={`w-full h-full flex items-center justify-center ${colorClass}`}>
            {card.suit === 'S' ? (
              <div className="relative flex items-center justify-center">
                <SuitIcon suit="S" className="w-10 h-10 sm:w-12 sm:h-12" />
                <span className="absolute w-3 h-3 rounded-full border border-amber-300/90 bg-white/15 -mt-1" />
              </div>
            ) : (
              <SuitIcon suit={card.suit} className="w-9 h-9 sm:w-11 sm:h-11" />
            )}
          </div>
        )}

        {pips && (
          <div className={`relative w-full h-full ${colorClass}`}>
            {pips.map((pip, idx) => (
              <span
                key={idx}
                style={{ left: `${pip.x}%`, top: `${pip.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                  pip.flip ? 'rotate-180' : ''
                }`}
              >
                <SuitIcon
                  suit={card.suit}
                  className={
                    pips.length >= 9
                      ? 'w-2.5 h-2.5 sm:w-3 sm:h-3'
                      : 'w-3 h-3 sm:w-3.5 sm:h-3.5'
                  }
                />
              </span>
            ))}
          </div>
        )}

        {isCourt && <CourtArtwork rank={card.rank as 'J' | 'Q' | 'K'} suit={card.suit} />}
      </div>

      {/* Indeks kanan bawah terbalik 180 derajat */}
      <div
        className={`absolute bottom-1.5 right-1.5 z-10 rotate-180 flex flex-col items-center leading-none ${colorClass}`}
      >
        <span className="text-[13px] sm:text-[15px] font-extrabold tracking-tighter">
          {card.rank}
        </span>
        <SuitIcon suit={card.suit} className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-[1px]" />
      </div>

      {/* Badge fungsi khusus (Wild / Cabut) */}
      {(twoEyed || oneEyed) && (
        <span
          className={[
            'absolute bottom-1.5 left-1.5 z-20 px-1 py-[1px] rounded text-[8px] sm:text-[9px] font-bold uppercase tracking-wide leading-tight shadow-xs',
            twoEyed ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white',
          ].join(' ')}
        >
          {twoEyed ? 'Wild' : 'Cabut'}
        </span>
      )}

      {isDead && (
        <span className="absolute inset-x-1 top-1/2 -translate-y-1/2 z-20 text-center text-[9px] font-bold uppercase tracking-wider text-amber-950 bg-amber-300/95 border border-amber-500 rounded py-0.5 shadow-xs">
          Dead
        </span>
      )}
    </button>
  );
}
