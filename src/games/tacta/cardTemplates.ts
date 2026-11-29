import type {
  CardDot,
  CardShape,
  CardSuit,
  CardTemplate,
  Point2D,
  ShapePlacement,
  TactaSuitCount,
} from './types';

export const CARD_WIDTH = 100;
export const CARD_HEIGHT = 140;

export const SQUARE_SIZE = 38;
export const RECT_SHORT = 28;
export const RECT_LONG = 100;
export const TRIANGLE_LEG = 40;

const EDGE_TRI_HALF_HYP = (TRIANGLE_LEG * Math.SQRT2) / 2; // ~28.2843

export const CARD_SUITS: readonly CardSuit[] = ['circle', 'square', 'triangle'] as const;

type DotCount = 0 | 1 | 2 | 3;

function buildSquareDots(idPrefix: string, x: number, y: number, w: number, h: number, dotCount: DotCount): CardDot[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (dotCount === 0) return [];
  if (dotCount === 1) {
    return [{ id: `${idPrefix}-d1`, x: cx, y: cy }];
  }
  if (dotCount === 2) {
    return [
      { id: `${idPrefix}-d1`, x: x + w * 0.3, y: y + h * 0.3 },
      { id: `${idPrefix}-d2`, x: x + w * 0.7, y: y + h * 0.7 },
    ];
  }
  return [
    { id: `${idPrefix}-d1`, x: x + w * 0.28, y: y + h * 0.32 },
    { id: `${idPrefix}-d2`, x: x + w * 0.72, y: y + h * 0.32 },
    { id: `${idPrefix}-d3`, x: cx, y: y + h * 0.72 },
  ];
}

function buildRectDots(idPrefix: string, x: number, y: number, w: number, h: number, dotCount: DotCount): CardDot[] {
  if (dotCount === 0) return [];
  const horizontal = w >= h;
  const cx = x + w / 2;
  const cy = y + h / 2;

  const fractions =
    dotCount === 1
      ? [0.5]
      : dotCount === 2
        ? [0.32, 0.68]
        : [0.24, 0.5, 0.76];

  return fractions.map((t, idx) => ({
    id: `${idPrefix}-d${idx + 1}`,
    x: horizontal ? x + w * t : cx,
    y: horizontal ? cy : y + h * t,
  }));
}

/**
 * Menghitung titik di dalam segitiga siku-siku sama kaki dengan vertex[0] = sudut siku-siku (apex),
 * serta vertex[1] dan vertex[2] = ujung sisi miring.
 */
function buildTriangleDots(
  idPrefix: string,
  vertices: [Point2D, Point2D, Point2D],
  dotCount: DotCount,
): CardDot[] {
  if (dotCount === 0) return [];
  const [apex, p1, p2] = vertices;
  const lerp = (wA: number, w1: number, w2: number): Point2D => ({
    x: apex.x * wA + p1.x * w1 + p2.x * w2,
    y: apex.y * wA + p1.y * w1 + p2.y * w2,
  });

  const weights: Array<[number, number, number]> =
    dotCount === 1
      ? [[0.44, 0.28, 0.28]]
      : dotCount === 2
        ? [
            [0.34, 0.48, 0.18],
            [0.34, 0.18, 0.48],
          ]
        : [
            [0.58, 0.21, 0.21],
            [0.24, 0.56, 0.2],
            [0.24, 0.2, 0.56],
          ];

  return weights.map(([wA, w1, w2], idx) => {
    const pt = lerp(wA, w1, w2);
    return {
      id: `${idPrefix}-d${idx + 1}`,
      x: Math.round(pt.x * 100) / 100,
      y: Math.round(pt.y * 100) / 100,
    };
  });
}

function rectShape(
  id: string,
  kind: 'square' | 'rectangle',
  placement: ShapePlacement,
  x: number,
  y: number,
  w: number,
  h: number,
  dotCount: DotCount,
): CardShape {
  const dots =
    kind === 'square'
      ? buildSquareDots(id, x, y, w, h, dotCount)
      : buildRectDots(id, x, y, w, h, dotCount);
  return {
    id,
    kind,
    placement,
    filled: dotCount > 0,
    dotCount,
    dots,
    vertices: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
  };
}

