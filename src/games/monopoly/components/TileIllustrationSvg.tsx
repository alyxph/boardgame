import { COLOR_GROUP_META } from '../boardData';
import type { BoardTile } from '../types';

interface TileIllustrationSvgProps {
  tile: BoardTile;
  inJail?: boolean;
  houses?: number;
  className?: string;
}

export function TileIllustrationSvg({
  tile,
  inJail = false,
  houses = 0,
  className = 'w-full h-32 rounded-xl',
}: TileIllustrationSvgProps) {
  // 1. Terjebak di Pulau Terpencil (Pulau / Ke Pulau)
  if (tile.kind === 'go_to_jail' || (tile.kind === 'jail' && inJail)) {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="island-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="65%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
        </defs>
        <rect width="240" height="120" rx="10" fill="url(#island-sky)" />
        {/* Laut & ombak */}
        <path d="M0 86 Q30 78 60 86 T120 86 T180 86 T240 86 L240 120 L0 120 Z" fill="#0369A1" />
        {/* Pulau pasir */}
        <ellipse cx="120" cy="88" rx="68" ry="20" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
        {/* Pohon kelapa */}
        <path d="M108 82 Q104 54 114 34" stroke="#78350F" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path d="M114 34 Q86 24 72 40 Q94 40 114 34 Z" fill="#16A34A" />
        <path d="M114 34 Q142 20 156 38 Q134 38 114 34 Z" fill="#22C55E" />
        <path d="M114 34 Q102 12 122 14 Q120 26 114 34 Z" fill="#15803D" />
        {/* Bendera SOS */}
        <line x1="154" y1="84" x2="154" y2="48" stroke="#475569" strokeWidth="3" />
        <rect x="154" y="48" width="28" height="16" rx="3" fill="#DC2626" />
        <text x="168" y="59" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="9">
          SOS
        </text>
        {/* Papan label PULAU TERPENCIL */}
        <rect x="44" y="8" width="152" height="18" rx="4" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
        <text x="120" y="20.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="9.5">
          PULAU TERPENCIL
        </text>
      </svg>
    );
  }

  // 2. Hanya Singgah Pulau Terpencil
  if (tile.kind === 'jail') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#E0F2FE" />
        <path d="M0 86 Q60 76 120 86 T240 86 L240 120 L0 120 Z" fill="#0284C7" />
        <ellipse cx="64" cy="86" rx="40" ry="14" fill="#FDE047" />
        <path d="M64 80 Q60 56 68 42" stroke="#78350F" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M68 42 Q48 36 40 48 Q56 48 68 42 Z" fill="#16A34A" />
        <path d="M68 42 Q88 34 94 46 Q80 46 68 42 Z" fill="#22C55E" />
        <rect x="116" y="30" width="106" height="44" rx="8" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2.5" />
        <text x="169" y="50" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="11">
          HANYA LEWAT
        </text>
        <text x="169" y="64" textAnchor="middle" fill="#DCFCE7" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="9">
          LIBURAN AMAN!
        </text>
      </svg>
    );
  }

  // 3. Utilitas PLN & PDAM
  if (tile.kind === 'utility') {
    const isPln = tile.index === 12;
    if (isPln) {
      return (
        <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="240" height="120" rx="10" fill="#0F172A" />
          <circle cx="120" cy="56" r="42" fill="#FACC15" opacity="0.16" />
          <circle cx="120" cy="56" r="28" fill="#FACC15" opacity="0.24" />
          {/* Menara SUTET kanan kiri */}
          <path d="M40 105 L54 34 L68 105 M44 62 H64 M48 48 H60" stroke="#64748B" strokeWidth="2.5" fill="none" />
          <path d="M172 105 L186 34 L200 105 M176 62 H196 M180 48 H192" stroke="#64748B" strokeWidth="2.5" fill="none" />
          {/* Petir kuning besar */}
          <polygon points="126,18 96,62 116,62 110,100 146,52 124,52" fill="#FACC15" stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#E0F2FE" />
        {/* Gelombang air bawah */}
        <path d="M0 92 Q40 82 80 92 T160 92 T240 92 L240 120 L0 120 Z" fill="#0284C7" opacity="0.85" />
        <path d="M0 100 Q45 90 90 100 T180 100 T240 100 L240 120 L0 120 Z" fill="#0369A1" />
        {/* Pipa & keran */}
        <rect x="44" y="28" width="66" height="14" rx="4" fill="#64748B" />
        <rect x="102" y="28" width="16" height="24" rx="4" fill="#475569" />
        <rect x="92" y="18" width="36" height="7" rx="3" fill="#0284C7" />
        {/* Tetesan air besar */}
        <path d="M120 56 C106 76 106 90 120 90 C134 90 134 76 120 56 Z" fill="#38BDF8" stroke="#0284C7" strokeWidth="2.5" />
        <circle cx="115" cy="79" r="3" fill="#FFFFFF" opacity="0.85" />
      </svg>
    );
  }

  // 4. Pulau Wisata (Bintan / Phuket / Hawaii / Maldives)
  if (tile.kind === 'railroad') {
    const skyId = `resort-sky-${tile.index}`;
    const seaId = `resort-sea-${tile.index}`;
    const sandId = `resort-sand-${tile.index}`;
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="68%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#FEF9C3" />
          </linearGradient>
          <linearGradient id={seaId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="55%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id={sandId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
        </defs>

        {/* Langit tropis */}
        <rect width="240" height="120" rx="10" fill={`url(#${skyId})`} />

        {/* Matahari & awan */}
        <circle cx="198" cy="24" r="19" fill="#FEF08A" opacity="0.45" />
        <circle cx="198" cy="24" r="12" fill="#FACC15" />
        <g fill="#FFFFFF" opacity="0.92">
          <circle cx="48" cy="23" r="9" />
          <circle cx="60" cy="20" r="11" />
          <circle cx="73" cy="24" r="8" />
          <rect x="48" y="22" width="25" height="9" rx="4.5" />
          <circle cx="140" cy="18" r="7" />
          <circle cx="150" cy="16" r="9" />
          <circle cx="160" cy="19" r="6.5" />
          <rect x="140" y="17" width="20" height="7" rx="3.5" />
        </g>

        {/* Camar */}
        <path d="M112 28 Q116 24 120 28 Q124 24 128 28" fill="none" stroke="#0369A1" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M126 36 Q129 33 132 36 Q135 33 138 36" fill="none" stroke="#0369A1" strokeWidth="1.2" strokeLinecap="round" />

        {/* Laut laguna biru kehijauan */}
        <rect x="0" y="74" width="240" height="46" fill={`url(#${seaId})`} />
        <path d="M0 84 Q36 79 72 84 T144 84 T216 84 T240 84 V120 H0 Z" fill="#0891B2" opacity="0.32" />
        <path d="M10 104 Q45 100 80 104" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.65" />
        <path d="M158 98 Q192 94 226 98" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.65" />

        {/* Perahu layar kecil di laut */}
        <g transform="translate(192 52)">
          <line x1="12" y1="2" x2="12" y2="22" stroke="#78350F" strokeWidth="1.8" />
          <polygon points="12,3 24,18 12,18" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.8" />
          <polygon points="11,6 3,18 11,18" fill="#FB7185" />
          <path d="M2 20 H26 L22 25 H6 Z" fill="#F8FAFC" stroke="#0369A1" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M0 26 Q14 23 28 26" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.8" />
        </g>

        {/* Pulau pasir keemasan + tepi ombak */}
        <ellipse cx="112" cy="91" rx="76" ry="18" fill="#F59E0B" opacity="0.45" />
        <ellipse cx="112" cy="89" rx="72" ry="16" fill={`url(#${sandId})`} stroke="#D97706" strokeWidth="1.5" />
        <path d="M44 93 Q112 106 180 93" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.7" />

        {/* Semak tropis di sisi kiri pulau */}
        <circle cx="62" cy="81" r="9" fill="#15803D" />
        <circle cx="72" cy="79" r="10.5" fill="#16A34A" />
        <circle cx="82" cy="82" r="8" fill="#22C55E" />

        {/* Dua pohon kelapa */}
        <path d="M74 82 Q66 56 76 34" stroke="#78350F" strokeWidth="5.5" strokeLinecap="round" fill="none" />
        <path d="M88 83 Q92 60 85 42" stroke="#92400E" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <circle cx="74" cy="37" r="2.6" fill="#78350F" />
        <circle cx="78" cy="38" r="2.6" fill="#78350F" />
        <g fill="#16A34A">
          <path d="M76 34 Q52 24 40 38 Q58 39 76 34 Z" />
          <path d="M76 34 Q100 22 112 36 Q94 38 76 34 Z" fill="#22C55E" />
          <path d="M76 34 Q64 14 82 16 Q82 26 76 34 Z" fill="#15803D" />
          <path d="M76 34 Q56 42 52 52 Q66 44 76 34 Z" />
        </g>
        <g fill="#22C55E">
          <path d="M85 42 Q68 35 60 46 Q73 46 85 42 Z" fill="#16A34A" />
          <path d="M85 42 Q104 34 114 45 Q99 46 85 42 Z" />
          <path d="M85 42 Q80 26 94 28 Q92 36 85 42 Z" fill="#15803D" />
        </g>

        {/* Bungalow pantai beratap jerami */}
        <g transform="translate(96 58)">
          <rect x="4" y="13" width="28" height="16" rx="2" fill="#FFFBEB" stroke="#92400E" strokeWidth="1.2" />
          <rect x="14" y="18" width="8" height="11" rx="1.5" fill="#06B6D4" stroke="#0E7490" strokeWidth="1" />
          <polygon points="0,14 18,2 36,14" fill="#D97706" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          <line x1="18" y1="2" x2="18" y2="14" stroke="#B45309" strokeWidth="1.2" />
        </g>

        {/* Payung pantai & kursi santai */}
        <g transform="translate(135 60)">
          <rect x="4" y="22" width="18" height="4.5" rx="2" fill="#38BDF8" stroke="#0284C7" strokeWidth="1" />
          <line x1="13" y1="7" x2="13" y2="25" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M0 10 C3 1, 23 1, 26 10 Q19.5 8 13 10 Q6.5 8 0 10 Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          <path d="M5.5 9.5 C7 2.5, 19 2.5, 20.5 9.5 Q13 8 5.5 9.5 Z" fill="#EF4444" />
          <circle cx="13" cy="2.5" r="1.5" fill="#FACC15" />
        </g>
      </svg>
    );
  }

  // 5. Kesempatan
  if (tile.kind === 'chance') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#FEF3C7" />
        <rect x="52" y="14" width="136" height="92" rx="12" fill="#F59E0B" stroke="#B45309" strokeWidth="3" />
        <circle cx="120" cy="60" r="30" fill="#FFFFFF" opacity="0.95" />
        <text x="120" y="74" textAnchor="middle" fill="#D97706" fontFamily="Georgia, serif" fontWeight="900" fontSize="42">
          ?
        </text>
        <circle cx="32" cy="30" r="4" fill="#F59E0B" />
        <circle cx="208" cy="88" r="5" fill="#D97706" />
      </svg>
    );
  }

  // 6. Dana Umum
  if (tile.kind === 'community') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#E0F2FE" />
        <rect x="52" y="14" width="136" height="92" rx="12" fill="#0284C7" stroke="#0369A1" strokeWidth="3" />
        <rect x="82" y="42" width="76" height="44" rx="7" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
        <path d="M82 54 H158" stroke="#CA8A04" strokeWidth="3" />
        <circle cx="120" cy="54" r="7" fill="#FFFFFF" stroke="#B45309" strokeWidth="2" />
        <circle cx="96" cy="34" r="6" fill="#FDE047" />
        <circle cx="144" cy="32" r="5" fill="#FDE047" />
      </svg>
    );
  }

  // 7. Pajak
  if (tile.kind === 'tax') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#FEF2F2" />
        <rect x="74" y="14" width="92" height="92" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2.5" />
        <line x1="90" y1="34" x2="150" y2="34" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
        <line x1="90" y1="48" x2="140" y2="48" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        <rect x="88" y="64" width="64" height="24" rx="4" transform="rotate(-8 120 76)" fill="none" stroke="#DC2626" strokeWidth="3" />
        <text x="120" y="80" textAnchor="middle" transform="rotate(-8 120 76)" fill="#DC2626" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="13">
          PAJAK
        </text>
      </svg>
    );
  }

  // 8. Festival Dunia (World Cup / Bonus Sewa x2)
  if (tile.kind === 'free_parking') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#FEF3C7" />
        <circle cx="120" cy="52" r="42" fill="#FDE047" opacity="0.45" />
        {/* Trofi Emas Festival */}
        <path d="M94 22 H146 L138 58 C134 70 106 70 102 58 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
        <path d="M94 28 C78 28 78 48 96 50" fill="none" stroke="#B45309" strokeWidth="3" />
        <path d="M146 28 C162 28 162 48 144 50" fill="none" stroke="#B45309" strokeWidth="3" />
        <rect x="114" y="66" width="12" height="14" fill="#D97706" />
        <rect x="98" y="80" width="44" height="9" rx="3" fill="#92400E" />
        <text x="120" y="45" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="14">
          ×2
        </text>
        <text x="120" y="106" textAnchor="middle" fill="#92400E" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="11.5">
          FESTIVAL DUNIA
        </text>
      </svg>
    );
  }

  // 9. START
  if (tile.kind === 'go') {
    return (
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <rect width="240" height="120" rx="10" fill="#14352A" />
        <text x="120" y="54" textAnchor="middle" fill="#FACC15" fontFamily="Georgia, serif" fontWeight="900" fontSize="30" letterSpacing="2">
          START
        </text>
        <path d="M62 78 H172 M152 66 L176 78 L152 90" stroke="#EF4444" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <text x="120" y="108" textAnchor="middle" fill="#A7F3D0" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="11">
          GAJI LEWAT +$200
        </text>
      </svg>
    );
  }

  // 10. Kota Properti (sesuai warna grup & bangunan)
  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  const accent = groupMeta?.color ?? '#16A34A';

  return (
    <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width="240" height="120" rx="10" fill="#F1F5F9" />
      {/* Langit & jalan */}
      <rect x="0" y="92" width="240" height="28" fill="#CBD5E1" />
      <rect x="0" y="0" width="240" height="12" fill={accent} />

      {/* Siluet gedung kota */}
      <rect x="26" y="42" width="34" height="50" rx="3" fill="#94A3B8" />
      <rect x="66" y="26" width="44" height="66" rx="3" fill="#64748B" />
      <rect x="116" y="34" width="42" height="58" rx="3" fill={accent} opacity="0.9" />
      <rect x="164" y="48" width="46" height="44" rx="3" fill="#94A3B8" />

      {/* Jendela gedung */}
      {[34, 48].map((y) => (
        <g key={y} fill="#FEF9C3">
          <rect x="74" y={y} width="8" height="8" rx="1" />
          <rect x="92" y={y} width="8" height="8" rx="1" />
          <rect x="124" y={y + 8} width="8" height="8" rx="1" />
          <rect x="142" y={y + 8} width="8" height="8" rx="1" />
        </g>
      ))}

      {/* Bangunan sesuai level: Villa (1), Gedung (2), Hotel (3-4), atau LANDMARK (5) */}
      {houses > 0 && houses < 5 && (
        <g>
          {houses >= 1 && (
            <g transform="translate(46 70)">
              <polygon points="0,10 12,0 24,10" fill="#DC2626" />
              <rect x="3" y="10" width="18" height="13" fill="#FEF3C7" stroke="#991B1B" strokeWidth="1.2" />
            </g>
          )}
          {houses >= 2 && (
            <g transform="translate(86 58)">
              <rect x="0" y="0" width="24" height="35" rx="2" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.3" />
              <rect x="5" y="6" width="5" height="6" fill="#FEF08A" />
              <rect x="14" y="6" width="5" height="6" fill="#FEF08A" />
              <rect x="5" y="16" width="5" height="6" fill="#FEF08A" />
              <rect x="14" y="16" width="5" height="6" fill="#FEF08A" />
            </g>
          )}
          {houses >= 3 && (
            <g transform="translate(128 50)">
              <rect x="0" y="6" width="34" height="37" rx="3" fill="#9333EA" stroke="#581C87" strokeWidth="1.5" />
              <rect x="6" y="0" width="22" height="7" rx="2" fill="#F43F5E" />
              <text x="17" y="28" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="8">
                HOTEL
              </text>
            </g>
          )}
          {houses === 4 && (
            <g transform="translate(174 56)">
              <rect x="0" y="0" width="22" height="37" rx="2" fill="#059669" stroke="#065F46" strokeWidth="1.3" />
            </g>
          )}
        </g>
      )}

      {houses === 5 && (
        <g transform="translate(76 28)">
          <circle cx="44" cy="34" r="38" fill="#FACC15" opacity="0.28" />
          {/* Kubah & menara Landmark Emas */}
          <rect x="12" y="34" width="64" height="30" rx="3" fill="#F59E0B" stroke="#92400E" strokeWidth="1.8" />
          <path d="M22 34 C22 14 66 14 66 34 Z" fill="#FDE047" stroke="#92400E" strokeWidth="1.8" />
          <line x1="44" y1="6" x2="44" y2="18" stroke="#92400E" strokeWidth="2.5" />
          <circle cx="44" cy="6" r="3.5" fill="#FEF08A" stroke="#92400E" strokeWidth="1.2" />
          <rect x="10" y="54" width="68" height="15" rx="3" fill="#92400E" />
          <text x="44" y="64.5" textAnchor="middle" fill="#FEF08A" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="9">
            LANDMARK
          </text>
        </g>
      )}
    </svg>
  );
}
