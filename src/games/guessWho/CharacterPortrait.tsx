import type { GWCharacter, HairColor, SkinTone, EyeColor } from './types';

interface CharacterPortraitProps {
  character: GWCharacter;
  className?: string;
}

const SKIN_FILL: Record<SkinTone, { base: string; shade: string }> = {
  terang: { base: '#FDE0C6', shade: '#F3C19D' },
  sawo: { base: '#D99B66', shade: '#BD7E4B' },
  gelap: { base: '#8D5524', shade: '#6E3F17' },
};

const HAIR_FILL: Record<HairColor, string> = {
  hitam: '#1E293B',
  cokelat: '#6D3B1A',
  pirang: '#EAB308',
  merah: '#C2410C',
  putih: '#E2E8F0',
};

const EYE_FILL: Record<EyeColor, string> = {
  cokelat: '#451A03',
  biru: '#1D4ED8',
  hijau: '#15803D',
};

/**
 * Ilustrasi potret kartun ekspresif berbasis ciri karakter Tebak Siapa (rambut, kumis, janggut,
 * kacamata, topi, anting, pipi merona, warna mata & kulit) agar mudah dikenali di ukuran kecil maupun besar.
 */
export function CharacterPortrait({ character, className = 'w-full h-full' }: CharacterPortraitProps) {
  const { traits } = character;
  const skin = SKIN_FILL[traits.skinTone];
  const hair = HAIR_FILL[traits.hairColor];
  const eye = EYE_FILL[traits.eyeColor];

  return (
    <svg
      viewBox="0 0 80 88"
      className={className}
      role="img"
      aria-label={`Wajah ${character.name}`}
    >
      {/* Latar kartu lembut */}
      <rect x="0" y="0" width="80" height="88" rx="6" fill="#F8FAFC" />

      {/* Rambut belakang untuk rambut panjang / keriting wanita */}
      {!traits.bald && traits.hairStyle === 'panjang' && (
        <path
          d="M19 32C17 44 17 62 21 68H59C63 62 63 44 61 32C59 17 21 17 19 32Z"
          fill={hair}
        />
      )}
      {!traits.bald && traits.hairStyle === 'keriting' && traits.gender === 'wanita' && (
        <g fill={hair}>
          <circle cx="20" cy="36" r="8" />
          <circle cx="60" cy="36" r="8" />
          <circle cx="19" cy="48" r="7" />
          <circle cx="61" cy="48" r="7" />
        </g>
      )}

      {/* Baju / bahu */}
      <path
        d="M14 88C16 70 25 65 40 65C55 65 64 70 66 88Z"
        fill={traits.shirtColor}
      />
      {/* Leher */}
      <rect x="33" y="57" width="14" height="12" rx="4" fill={skin.shade} />

      {/* Telinga */}
      <circle cx="21" cy="44" r="4.5" fill={skin.shade} />
      <circle cx="59" cy="44" r="4.5" fill={skin.shade} />

      {/* Anting */}
      {traits.earrings && (
        <g fill="#FBBF24" stroke="#B45309" strokeWidth="0.9">
          <circle cx="20" cy="50" r="2.6" />
          <circle cx="60" cy="50" r="2.6" />
        </g>
      )}

      {/* Kepala */}
      <rect x="22" y="21" width="36" height="40" rx="17" fill={skin.base} />

      {/* Rambut samping untuk pria botak */}
      {traits.bald && (
        <g fill={hair}>
          <path d="M21 34C21 29 24 27 25 27V39C23 39 21 37 21 34Z" />
          <path d="M59 34C59 29 56 27 55 27V39C57 39 59 37 59 34Z" />
          {/* Kilau kepala botak */}
          <path
            d="M32 25C36 23.5 42 23.5 46 25"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      )}

      {/* Rambut atas */}
      {!traits.bald && traits.hairStyle === 'pendek' && (
        <path
          d="M21 34C21 20 29 14 40 14C51 14 59 20 59 34C54 27 48 25 40 25C32 25 26 27 21 34Z"
          fill={hair}
        />
      )}
      {!traits.bald && traits.hairStyle === 'panjang' && (
        <path
          d="M21 34C21 19 30 14 40 14C50 14 59 19 59 34C53 26 46 25 40 28C34 25 27 26 21 34Z"
          fill={hair}
        />
      )}
      {!traits.bald && traits.hairStyle === 'keriting' && (
        <g fill={hair}>
          <circle cx="27" cy="23" r="6.5" />
          <circle cx="35" cy="19" r="7" />
          <circle cx="45" cy="19" r="7" />
          <circle cx="53" cy="23" r="6.5" />
          <circle cx="22" cy="29" r="5" />
          <circle cx="58" cy="29" r="5" />
        </g>
      )}

      {/* Alis */}
      <path
        d="M28 34Q32 32 35 34"
        stroke={hair === '#E2E8F0' ? '#94A3B8' : hair}
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M45 34Q48 32 52 34"
        stroke={hair === '#E2E8F0' ? '#94A3B8' : hair}
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />

      {/* Mata */}
      <circle cx="32" cy="39" r="3.4" fill="#FFFFFF" />
      <circle cx="48" cy="39" r="3.4" fill="#FFFFFF" />
      <circle cx="32" cy="39" r="2.1" fill={eye} />
      <circle cx="48" cy="39" r="2.1" fill={eye} />
      <circle cx="32.7" cy="38.3" r="0.7" fill="#FFFFFF" />
      <circle cx="48.7" cy="38.3" r="0.7" fill="#FFFFFF" />

      {/* Pipi merona */}
      {traits.rosyCheeks && (
        <g fill="#FB7185" opacity="0.48">
          <ellipse cx="27.5" cy="46.5" rx="3.8" ry="2.2" />
          <ellipse cx="52.5" cy="46.5" rx="3.8" ry="2.2" />
        </g>
      )}

      {/* Hidung */}
      <path
        d="M40 39V46.5Q40 48.5 37.5 48.5"
        stroke={skin.shade}
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />

      {/* Janggut */}
      {traits.beard && (
        <path
          d="M23 47C23 58 30 63 40 63C50 63 57 58 57 47C53 50 47 52 40 52C33 52 27 50 23 47Z"
          fill={hair}
        />
      )}

      {/* Mulut */}
      <path
        d={traits.gender === 'wanita' ? 'M35 53.5Q40 57 45 53.5' : 'M35 53.5Q40 56.5 45 53.5'}
        stroke={traits.gender === 'wanita' ? '#E11D48' : '#7C2D12'}
        strokeWidth={traits.gender === 'wanita' ? '2.2' : '1.8'}
        strokeLinecap="round"
        fill="none"
      />

      {/* Kumis */}
      {traits.mustache && (
        <path
          d="M31 51.5C33.5 48.5 37.5 48.8 40 50.2C42.5 48.8 46.5 48.5 49 51.5C45.5 52.5 42.5 51.8 40 51.2C37.5 51.8 34.5 52.5 31 51.5Z"
          fill={hair}
        />
      )}

      {/* Kacamata */}
      {traits.glasses && (
        <g fill="none" stroke="#1E293B" strokeWidth="1.9">
          <rect x="26" y="35" width="12" height="8.5" rx="2.5" fill="#FFFFFF" fillOpacity="0.2" />
          <rect x="42" y="35" width="12" height="8.5" rx="2.5" fill="#FFFFFF" fillOpacity="0.2" />
          <line x1="38" y1="39" x2="42" y2="39" />
          <line x1="22" y1="38.5" x2="26" y2="38.5" />
          <line x1="54" y1="38.5" x2="58" y2="38.5" />
        </g>
      )}

      {/* Topi */}
      {traits.hat && (
        <g>
          <path d="M22 25C24 12 31 9 40 9C49 9 56 12 58 25Z" fill="#183B56" />
          <rect x="15" y="23.5" width="50" height="4.5" rx="2.2" fill="#0F273A" />
          <rect x="22" y="21" width="36" height="2.8" fill="#F59E0B" />
        </g>
      )}
    </svg>
  );
}