function triShape(
  id: string,
  placement: 'corner-triangle' | 'edge-triangle',
  vertices: [Point2D, Point2D, Point2D],
  dotCount: DotCount,
): CardShape {
  return {
    id,
    kind: 'triangle',
    placement,
    filled: dotCount > 0,
    dotCount,
    dots: buildTriangleDots(id, vertices, dotCount),
    vertices,
  };
}

// Persegi sudut 38x38
const sqTL = (dotCount: DotCount = 0, id = 'sq-tl') =>
  rectShape(id, 'square', 'corner-square', 0, 0, SQUARE_SIZE, SQUARE_SIZE, dotCount);
const sqTR = (dotCount: DotCount = 0, id = 'sq-tr') =>
  rectShape(
    id,
    'square',
    'corner-square',
    CARD_WIDTH - SQUARE_SIZE,
    0,
    SQUARE_SIZE,
    SQUARE_SIZE,
    dotCount,
  );
const sqBL = (dotCount: DotCount = 0, id = 'sq-bl') =>
  rectShape(
    id,
    'square',
    'corner-square',
    0,
    CARD_HEIGHT - SQUARE_SIZE,
    SQUARE_SIZE,
    SQUARE_SIZE,
    dotCount,
  );
const sqBR = (dotCount: DotCount = 0, id = 'sq-br') =>
  rectShape(
    id,
    'square',
    'corner-square',
    CARD_WIDTH - SQUARE_SIZE,
    CARD_HEIGHT - SQUARE_SIZE,
    SQUARE_SIZE,
    SQUARE_SIZE,
    dotCount,
  );

// Persegi panjang tepi rata 100x28 / 28x100
const rectTop = (dotCount: DotCount = 0, id = 'rect-top') =>
  rectShape(id, 'rectangle', 'edge-rectangle', 0, 0, RECT_LONG, RECT_SHORT, dotCount);
const rectBottom = (dotCount: DotCount = 0, id = 'rect-bottom') =>
  rectShape(
    id,
    'rectangle',
    'edge-rectangle',
    0,
    CARD_HEIGHT - RECT_SHORT,
    RECT_LONG,
    RECT_SHORT,
    dotCount,
  );
const rectLeft = (dotCount: DotCount = 0, id = 'rect-left') =>
  rectShape(
    id,
    'rectangle',
    'edge-rectangle',
    0,
    (CARD_HEIGHT - RECT_LONG) / 2,
    RECT_SHORT,
    RECT_LONG,
    dotCount,
  );
const rectRight = (dotCount: DotCount = 0, id = 'rect-right') =>
  rectShape(
    id,
    'rectangle',
    'edge-rectangle',
    CARD_WIDTH - RECT_SHORT,
    (CARD_HEIGHT - RECT_LONG) / 2,
    RECT_SHORT,
    RECT_LONG,
    dotCount,
  );

// Segitiga siku-siku sama kaki di sudut 40x40 (vertex[0] = sudut kartu)
const triTL = (dotCount: DotCount = 0, id = 'tri-tl') =>
  triShape(
    id,
    'corner-triangle',
    [
      { x: 0, y: 0 },
      { x: TRIANGLE_LEG, y: 0 },
      { x: 0, y: TRIANGLE_LEG },
    ],
    dotCount,
  );
const triTR = (dotCount: DotCount = 0, id = 'tri-tr') =>
  triShape(
    id,
    'corner-triangle',
    [
      { x: CARD_WIDTH, y: 0 },
      { x: CARD_WIDTH, y: TRIANGLE_LEG },
      { x: CARD_WIDTH - TRIANGLE_LEG, y: 0 },
    ],
    dotCount,
  );
