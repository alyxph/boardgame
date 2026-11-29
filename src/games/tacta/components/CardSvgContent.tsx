import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from '../cardTemplates';
import {
  TACTA_COLOR_META,
  type CardColor,
  type CardShape,
  type CardSuit,
  type ColorSymbol,
  type Point2D,
} from '../types';

interface CardSvgContentProps {
  templateId: string;
  color: CardColor;
  flipped?: boolean;
  isGhost?: boolean;
  isValidSnap?: boolean;
  isLastPlaced?: boolean;
  clickableShapeIds?: ReadonlySet<string>;
  selectedTargetShapeId?: string | null;
  onShapeClick?: (shapeId: string) => void;
}

function pointsToAttr(points: readonly Point2D[]): string {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}

function renderSuitGlyph(suit: CardSuit | null, stroke: string) {
  if (!suit) return null;
  if (suit === 'circle') {
    return (
      <circle
        cx={50}
        cy={70}
        r={13}
        fill="rgba(15, 23, 42, 0.72)"
        stroke={stroke}
        strokeWidth={1.6}
      />
    );
  }
  if (suit === 'square') {
    return (
      <rect
        x={38}
        y={58}
        width={24}
        height={24}
        rx={3}
        fill="rgba(15, 23, 42, 0.72)"
        stroke={stroke}
        strokeWidth={1.6}
      />
    );
  }
  return (
    <polygon
      points="50,55 64,81 36,81"
      fill="rgba(15, 23, 42, 0.72)"
      stroke={stroke}
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  );
}

function renderAccessibilitySymbol(symbol: ColorSymbol, stroke: string) {
  if (symbol === 'none') return null;
  if (symbol === 'diamond') {
    return <polygon points="50,87 54,91 50,95 46,91" fill={stroke} fillOpacity={0.85} />;
  }
  if (symbol === 'leaf') {
    return <ellipse cx={50} cy={91} rx={4} ry={2.4} transform="rotate(-28 50 91)" fill={stroke} fillOpacity={0.85} />;
  }
  if (symbol === 'sun') {
    return <circle cx={50} cy={91} r={3.2} fill="none" stroke={stroke} strokeWidth={1.4} />;
  }
  if (symbol === 'heart') {
    return (
      <path
        d="M50 94.5 C46.2 91.8 45.8 88.2 48.2 88.2 C49.3 88.2 50 89.2 50 89.2 C50 89.2 50.7 88.2 51.8 88.2 C54.2 88.2 53.8 91.8 50 94.5 Z"
        fill={stroke}
        fillOpacity={0.88}
      />
    );
  }
  if (symbol === 'star') {
    return <polygon points="50,87 51.2,89.8 54,90 51.8,91.8 52.5,94.6 50,93 47.5,94.6 48.2,91.8 46,90 48.8,89.8" fill={stroke} fillOpacity={0.88} />;
  }
  return <polygon points="50,87 53.5,89 53.5,93 50,95 46.5,93 46.5,89" fill={stroke} fillOpacity={0.88} />;
}

