import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from '../cardTemplates';
import { TACTA_COLOR_META, type CardColor, type CardShape, type Point2D } from '../types';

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

  const cardOpacity = isGhost ? (isValidSnap ? 0.94 : 0.86) : 1;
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
        fill={isGhost ? 'rgba(30, 41, 59, 0.82)' : '#1E293B'}
        stroke={cardStroke}
        strokeWidth={cardStrokeWidth}
        strokeDasharray={isGhost && !isValidSnap ? '6 4' : undefined}
      />

      {/* Ring tipis saat snap cocok */}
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

      {/* Bentuk geometri di tepi/sudut kartu */}
      {template.shapes.map((shape: CardShape) => {
        const isClickable = Boolean(clickableShapeIds?.has(shape.id) && onShapeClick);
        const isSelectedTarget = selectedTargetShapeId === shape.id;

        return (
          <g key={shape.id}>
            <polygon
              points={pointsToAttr(shape.vertices)}
              fill={
                isSelectedTarget
                  ? 'rgba(255, 255, 255, 0.32)'
                  : isClickable
                    ? meta.glow
                    : meta.fill
              }
              stroke={isSelectedTarget ? '#FFFFFF' : meta.stroke}
              strokeWidth={isSelectedTarget ? 2.4 : isClickable ? 2 : 1.4}
              strokeLinejoin="round"
            />
            {isClickable && (
              <polygon
                points={pointsToAttr(shape.vertices)}
                fill="transparent"
                stroke="#FFFFFF"
                strokeWidth={1.2}
                strokeDasharray="3 2"
                strokeOpacity={0.9}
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

      {/* Titik poin putih */}
      {template.dots.map((dot) => (
        <g key={dot.id} pointerEvents="none">
          <circle
            cx={dot.x}
            cy={dot.y}
            r={5.1}
            fill="#0F172A"
            fillOpacity={0.55}
          />
          <circle
            cx={dot.x}
            cy={dot.y}
            r={4.2}
            fill="#FFFFFF"
            stroke={meta.stroke}
            strokeWidth={0.9}
          />
        </g>
      ))}
    </g>
  );
}