const triBL = (dotCount: DotCount = 0, id = 'tri-bl') =>
  triShape(
    id,
    'corner-triangle',
    [
      { x: 0, y: CARD_HEIGHT },
      { x: 0, y: CARD_HEIGHT - TRIANGLE_LEG },
      { x: TRIANGLE_LEG, y: CARD_HEIGHT },
    ],
    dotCount,
  );
const triBR = (dotCount: DotCount = 0, id = 'tri-br') =>
  triShape(
    id,
    'corner-triangle',
    [
      { x: CARD_WIDTH, y: CARD_HEIGHT },
      { x: CARD_WIDTH - TRIANGLE_LEG, y: CARD_HEIGHT },
      { x: CARD_WIDTH, y: CARD_HEIGHT - TRIANGLE_LEG },
    ],
    dotCount,
  );

// Segitiga siku-siku sama kaki di tepi lurus (sisi miring 40*sqrt(2) menempel rata di tepi, vertex[0] = puncak siku di dalam)
const triEdgeTop = (dotCount: DotCount = 0, id = 'tri-edge-top') =>
  triShape(
    id,
    'edge-triangle',
    [
      { x: CARD_WIDTH / 2, y: EDGE_TRI_HALF_HYP },
      { x: CARD_WIDTH / 2 - EDGE_TRI_HALF_HYP, y: 0 },
      { x: CARD_WIDTH / 2 + EDGE_TRI_HALF_HYP, y: 0 },
    ],
    dotCount,
  );
const triEdgeBottom = (dotCount: DotCount = 0, id = 'tri-edge-bottom') =>
  triShape(
    id,
    'edge-triangle',
    [
      { x: CARD_WIDTH / 2, y: CARD_HEIGHT - EDGE_TRI_HALF_HYP },
      { x: CARD_WIDTH / 2 - EDGE_TRI_HALF_HYP, y: CARD_HEIGHT },
      { x: CARD_WIDTH / 2 + EDGE_TRI_HALF_HYP, y: CARD_HEIGHT },
    ],
    dotCount,
  );
const triEdgeLeft = (dotCount: DotCount = 0, id = 'tri-edge-left') =>
  triShape(
    id,
    'edge-triangle',
    [
      { x: EDGE_TRI_HALF_HYP, y: CARD_HEIGHT / 2 },
      { x: 0, y: CARD_HEIGHT / 2 - EDGE_TRI_HALF_HYP },
      { x: 0, y: CARD_HEIGHT / 2 + EDGE_TRI_HALF_HYP },
    ],
    dotCount,
  );
const triEdgeRight = (dotCount: DotCount = 0, id = 'tri-edge-right') =>
  triShape(
    id,
    'edge-triangle',
    [
      { x: CARD_WIDTH - EDGE_TRI_HALF_HYP, y: CARD_HEIGHT / 2 },
      { x: CARD_WIDTH, y: CARD_HEIGHT / 2 - EDGE_TRI_HALF_HYP },
      { x: CARD_WIDTH, y: CARD_HEIGHT / 2 + EDGE_TRI_HALF_HYP },
    ],
    dotCount,
  );

function makeTemplate(
  id: string,
  name: string,
  suit: CardSuit | null,
  shapes: CardShape[],
): CardTemplate {
  const dots = shapes.flatMap((s) => s.dots);
  return {
    id,
    name,
    suit,
    value: dots.length,
    shapes,
    dots,
  };
}

export const STARTER_CARD_TEMPLATE: CardTemplate = makeTemplate('starter', 'Kartu Awal', null, [
  sqTL(0, 's-sq-tl'),
  triTR(0, 's-tri-tr'),
  triEdgeLeft(0, 's-tri-left'),
  triEdgeRight(0, 's-tri-right'),
  rectBottom(0, 's-rect-bottom'),
]);

/**
 * 18 template kartu resmi Tacta (3 Suit x 6 kartu, total 63 titik per dek pemain).
 * Semua titik berada di dalam bentuk tepi (filled 1–3 titik; hollow 0 titik).
 */