export function CardSvgContent({
  templateId,
  color,
  flipped = false,
  isGhost = false,
  isValidSnap = false,
  isLastPlaced = false,
  clickableShapeIds,
  selectedTargetShapeId = null,
  onShapeClick,
}: CardSvgContentProps) {
  const template = getCardTemplate(templateId);
  const meta = TACTA_COLOR_META[color];
  const isNeutral = color === 'neutral';

  const cardOpacity = isGhost ? (isValidSnap ? 0.94 : 0.86) : 1;
  const cardSurface = isNeutral
    ? '#F8FAFC'
    : isGhost
      ? 'rgba(30, 41, 59, 0.85)'
      : '#1E293B';
  const cardStroke = isGhost
    ? isValidSnap
      ? '#10B981'
      : '#94A3B8'
    : meta.stroke;
  const cardStrokeWidth = isGhost
    ? isValidSnap
      ? 3
      : 2.2
    : isLastPlaced
      ? 2.8
      : 2;

  return (
    <g
      transform={flipped ? `translate(${CARD_WIDTH}, 0) scale(-1, 1)` : undefined}
      opacity={cardOpacity}
    >
      {/* Badan kartu */}
      <rect
        x={0}
        y={0}
        width={CARD_WIDTH}
        height={CARD_HEIGHT}
        rx={7}
        ry={7}
        fill={cardSurface}
        stroke={cardStroke}
        strokeWidth={cardStrokeWidth}
        strokeDasharray={isGhost && !isValidSnap ? '6 4' : undefined}
      />

      {/* Ring tipis saat snap / penempatan valid */}
      {isGhost && isValidSnap && (
        <rect
          x={-3.5}
          y={-3.5}
          width={CARD_WIDTH + 7}
          height={CARD_HEIGHT + 7}
          rx={9.5}
          ry={9.5}
          fill="none"
          stroke="#10B981"
          strokeWidth={1.6}
          strokeOpacity={0.55}
        />
      )}

      {/* Aksen pinggir kartu saat baru dipasang */}
      {isLastPlaced && !isGhost && (
        <rect
          x={-3}
          y={-3}
          width={CARD_WIDTH + 6}
          height={CARD_HEIGHT + 6}
          rx={9}
          ry={9}
          fill="none"
          stroke={meta.stroke}
          strokeWidth={1.5}
          strokeOpacity={0.55}
        />
      )}

      {/* Bentuk geometri di tepi/sudut kartu (filled vs hollow) */}
      {template.shapes.map((shape: CardShape) => {
        const isClickable = Boolean(clickableShapeIds?.has(shape.id) && onShapeClick);
        const isSelectedTarget = selectedTargetShapeId === shape.id;
        const baseFill = shape.filled
          ? meta.filledShapeFill
          : isNeutral
            ? 'rgba(226, 232, 240, 0.55)'
            : 'rgba(15, 23, 42, 0.48)';

        return (
          <g key={shape.id}>
            <polygon
              points={pointsToAttr(shape.vertices)}
              fill={
                isSelectedTarget
                  ? 'rgba(255, 255, 255, 0.34)'
                  : isClickable
                    ? meta.glow
                    : baseFill
              }
              stroke={isSelectedTarget ? '#FFFFFF' : meta.stroke}
              strokeWidth={isSelectedTarget ? 2.4 : isClickable ? 2 : 1.4}
              strokeDasharray={!shape.filled && !isClickable ? '3 2' : undefined}
              strokeLinejoin="round"
            />
            {isClickable && (
              <polygon
                points={pointsToAttr(shape.vertices)}
                fill="transparent"
                stroke="#FFFFFF"
                strokeWidth={1.2}
                strokeDasharray="3 2"
                strokeOpacity={0.95}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onShapeClick?.(shape.id);
                }}
              />
            )}
          </g>
        );
      })}

      {/* Titik poin putih selalu di dalam bentuk tepi */}
      {template.dots.map((dot) => (
        <g key={dot.id} pointerEvents="none">
          <circle
            cx={dot.x}
            cy={dot.y}
            r={4.7}
            fill="#0F172A"
            fillOpacity={0.58}
          />
          <circle
            cx={dot.x}
            cy={dot.y}
            r={3.8}
            fill="#FFFFFF"
            stroke={meta.stroke}
            strokeWidth={0.85}
          />
        </g>
      ))}

      {/* Tengah kartu: Suit + Value + Simbol aksesibilitas warna (tidak ikut terbalik cermin saat flip) */}
      <g
        pointerEvents="none"
        transform={flipped ? `translate(${CARD_WIDTH}, 0) scale(-1, 1)` : undefined}
      >
        {isNeutral ? (
          <g>
            <circle
              cx={50}
              cy={70}
              r={12}
              fill="#FFFFFF"
              stroke="#475569"
              strokeWidth={1.6}
            />
            <text
              x={50}
              y={73.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill="#334155"
            >
              0
            </text>
          </g>
        ) : (
          <g>
            {renderSuitGlyph(template.suit, meta.stroke)}
            <text
              x={50}
              y={template.suit === 'triangle' ? 76.5 : 74.5}
              textAnchor="middle"
              fontSize="13"
              fontWeight="800"
              fill="#FFFFFF"
            >
              {template.value}
            </text>
            {renderAccessibilitySymbol(meta.symbol, meta.stroke)}
          </g>
        )}
      </g>
    </g>
  );
}
