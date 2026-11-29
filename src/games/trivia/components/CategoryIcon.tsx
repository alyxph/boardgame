import type { TriviaCategory } from '../types';

interface CategoryIconProps {
  category: TriviaCategory | 'all';
  color?: string;
  className?: string;
}

export function CategoryIcon({
  category,
  color = 'currentColor',
  className = 'w-4 h-4',
}: CategoryIconProps) {
  switch (category) {
    case 'all':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
        </svg>
      );
    case 'film':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <rect x={3} y={5} width={18} height={14} rx={2} />
          <path d="M7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4" />
        </svg>
      );
    case 'music':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 18V5l12-2v13" />
          <circle cx={6} cy={18} r={3} />
          <circle cx={18} cy={16} r={3} />
        </svg>
      );
    case 'history':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx={12} cy={12} r={9} />
          <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
        </svg>
      );
    case 'science':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 3h6M10 3v5l-5.5 9.5A2 2 0 0 0 6.2 20h11.6a2 2 0 0 0 1.7-2.5L14 8V3" />
          <path d="M7.5 14h9" />
        </svg>
      );
    case 'sports':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M6 4h12v6a6 6 0 0 1-12 0V4z" />
          <path d="M12 16v4M8 20h8" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="m12 3 2.4 5 5.6.8-4 3.9.9 5.5L12 15.6 7.1 18.2 8 12.7l-4-3.9 5.6-.8L12 3z" />
        </svg>
      );
  }
}
