import type { GWNumberItem } from './types';

interface NumberIllustrationProps {
  item: GWNumberItem;
  className?: string;
}

export function NumberIllustration({ item, className = '' }: NumberIllustrationProps) {
  const accent = item.accentColor;

  return (
    <svg
      viewBox="0 0 120 132"
      className={className}
      role="img"
      aria-label={item.name}
    >
      {/* Latar kartu bernuansa lembut */}
      <rect x={4} y={4} width={112} height={124} rx={14} fill="#FFFFFF" />
      <rect
        x={4}
        y={4}
        width={112}
        height={124}
        rx={14}
        fill={accent}
        fillOpacity={0.08}
        stroke={accent}
        strokeOpacity={0.35}
        strokeWidth={2}
      />

      {/* Bingkai tipis bagian dalam */}
      <rect
        x={11}
        y={11}
        width={98}
        height={110}
        rx={9}
        fill="none"
        stroke={accent}
        strokeOpacity={0.18}
        strokeWidth={1}
      />

      {/* Indeks angka kecil di pojok kiri atas & kanan bawah */}
      <text
        x={18}
        y={27}
        fontSize={12}
        fontWeight={800}
        fill={accent}
        fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
      >
        {item.value}
      </text>
      <text
        x={102}
        y={114}
        textAnchor="end"
        fontSize={12}
        fontWeight={800}
        fill={accent}
        fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
      >
        {item.value}
      </text>

      {/* Medali lingkaran lembut di tengah */}
      <circle
        cx={60}
        cy={66}
        r={34}
        fill="#FFFFFF"
        stroke={accent}
        strokeOpacity={0.28}
        strokeWidth={2}
      />

      {/* Angka utama tebal */}
      <text
        x={60}
        y={79}
        textAnchor="middle"
        fontSize={item.value >= 10 ? 38 : 44}
        fontWeight={900}
        fill="#183B56"
        fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        letterSpacing={-1}
      >
        {item.value}
      </text>
    </svg>
  );
}
