import React from 'react';
import type { TileKind } from '../types';

interface IconProps {
  className?: string;
}

export const TileKindIcon: React.FC<{ kind: TileKind; className?: string }> = ({
  kind,
  className = 'w-3.5 h-3.5 sm:w-4 sm:h-4',
}) => {
  switch (kind) {
    case 'go':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#047857" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h13" />
          <path d="M13 6l6 6-6 6" />
          <path d="M5 7v10" />
        </svg>
      );
    case 'jail':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#B45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M9 4v16M15 4v16M4 10h16" />
        </svg>
      );
    case 'free_parking':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="#E11D48" stroke="#9F1239" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2.5L14.8 9.2L21.5 12L14.8 14.8L12 21.5L9.2 14.8L2.5 12L9.2 9.2Z" />
        </svg>
      );
    case 'go_to_jail':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#0369A1" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 3L3 10.5l7 2.5 2.5 7L21 3z" />
          <path d="M10 13l4-4" />
        </svg>
      );
    case 'chance':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="#FEF3C7" />
          <path d="M9.5 9.2a2.7 2.7 0 0 1 5.2.9c0 1.8-2.7 2.2-2.7 3.9" />
          <circle cx="12" cy="17" r="0.9" fill="#D97706" stroke="none" />
        </svg>
      );
    case 'community':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="6" width="17" height="13" rx="2.5" fill="#E0F2FE" />
          <path d="M3.5 10.5h17" />
          <circle cx="12" cy="10.5" r="1.5" fill="#0284C7" />
        </svg>
      );
    case 'tax':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#E2E8F0" />
          <path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.4.7-2.4 1.8 0 1.1.9 1.6 2.5 2 1.6.4 2.5.9 2.5 2 0 1.2-1.1 2-2.6 2-1.2 0-2.2-.5-2.7-1.3M12 6.5v11" />
        </svg>
      );
    case 'railroad':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#0E7490" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 13a8 8 0 0 1 16 0Z" fill="#CFFAFE" />
          <path d="M12 13v7M8 20h8" />
        </svg>
      );
    case 'utility':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="#6366F1" stroke="#4338CA" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <polygon points="13 2 4.5 13.5 11.5 13.5 10.5 22 19.5 10.5 12.5 10.5 13 2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="9" width="7" height="11" rx="1" />
          <rect x="13" y="4" width="7" height="16" rx="1" />
        </svg>
      );
  }
};

export const DiceIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" fillOpacity="0.12" />
    <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const Cube25DIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <polygon points="12 3 21 8 12 13 3 8 12 3" />
    <path d="M3 8v8l9 5 9-5V8M12 13v8" />
  </svg>
);

export const Grid2DIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
    <path d="M3.5 9.5h17M3.5 14.5h17M9.5 3.5v17M14.5 3.5v17" />
  </svg>
);

export const LogListIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M8 6h12M8 12h12M8 18h12" />
    <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const LandmarkIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5 inline-block align-text-bottom' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 20h18M5 20v-7M9.5 20v-7M14.5 20v-7M19 20v-7" />
    <path d="M4 13a8 8 0 0 1 16 0H4Z" fill="currentColor" fillOpacity="0.16" />
    <path d="M12 5V2.5" />
  </svg>
);

export const LockIcon: React.FC<IconProps> = ({ className = 'w-3 h-3 inline-block align-text-bottom' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9.5" rx="2" />
    <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
  </svg>
);

export const JackpotIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.15" />
    <path d="M12 7v10M14.5 9.5c0-1-1.1-1.5-2.5-1.5s-2.5.6-2.5 1.6 1 1.4 2.5 1.8 2.5.8 2.5 1.9-1.1 1.7-2.5 1.7-2.5-.6-2.5-1.6" />
  </svg>
);

export const FestivalIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12 2.5L14.7 9.3L21.5 12L14.7 14.7L12 21.5L9.3 14.7L2.5 12L9.3 9.3Z" />
  </svg>
);

export const CardsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <rect x="7" y="4" width="12" height="16" rx="2" fill="currentColor" fillOpacity="0.15" />
    <path d="M5 7v12a2 2 0 0 0 2 2h9" />
  </svg>
);
