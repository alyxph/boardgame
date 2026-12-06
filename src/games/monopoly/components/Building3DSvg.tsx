import React, { useId } from 'react';
import type { BoardTile } from '../types';

export interface Building3DSvgProps {
  houses: number;
  tile: BoardTile;
  playerColor: string;
  sizeClass?: string;
  title?: string;
}

const TOWER_LANDMARK_INDICES = new Set([6, 9, 13, 29, 31, 39]);

/**
 * Bangunan 2.5D SVG ringan bergaya Let's Get Rich:
 * payung pantai (resort/bandara), bendera kepemilikan, vila, gedung, hotel, dan landmark emas.
 */
export const Building3DSvg: React.FC<Building3DSvgProps> = ({
  houses,
  tile,
  playerColor,
  sizeClass = 'w-11 h-11',
  title,
}) => {
  const uid = useId().replace(/:/g, '');

  // Resort / bandara / stasiun -> Payung Pantai + kursi santai di atas pasir
  if (tile.kind === 'railroad') {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_3px_4px_rgba(15,23,42,0.45)]`}
        role="img"
        aria-label={title ?? `${tile.name} Resort`}
      >
        {title && <title>{title}</title>}
        {/* Pulau pasir */}
        <ellipse cx="32" cy="52" rx="22" ry="7.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
        <ellipse cx="32" cy="50.5" rx="17" ry="5" fill="#FEF3C7" />
        {/* Kursi santai */}
        <path
          d="M17 48 L27 45 L33 49 L22 52 Z"
          fill={playerColor}
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
        {/* Tiang payung */}
        <line x1="35" y1="22" x2="34" y2="50" stroke="#78350F" strokeWidth="2.6" strokeLinecap="round" />
        {/* Kanopi payung belang */}
        <path
          d="M14 26 C18 14, 50 14, 54 26 Q44 23 34 26 Q24 23 14 26 Z"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.2"
        />
        <path d="M22 25 C24 16, 44 16, 46 25 Q34 22 22 25 Z" fill={playerColor} />
        <path d="M29 24.5 C30 16.5, 38 16.5, 39 24.5 Q34 23 29 24.5 Z" fill="#F59E0B" />
        <circle cx="34" cy="15.5" r="2.2" fill="#FBBF24" stroke="#78350F" strokeWidth="1" />
      </svg>
    );
  }

  // Kepemilikan tanpa rumah / utilitas -> Bendera kepemilikan
  if (houses <= 0 || tile.kind !== 'property') {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_3px_4px_rgba(15,23,42,0.45)]`}
        role="img"
        aria-label={title ?? tile.name}
      >
        {title && <title>{title}</title>}
        <ellipse cx="26" cy="53" rx="11" ry="4" fill="rgba(15,23,42,0.28)" />
        <rect x="24" y="13" width="3.8" height="40" rx="1.8" fill="#FDE047" stroke="#92400E" strokeWidth="1.2" />
        <circle cx="25.9" cy="12" r="3" fill="#FBBF24" stroke="#92400E" strokeWidth="1.2" />
        <path
          d="M27.8 15 L52 21.5 L27.8 31 Z"
          fill={playerColor}
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Level 1 -> Vila isometrik krem & atap merah
  if (houses === 1) {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_4px_5px_rgba(15,23,42,0.45)]`}
        role="img"
        aria-label={title ?? `Vila di ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <ellipse cx="32" cy="54" rx="20" ry="6" fill="rgba(15,23,42,0.28)" />
        {/* Dinding kiri */}
        <polygon points="15,34 32,42 32,54 15,46" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Dinding kanan */}
        <polygon points="32,42 49,34 49,46 32,54" fill="#FDE68A" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Atap kiri */}
        <polygon points="12,33 32,20 32,42" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Atap kanan */}
        <polygon points="32,20 52,33 32,42" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Pintu & jendela */}
        <polygon points="21,41 26,43.5 26,50 21,47.5" fill={playerColor} stroke="#FFFFFF" strokeWidth="1" />
        <polygon points="38,41 44,38 44,43 38,46" fill="#BAE6FD" stroke="#0369A1" strokeWidth="0.9" />
      </svg>
    );
  }

  // Level 2 -> Gedung bertingkat biru langit
  if (houses === 2) {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_4px_5px_rgba(15,23,42,0.48)]`}
        role="img"
        aria-label={title ?? `Gedung di ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <ellipse cx="32" cy="55" rx="20" ry="6" fill="rgba(15,23,42,0.3)" />
        {/* Atap */}
        <polygon points="32,14 48,22 32,30 16,22" fill="#93C5FD" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Trim pemilik di puncak */}
        <polygon points="32,16.5 42,21.5 32,26.5 22,21.5" fill={playerColor} opacity="0.92" />
        {/* Fasad kiri */}
        <polygon points="16,22 32,30 32,54 16,46" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Fasad kanan */}
        <polygon points="32,30 48,22 48,46 32,54" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Jendela kiri */}
        <polygon points="19,27 23,29 23,33 19,31" fill="#FEF08A" />
        <polygon points="25,30 29,32 29,36 25,34" fill="#FEF08A" />
        <polygon points="19,35 23,37 23,41 19,39" fill="#BAE6FD" />
        <polygon points="25,38 29,40 29,44 25,42" fill="#FEF08A" />
        {/* Jendela kanan */}
        <polygon points="35,32 39,30 39,34 35,36" fill="#BAE6FD" />
        <polygon points="41,29 45,27 45,31 41,33" fill="#FEF08A" />
        <polygon points="35,40 39,38 39,42 35,44" fill="#FEF08A" />
        <polygon points="41,37 45,35 45,39 41,41" fill="#BAE6FD" />
      </svg>
    );
  }

  // Level 3 & 4 -> Hotel merah & emas megah
  if (houses === 3 || houses === 4) {
    const isGrand = houses >= 4;
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_5px_6px_rgba(15,23,42,0.5)]`}
        role="img"
        aria-label={title ?? `Hotel di ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <ellipse cx="32" cy="56" rx="22" ry="6" fill="rgba(15,23,42,0.32)" />
        {/* Podium bawah */}
        <polygon points="12,35 32,45 32,55 12,45" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="32,45 52,35 52,45 32,55" fill="#991B1B" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Menara utama */}
        <polygon points="32,12 46,19 32,26 18,19" fill="#FDE047" stroke="#92400E" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="18,19 32,26 32,48 18,41" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="32,26 46,19 46,41 32,48" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Jendela emas */}
        <polygon points="21,24 25,26 25,30 21,28" fill="#FEF08A" />
        <polygon points="27,27 30,28.5 30,32.5 27,31" fill="#FEF08A" />
        <polygon points="21,32 25,34 25,38 21,36" fill="#FEF08A" />
        <polygon points="34,28.5 37,27 37,31 34,32.5" fill="#FEF08A" />
        <polygon points="39,26 43,24 43,28 39,30" fill="#FEF08A" />
        <polygon points="34,36 37,34.5 37,38.5 34,40" fill="#FEF08A" />
        {/* Aksen lobi */}
        <polygon points="27,45 32,47.5 37,45 32,42.5" fill={playerColor} stroke="#FFFFFF" strokeWidth="0.9" />
        {/* Mahkota tambahan untuk level 4 */}
        {isGrand && (
          <>
            <polygon points="32,5 37,12 32,16 27,12" fill="#FACC15" stroke="#92400E" strokeWidth="1.1" />
            <circle cx="32" cy="6.5" r="2" fill="#FEF08A" />
          </>
        )}
      </svg>
    );
  }

  // Level 5+ -> Landmark Emas Khas Kota
  const gradGold = `gold-${uid}`;
  const gradDark = `goldDark-${uid}`;

  if (tile.index === 26) {
    // Colosseum Roma
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_5px_7px_rgba(180,83,9,0.55)]`}
        role="img"
        aria-label={title ?? `Landmark ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <defs>
          <linearGradient id={gradGold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="54" rx="22" ry="7" fill="rgba(120,53,15,0.35)" />
        <path d="M12 34 L12 46 A20 10 0 0 0 52 46 L52 30 C44 22, 20 22, 12 34 Z" fill={`url(#${gradGold})`} stroke="#78350F" strokeWidth="1.4" />
        <ellipse cx="32" cy="30" rx="20" ry="8.5" fill="#FDE68A" stroke="#78350F" strokeWidth="1.3" />
        <ellipse cx="32" cy="30" rx="13" ry="5" fill="#92400E" />
        {/* Lengkungan Colosseum */}
        <path d="M17 44 V38 A2.5 2.5 0 0 1 22 38 V45" fill="#78350F" />
        <path d="M26 47 V41 A2.5 2.5 0 0 1 31 41 V48" fill="#78350F" />
        <path d="M35 48 V41 A2.5 2.5 0 0 1 40 41 V47" fill="#78350F" />
        <path d="M44 45 V38 A2.5 2.5 0 0 1 49 38 V44" fill="#78350F" />
        <circle cx="32" cy="14" r="3" fill={playerColor} stroke="#FEF08A" strokeWidth="1.4" />
      </svg>
    );
  }

  if (tile.index === 11) {
    // Piramida Emas Kairo
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_5px_7px_rgba(180,83,9,0.55)]`}
        role="img"
        aria-label={title ?? `Landmark ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <defs>
          <linearGradient id={gradGold} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={gradDark} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="54" rx="22" ry="6.5" fill="rgba(120,53,15,0.34)" />
        <polygon points="32,11 10,46 32,54" fill={`url(#${gradGold})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="32,11 32,54 54,46" fill={`url(#${gradDark})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        <line x1="21" y1="29" x2="32" y2="33" stroke="#B45309" strokeWidth="1" />
        <line x1="16" y1="37" x2="32" y2="43" stroke="#B45309" strokeWidth="1" />
        <polygon points="32,11 27,19 32,21 37,19" fill="#FEF9C3" stroke="#92400E" strokeWidth="1" />
        <circle cx="32" cy="8.5" r="2.8" fill={playerColor} stroke="#FEF08A" strokeWidth="1.3" />
      </svg>
    );
  }

  if (TOWER_LANDMARK_INDICES.has(tile.index)) {
    // Menara Landmark Emas (Monas / Eiffel / Tokyo Tower)
    return (
      <svg
        viewBox="0 0 64 64"
        className={`${sizeClass} drop-shadow-[0_5px_7px_rgba(180,83,9,0.55)]`}
        role="img"
        aria-label={title ?? `Landmark ${tile.name}`}
      >
        {title && <title>{title}</title>}
        <defs>
          <linearGradient id={gradGold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="18" ry="5.5" fill="rgba(120,53,15,0.34)" />
        <polygon points="18,46 32,53 46,46 32,40" fill="#FDE68A" stroke="#78350F" strokeWidth="1.3" />
        <polygon points="27,44 30,17 34,17 37,44" fill={`url(#${gradGold})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        <polygon points="23,31 32,35 41,31 32,27" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
        <polygon points="28,17 32,7 36,17" fill="#FEF08A" stroke="#92400E" strokeWidth="1.2" />
        <circle cx="32" cy="6.5" r="3" fill={playerColor} stroke="#FEF08A" strokeWidth="1.3" />
      </svg>
    );
  }

  // Istana Kubah Emas Default (Palace)
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${sizeClass} drop-shadow-[0_5px_7px_rgba(180,83,9,0.55)]`}
      role="img"
      aria-label={title ?? `Landmark ${tile.name}`}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={gradGold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="55" rx="21" ry="6" fill="rgba(120,53,15,0.34)" />
      {/* Dinding istana */}
      <polygon points="15,34 32,42 32,53 15,45" fill="#FDE68A" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="32,42 49,34 49,45 32,53" fill={`url(#${gradGold})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
      {/* Kubah utama */}
      <path d="M21 31 C21 15, 43 15, 43 31 Z" fill={`url(#${gradGold})`} stroke="#78350F" strokeWidth="1.3" />
      <polygon points="32,7 34.5,16 29.5,16" fill="#FEF08A" stroke="#78350F" strokeWidth="1" />
      <circle cx="32" cy="7.5" r="2.7" fill={playerColor} stroke="#FEF08A" strokeWidth="1.2" />
      {/* Menara samping */}
      <rect x="13" y="25" width="6" height="16" rx="2" fill="#FBBF24" stroke="#78350F" strokeWidth="1.1" />
      <rect x="45" y="25" width="6" height="16" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.1" />
      {/* Gerbang */}
      <path d="M24 49 V43 A2.5 2.5 0 0 1 29 43 V51" fill={playerColor} stroke="#FFFFFF" strokeWidth="0.9" />
    </svg>
  );
};
