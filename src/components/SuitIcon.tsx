import type { Suit } from '../types/game';

interface SuitIconProps {
  suit: Suit;
  className?: string;
}

/**
 * Ikon vektor suit kartu remi klasik (Spade, Heart, Diamond, Club) yang tajam di semua ukuran layar.
 */
export function SuitIcon({ suit, className = 'w-4 h-4' }: SuitIconProps) {
  switch (suit) {
    case 'S':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 2C9.4 6.2 4 9.7 4 14.1C4 16.9 6.1 19 8.7 19C10.1 19 11.2 18.4 12 17.5C12.8 18.4 13.9 19 15.3 19C17.9 19 20 16.9 20 14.1C20 9.7 14.6 6.2 12 2Z" />
          <path d="M10.7 17.2C10.4 19.3 9.5 20.8 8 22H16C14.5 20.8 13.6 19.3 13.3 17.2H10.7Z" />
        </svg>
      );
    case 'H':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 21.4C11.7 21.2 4 15.5 4 9.6C4 6.2 6.5 3.6 9.5 3.6C11.2 3.6 12 4.6 12 5.4C12 4.6 12.8 3.6 14.5 3.6C17.5 3.6 20 6.2 20 9.6C20 15.5 12.3 21.2 12 21.4Z" />
        </svg>
      );
    case 'D':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M12 2.2C14.1 6.1 16.6 9.1 20 12C16.6 14.9 14.1 17.9 12 21.8C9.9 17.9 7.4 14.9 4 12C7.4 9.1 9.9 6.1 12 2.2Z" />
        </svg>
      );
    case 'C':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <circle cx="12" cy="7.4" r="4.1" />
          <circle cx="7.4" cy="13.8" r="4.1" />
          <circle cx="16.6" cy="13.8" r="4.1" />
          <rect x="9.5" y="10.2" width="5" height="5" />
          <path d="M10.7 15.5C10.4 18.6 9.5 20.6 7.8 22H16.2C14.5 20.6 13.6 18.6 13.3 15.5H10.7Z" />
        </svg>
      );
  }
}
