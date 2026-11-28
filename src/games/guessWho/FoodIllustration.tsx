import type { GWFoodItem } from './types';

interface FoodIllustrationProps {
  food: GWFoodItem;
  className?: string;
}

function renderDishVector(id: string) {
  switch (id) {
    case 'bakso':
      return (
        <>
          <path d="M22 64 Q60 98 98 64 Z" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="64" rx="38" ry="12" fill="#FDE68A" stroke="#183B56" strokeWidth="2.5" />
          <path d="M36 64 Q48 56 60 64 T84 64" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <circle cx="48" cy="58" r="10" fill="#92400E" stroke="#451A03" strokeWidth="2" />
          <circle cx="71" cy="59" r="9.5" fill="#78350F" stroke="#451A03" strokeWidth="2" />
          <circle cx="60" cy="50" r="8.5" fill="#B45309" stroke="#451A03" strokeWidth="2" />
          <ellipse cx="42" cy="53" rx="4" ry="2" fill="#16A34A" />
          <ellipse cx="77" cy="54" rx="4" ry="2" fill="#16A34A" />
        </>
      );
    case 'soto_ayam':
      return (
        <>
          <path d="M22 65 Q60 98 98 65 Z" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="65" rx="38" ry="12" fill="#FACC15" stroke="#183B56" strokeWidth="2.5" />
          <ellipse cx="48" cy="63" rx="9" ry="6" fill="#FFFFFF" stroke="#EAB308" strokeWidth="1.5" />
          <circle cx="48" cy="63" r="3" fill="#F97316" />
          <path d="M62 60 Q73 56 82 63 Q72 68 62 64 Z" fill="#FDE047" stroke="#A16207" strokeWidth="1.8" />
          <path d="M36 52 Q38 44 35 38 M60 48 Q62 40 59 34" stroke="#94A3B8" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      );
    case 'rawon':
      return (
        <>
          <path d="M22 65 Q60 98 98 65 Z" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="65" rx="38" ry="12" fill="#292524" stroke="#183B56" strokeWidth="2.5" />
          <rect x="40" y="56" width="14" height="10" rx="3" fill="#78350F" stroke="#451A03" strokeWidth="1.5" />
          <rect x="58" y="59" width="13" height="9" rx="3" fill="#92400E" stroke="#451A03" strokeWidth="1.5" />
          <ellipse cx="77" cy="61" rx="8" ry="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          <circle cx="77" cy="61" r="2.5" fill="#F59E0B" />
        </>
      );
    case 'mie_ayam':
      return (
        <>
          <path d="M22 66 Q60 98 98 66 Z" fill="#DBEAFE" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="65" rx="36" ry="11" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
          <path d="M34 64 Q46 54 58 64 T84 64" fill="none" stroke="#EA580C" strokeWidth="2.5" />
          <rect x="46" y="53" width="18" height="10" rx="3" fill="#92400E" stroke="#451A03" strokeWidth="1.5" />
          <ellipse cx="76" cy="59" rx="8" ry="5" fill="#16A34A" />
          <line x1="68" y1="30" x2="98" y2="55" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <line x1="75" y1="26" x2="100" y2="49" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case 'pempek':
      return (
        <>
          <ellipse cx="60" cy="70" rx="42" ry="18" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="48" cy="64" rx="16" ry="9" transform="rotate(-12 48 64)" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
          <ellipse cx="70" cy="68" rx="15" ry="8" transform="rotate(14 70 68)" fill="#FCD34D" stroke="#B45309" strokeWidth="2" />
          <circle cx="84" cy="50" r="11" fill="#451A03" stroke="#183B56" strokeWidth="2" />
          <circle cx="42" cy="76" r="5" fill="#22C55E" />
          <circle cx="52" cy="77" r="5" fill="#16A34A" />
        </>
      );
    case 'ramen':
      return (
        <>
          <path d="M20 66 Q60 100 100 66 Z" fill="#DC2626" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="66" rx="40" ry="12" fill="#FDBA74" stroke="#183B56" strokeWidth="2.5" />
          <ellipse cx="44" cy="61" rx="9" ry="7" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2" />
          <circle cx="44" cy="61" r="3.5" fill="#F97316" />
          <circle cx="67" cy="60" r="8" fill="#FEF2F2" stroke="#EC4899" strokeWidth="2" />
          <path d="M63 60 Q67 55 71 60 Q67 65 65 60" fill="none" stroke="#EC4899" strokeWidth="2" />
          <rect x="76" y="47" width="12" height="16" rx="2" fill="#1E293B" />
        </>
      );
    case 'tom_yum':
      return (
        <>
          <path d="M22 65 Q60 98 98 65 Z" fill="#FFF7ED" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="65" rx="38" ry="12" fill="#EA580C" stroke="#183B56" strokeWidth="2.5" />
          <path d="M40 62 C36 52, 54 48, 56 58 C50 58, 46 61, 46 65" fill="#FB923C" stroke="#9A3412" strokeWidth="2" />
          <circle cx="72" cy="62" r="7" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
          <ellipse cx="58" cy="54" rx="5" ry="2.5" fill="#22C55E" />
        </>
      );
    case 'es_campur':
      return (
        <>
          <path d="M24 66 Q60 98 96 66 Z" fill="#FCE7F3" stroke="#183B56" strokeWidth="3" />
          <path d="M30 66 Q60 28 90 66 Z" fill="#F9A8D4" stroke="#183B56" strokeWidth="2.5" />
          <circle cx="48" cy="56" r="5" fill="#EF4444" />
          <circle cx="64" cy="52" r="5" fill="#22C55E" />
          <rect x="54" y="59" width="9" height="7" rx="2" fill="#FACC15" />
          <circle cx="60" cy="40" r="6" fill="#FFFFFF" opacity="0.85" />
        </>
      );
    case 'nasi_goreng':
      return (
        <>
          <ellipse cx="60" cy="68" rx="42" ry="19" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <path d="M30 68 Q60 36 90 68 Z" fill="#D97706" stroke="#92400E" strokeWidth="2" />
          <ellipse cx="56" cy="52" rx="14" ry="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="56" cy="51" r="5" fill="#FACC15" />
          <circle cx="34" cy="68" r="5" fill="#22C55E" />
          <circle cx="84" cy="66" r="5" fill="#EF4444" />
        </>
      );
    case 'ayam_geprek':
      return (
        <>
          <ellipse cx="60" cy="70" rx="42" ry="18" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <circle cx="42" cy="66" r="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <ellipse cx="70" cy="64" rx="18" ry="11" fill="#D97706" stroke="#78350F" strokeWidth="2" />
          <path d="M58 59 Q70 53 82 61" fill="none" stroke="#DC2626" strokeWidth="5" strokeLinecap="round" />
          <circle cx="84" cy="72" r="5" fill="#22C55E" />
        </>
      );
    case 'rendang':
      return (
        <>
          <ellipse cx="60" cy="68" rx="42" ry="18" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="66" rx="30" ry="12" fill="#78350F" />
          <rect x="42" y="54" width="16" height="12" rx="4" fill="#451A03" stroke="#292524" strokeWidth="1.5" />
          <rect x="61" y="56" width="17" height="12" rx="4" fill="#572409" stroke="#292524" strokeWidth="1.5" />
          <circle cx="38" cy="68" r="3" fill="#DC2626" />
          <circle cx="82" cy="66" r="3" fill="#DC2626" />
        </>
      );
    case 'sate_ayam':
      return (
        <>
          <ellipse cx="60" cy="70" rx="42" ry="17" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="70" rx="28" ry="9" fill="#B45309" opacity="0.7" />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(0, ${i * 9 - 8})`}>
              <line x1="28" y1="62" x2="92" y2="54" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="44" cy="60" rx="6" ry="4" fill="#78350F" />
              <ellipse cx="58" cy="58" rx="6" ry="4" fill="#92400E" />
              <ellipse cx="72" cy="56" rx="6" ry="4" fill="#78350F" />
            </g>
          ))}
        </>
      );
    case 'gado_gado':
      return (
        <>
          <ellipse cx="60" cy="68" rx="42" ry="18" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <circle cx="44" cy="64" r="10" fill="#22C55E" />
          <circle cx="76" cy="64" r="9" fill="#16A34A" />
          <ellipse cx="60" cy="63" rx="18" ry="11" fill="#B45309" stroke="#78350F" strokeWidth="1.5" />
          <ellipse cx="46" cy="54" rx="7" ry="5" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="1.5" />
          <circle cx="46" cy="54" r="2.5" fill="#FACC15" />
          <ellipse cx="74" cy="54" rx="8" ry="6" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
        </>
      );
    case 'martabak_manis':
      return (
        <>
          <path d="M22 68 Q60 92 98 68 L90 48 Q60 66 30 48 Z" fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
          <path d="M30 48 Q60 66 90 48 Q60 32 30 48 Z" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
          <rect x="42" y="45" width="12" height="5" rx="1" fill="#FACC15" />
          <rect x="60" y="44" width="14" height="5" rx="1" fill="#451A03" />
          <circle cx="55" cy="54" r="2.5" fill="#451A03" />
        </>
      );
    case 'pisang_goreng':
      return (
        <>
          <ellipse cx="60" cy="74" rx="40" ry="14" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <path d="M32 68 Q56 42 86 58 Q62 76 32 68 Z" fill="#FACC15" stroke="#B45309" strokeWidth="2.5" />
          <path d="M36 56 Q60 32 88 46 Q64 62 36 56 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="2.5" />
        </>
      );
    case 'klepon':
      return (
        <>
          <ellipse cx="60" cy="72" rx="40" ry="16" fill="#15803D" stroke="#064E3B" strokeWidth="2.5" />
          <circle cx="46" cy="66" r="11" fill="#22C55E" stroke="#166534" strokeWidth="2" />
          <circle cx="72" cy="66" r="11" fill="#22C55E" stroke="#166534" strokeWidth="2" />
          <circle cx="59" cy="52" r="11" fill="#4ADE80" stroke="#166534" strokeWidth="2" />
          <circle cx="56" cy="49" r="1.8" fill="#FFFFFF" />
          <circle cx="62" cy="52" r="1.8" fill="#FFFFFF" />
          <circle cx="44" cy="64" r="1.8" fill="#FFFFFF" />
          <circle cx="74" cy="65" r="1.8" fill="#FFFFFF" />
        </>
      );
    case 'pizza':
      return (
        <>
          <path d="M60 22 L96 86 Q60 96 24 86 Z" fill="#FACC15" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M24 86 Q60 96 96 86 L92 78 Q60 88 28 78 Z" fill="#D97706" stroke="#92400E" strokeWidth="2" />
          <circle cx="60" cy="52" r="7" fill="#DC2626" />
          <circle cx="46" cy="70" r="7" fill="#DC2626" />
          <circle cx="72" cy="71" r="6.5" fill="#DC2626" />
          <circle cx="60" cy="68" r="3" fill="#16A34A" />
        </>
      );
    case 'burger':
      return (
        <>
          <path d="M26 52 Q60 24 94 52 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="2.5" />
          <ellipse cx="48" cy="39" rx="2" ry="1.2" fill="#FEF3C7" />
          <ellipse cx="62" cy="36" rx="2" ry="1.2" fill="#FEF3C7" />
          <ellipse cx="74" cy="41" rx="2" ry="1.2" fill="#FEF3C7" />
          <path d="M24 55 Q36 60 48 55 T72 55 T96 55" fill="none" stroke="#22C55E" strokeWidth="5" strokeLinecap="round" />
          <rect x="26" y="59" width="68" height="10" rx="4" fill="#78350F" stroke="#451A03" strokeWidth="2" />
          <polygon points="35,59 85,59 60,69" fill="#FACC15" />
          <rect x="27" y="70" width="66" height="11" rx="5" fill="#D97706" stroke="#92400E" strokeWidth="2" />
        </>
      );
    case 'steak':
      return (
        <>
          <ellipse cx="60" cy="68" rx="42" ry="19" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <path d="M32 62 Q34 46 64 48 Q88 50 86 68 Q82 78 52 76 Q30 74 32 62 Z" fill="#7F1D1D" stroke="#450A0A" strokeWidth="2.5" />
          <line x1="44" y1="53" x2="54" y2="70" stroke="#450A0A" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="58" y1="52" x2="68" y2="71" stroke="#450A0A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="80" cy="56" r="5" fill="#22C55E" />
        </>
      );
    case 'spaghetti':
      return (
        <>
          <ellipse cx="60" cy="70" rx="42" ry="18" fill="#FFFFFF" stroke="#183B56" strokeWidth="3" />
          <ellipse cx="60" cy="64" rx="28" ry="14" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
          <ellipse cx="60" cy="60" rx="18" ry="9" fill="#DC2626" />
          <circle cx="52" cy="58" r="5.5" fill="#78350F" />
          <circle cx="67" cy="59" r="5.5" fill="#78350F" />
          <ellipse cx="60" cy="51" rx="4" ry="2.5" fill="#16A34A" />
        </>
      );
    case 'sushi':
      return (
        <>
          <rect x="22" y="68" width="76" height="12" rx="3" fill="#92400E" stroke="#451A03" strokeWidth="2" />
          <rect x="30" y="46" width="24" height="22" rx="5" fill="#1E293B" stroke="#0F172A" strokeWidth="2" />
          <ellipse cx="42" cy="46" rx="11" ry="5" fill="#FFFFFF" />
          <circle cx="42" cy="46" r="4" fill="#FB923C" />
          <rect x="64" y="48" width="26" height="20" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
          <ellipse cx="77" cy="48" rx="13" ry="6" fill="#F97316" stroke="#EA580C" strokeWidth="1.5" />
        </>
      );
    case 'kentang_goreng':
      return (
        <>
          <polygon points="34,54 86,54 78,94 42,94" fill="#DC2626" stroke="#991B1B" strokeWidth="2.5" strokeLinejoin="round" />
          {[38, 46, 54, 62, 70, 76].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y={idx % 2 === 0 ? 28 : 34}
              width="7"
              height="26"
              rx="2"
              fill="#FACC15"
              stroke="#CA8A04"
              strokeWidth="1.5"
            />
          ))}
        </>
      );
    case 'donat':
      return (
        <>
          <circle cx="60" cy="60" r="32" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
          <circle cx="60" cy="57" r="28" fill="#F472B6" />
          <circle cx="60" cy="60" r="10" fill="#FFFDF7" stroke="#B45309" strokeWidth="2" />
          <rect x="44" y="40" width="6" height="3" rx="1" fill="#FFFFFF" />
          <rect x="70" y="44" width="6" height="3" rx="1" fill="#38BDF8" />
          <rect x="42" y="70" width="6" height="3" rx="1" fill="#FACC15" />
          <rect x="72" y="72" width="6" height="3" rx="1" fill="#FFFFFF" />
        </>
      );
    case 'es_krim':
    default:
      return (
        <>
          <polygon points="40,56 80,56 60,102" fill="#D97706" stroke="#92400E" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1="48" y1="68" x2="68" y2="80" stroke="#92400E" strokeWidth="1.5" />
          <line x1="70" y1="66" x2="52" y2="82" stroke="#92400E" strokeWidth="1.5" />
          <circle cx="49" cy="50" r="14" fill="#F9A8D4" stroke="#DB2777" strokeWidth="2" />
          <circle cx="71" cy="50" r="14" fill="#A5F3FC" stroke="#0891B2" strokeWidth="2" />
          <circle cx="60" cy="36" r="15" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <circle cx="60" cy="21" r="4.5" fill="#DC2626" />
        </>
      );
  }
}

export function FoodIllustration({ food, className = '' }: FoodIllustrationProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Ilustrasi ${food.name}`}
      className={`w-full h-full select-none ${className}`}
    >
      <rect width="120" height="120" rx="8" fill="#FFFDF8" />
      <circle cx="60" cy="62" r="46" fill={food.accentColor} opacity="0.12" />
      {renderDishVector(food.id)}
    </svg>
  );
}