export const CARD_TEMPLATES: readonly CardTemplate[] = [
  // === SUIT CIRCLE (6 kartu: nilai 1..6 = 21 titik) ===
  makeTemplate('t01', 'Lingkaran 1', 'circle', [
    triTL(1),
    sqTR(0),
    rectBottom(0),
  ]),
  makeTemplate('t02', 'Lingkaran 2', 'circle', [
    sqTL(2),
    triEdgeRight(0),
    triBL(0),
  ]),
  makeTemplate('t03', 'Lingkaran 3', 'circle', [
    rectTop(2),
    triEdgeLeft(1),
    sqBR(0),
  ]),
  makeTemplate('t04', 'Lingkaran 4', 'circle', [
    triTR(2),
    rectLeft(2),
    sqBR(0),
  ]),
  makeTemplate('t05', 'Lingkaran 5', 'circle', [
    rectTop(3),
    triBL(2),
    triEdgeRight(0),
  ]),
  makeTemplate('t06', 'Lingkaran 6', 'circle', [
    sqTL(3),
    rectRight(3),
    triBL(0),
  ]),

  // === SUIT SQUARE (6 kartu: nilai 1..6 = 21 titik) ===
  makeTemplate('t07', 'Persegi 1', 'square', [
    triEdgeTop(1),
    triBL(0),
    sqBR(0),
  ]),
  makeTemplate('t08', 'Persegi 2', 'square', [
    rectBottom(2),
    sqTR(0),
    triEdgeLeft(0),
  ]),
  makeTemplate('t09', 'Persegi 3', 'square', [
    sqTL(2),
    triBR(1),
    triEdgeRight(0),
  ]),
  makeTemplate('t10', 'Persegi 4', 'square', [
    triEdgeTop(2),
    triEdgeBottom(2),
    triEdgeLeft(0),
    triEdgeRight(0),
  ]),
  makeTemplate('t11', 'Persegi 5', 'square', [
    rectLeft(3),
    sqTR(2),
    triBR(0),
  ]),
  makeTemplate('t12', 'Persegi 6', 'square', [
    rectTop(3),
    rectBottom(3),
    triEdgeLeft(0),
  ]),

  // === SUIT TRIANGLE (6 kartu: nilai 1..6 = 21 titik) ===
  makeTemplate('t13', 'Segitiga 1', 'triangle', [
    sqBR(1),
    triTL(0),
    triEdgeRight(0),
  ]),
  makeTemplate('t14', 'Segitiga 2', 'triangle', [
    triEdgeLeft(2),
    rectTop(0),
    sqBR(0),
  ]),
  makeTemplate('t15', 'Segitiga 3', 'triangle', [
    triTL(3),
    rectBottom(0),
    triEdgeRight(0),
  ]),
  makeTemplate('t16', 'Segitiga 4', 'triangle', [
    sqBL(2),
    triTR(2),
    triEdgeRight(0),
  ]),
  makeTemplate('t17', 'Segitiga 5', 'triangle', [
    triEdgeTop(3),
    sqBL(2),
    triBR(0),
  ]),
  makeTemplate('t18', 'Segitiga 6', 'triangle', [
    rectLeft(3),
    rectRight(3),
  ]),
];

export function getTemplatesForSuitCount(suitCount: TactaSuitCount): CardTemplate[] {
  const allowedSuits = new Set<CardSuit>(CARD_SUITS.slice(0, suitCount));
  return CARD_TEMPLATES.filter((tpl) => tpl.suit !== null && allowedSuits.has(tpl.suit));
}

const TEMPLATE_MAP = new Map<string, CardTemplate>([
  [STARTER_CARD_TEMPLATE.id, STARTER_CARD_TEMPLATE],
  ...CARD_TEMPLATES.map((tpl) => [tpl.id, tpl] as const),
]);

export function getCardTemplate(templateId: string): CardTemplate {
  const tpl = TEMPLATE_MAP.get(templateId);
  if (!tpl) {
    throw new Error(`Template kartu tidak ditemukan: ${templateId}`);
  }
  return tpl;
}
