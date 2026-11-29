import type { CardDot, CardShape, CardTemplate, Point2D } from './types';

export const CARD_WIDTH = 100;
export const CARD_HEIGHT = 140;

export const SQUARE_SIZE = 34;
export const RECT_SHORT = 24;
export const RECT_LONG = 56;
export const TRIANGLE_LEG = 44;

const EDGE_TRI_HALF_HYP = (TRIANGLE_LEG * Math.SQRT2) / 2; // ~31.1127

function rectShape(id: string, kind: 'square' | 'rectangle', x: number, y: number, w: number, h: number): CardShape {
  return {
    id,
    kind,
    vertices: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
  };
}

function triShape(id: string, vertices: [Point2D, Point2D, Point2D]): CardShape {
  return { id, kind: 'triangle', vertices };
}

function dots(coords: Array<[number, number]>): CardDot[] {
  return coords.map(([x, y], idx) => ({ id: `d${idx + 1}`, x, y }));
}

// Reusable congruent 34x34 squares
const sqTL = (id = 'sq-tl') => rectShape(id, 'square', 0, 0, SQUARE_SIZE, SQUARE_SIZE);
const sqTR = (id = 'sq-tr') => rectShape(id, 'square', CARD_WIDTH - SQUARE_SIZE, 0, SQUARE_SIZE, SQUARE_SIZE);
const sqBL = (id = 'sq-bl') => rectShape(id, 'square', 0, CARD_HEIGHT - SQUARE_SIZE, SQUARE_SIZE, SQUARE_SIZE);
const sqBR = (id = 'sq-br') => rectShape(id, 'square', CARD_WIDTH - SQUARE_SIZE, CARD_HEIGHT - SQUARE_SIZE, SQUARE_SIZE, SQUARE_SIZE);
const sqTop = (id = 'sq-top') => rectShape(id, 'square', (CARD_WIDTH - SQUARE_SIZE) / 2, 0, SQUARE_SIZE, SQUARE_SIZE);
const sqBottom = (id = 'sq-bottom') => rectShape(id, 'square', (CARD_WIDTH - SQUARE_SIZE) / 2, CARD_HEIGHT - SQUARE_SIZE, SQUARE_SIZE, SQUARE_SIZE);
const sqLeft = (id = 'sq-left') => rectShape(id, 'square', 0, (CARD_HEIGHT - SQUARE_SIZE) / 2, SQUARE_SIZE, SQUARE_SIZE);
const sqRight = (id = 'sq-right') => rectShape(id, 'square', CARD_WIDTH - SQUARE_SIZE, (CARD_HEIGHT - SQUARE_SIZE) / 2, SQUARE_SIZE, SQUARE_SIZE);

// Reusable congruent 24x56 / 56x24 rectangles
const rectTop = (id = 'rect-top') => rectShape(id, 'rectangle', (CARD_WIDTH - RECT_LONG) / 2, 0, RECT_LONG, RECT_SHORT);
const rectBottom = (id = 'rect-bottom') => rectShape(id, 'rectangle', (CARD_WIDTH - RECT_LONG) / 2, CARD_HEIGHT - RECT_SHORT, RECT_LONG, RECT_SHORT);
const rectLeftMid = (id = 'rect-left-mid') => rectShape(id, 'rectangle', 0, (CARD_HEIGHT - RECT_LONG) / 2, RECT_SHORT, RECT_LONG);
const rectRightMid = (id = 'rect-right-mid') => rectShape(id, 'rectangle', CARD_WIDTH - RECT_SHORT, (CARD_HEIGHT - RECT_LONG) / 2, RECT_SHORT, RECT_LONG);
const rectLeftHigh = (id = 'rect-left-high') => rectShape(id, 'rectangle', 0, 22, RECT_SHORT, RECT_LONG);
const rectLeftLow = (id = 'rect-left-low') => rectShape(id, 'rectangle', 0, 62, RECT_SHORT, RECT_LONG);
const rectRightHigh = (id = 'rect-right-high') => rectShape(id, 'rectangle', CARD_WIDTH - RECT_SHORT, 22, RECT_SHORT, RECT_LONG);
const rectRightLow = (id = 'rect-right-low') => rectShape(id, 'rectangle', CARD_WIDTH - RECT_SHORT, 62, RECT_SHORT, RECT_LONG);

// Reusable congruent 44x44 right isosceles corner triangles
const triTL = (id = 'tri-tl') =>
  triShape(id, [
    { x: 0, y: 0 },
    { x: TRIANGLE_LEG, y: 0 },
    { x: 0, y: TRIANGLE_LEG },
  ]);
const triTR = (id = 'tri-tr') =>
  triShape(id, [
    { x: CARD_WIDTH, y: 0 },
    { x: CARD_WIDTH, y: TRIANGLE_LEG },
    { x: CARD_WIDTH - TRIANGLE_LEG, y: 0 },
  ]);
const triBL = (id = 'tri-bl') =>
  triShape(id, [
    { x: 0, y: CARD_HEIGHT },
    { x: 0, y: CARD_HEIGHT - TRIANGLE_LEG },
    { x: TRIANGLE_LEG, y: CARD_HEIGHT },
  ]);
const triBR = (id = 'tri-br') =>
  triShape(id, [
    { x: CARD_WIDTH, y: CARD_HEIGHT },
    { x: CARD_WIDTH - TRIANGLE_LEG, y: CARD_HEIGHT },
    { x: CARD_WIDTH, y: CARD_HEIGHT - TRIANGLE_LEG },
  ]);

// Reusable congruent 44x44 right isosceles edge-45° triangles (hypotenuse flush along edge)
const triEdgeTop = (id = 'tri-edge-top') =>
  triShape(id, [
    { x: CARD_WIDTH / 2 - EDGE_TRI_HALF_HYP, y: 0 },
    { x: CARD_WIDTH / 2 + EDGE_TRI_HALF_HYP, y: 0 },
    { x: CARD_WIDTH / 2, y: EDGE_TRI_HALF_HYP },
  ]);
const triEdgeBottom = (id = 'tri-edge-bottom') =>
  triShape(id, [
    { x: CARD_WIDTH / 2 - EDGE_TRI_HALF_HYP, y: CARD_HEIGHT },
    { x: CARD_WIDTH / 2 + EDGE_TRI_HALF_HYP, y: CARD_HEIGHT },
    { x: CARD_WIDTH / 2, y: CARD_HEIGHT - EDGE_TRI_HALF_HYP },
  ]);
const triEdgeLeft = (id = 'tri-edge-left') =>
  triShape(id, [
    { x: 0, y: CARD_HEIGHT / 2 - EDGE_TRI_HALF_HYP },
    { x: 0, y: CARD_HEIGHT / 2 + EDGE_TRI_HALF_HYP },
    { x: EDGE_TRI_HALF_HYP, y: CARD_HEIGHT / 2 },
  ]);
const triEdgeRight = (id = 'tri-edge-right') =>
  triShape(id, [
    { x: CARD_WIDTH, y: CARD_HEIGHT / 2 - EDGE_TRI_HALF_HYP },
    { x: CARD_WIDTH, y: CARD_HEIGHT / 2 + EDGE_TRI_HALF_HYP },
    { x: CARD_WIDTH - EDGE_TRI_HALF_HYP, y: CARD_HEIGHT / 2 },
  ]);

export const STARTER_CARD_TEMPLATE: CardTemplate = {
  id: 'starter',
  name: 'Kartu Awal',
  shapes: [
    triTL('s-tri-tl'),
    sqTR('s-sq-tr'),
    triEdgeRight('s-tri-right'),
    rectLeftLow('s-rect-left'),
  ],
  dots: [],
};

/**
 * 18 template kartu standar yang seimbang untuk setiap pemain.
 * Distribusi titik: 2x1, 3x2, 4x3, 4x4, 3x5, 2x6 = 63 titik per dek.
 */
export const CARD_TEMPLATES: readonly CardTemplate[] = [
  // 1-dot cards (2)
  {
    id: 't01',
    name: 'Prisma Sudut',
    shapes: [triTL(), triTR(), sqBottom()],
    dots: dots([[50, 70]]),
  },
  {
    id: 't02',
    name: 'Gerbang Simetri',
    shapes: [rectTop(), rectBottom(), triEdgeLeft(), triEdgeRight()],
    dots: dots([[50, 70]]),
  },

  // 2-dot cards (3)
  {
    id: 't03',
    name: 'Sayap Diagonal',
    shapes: [triTL(), triBR(), sqRight(), rectLeftLow()],
    dots: dots([
      [50, 50],
      [83, 70],
    ]),
  },
  {
    id: 't04',
    name: 'Menara Kembar',
    shapes: [sqTL(), sqBR(), rectLeftMid(), rectRightMid()],
    dots: dots([
      [50, 46],
      [50, 94],
    ]),
  },
  {
    id: 't05',
    name: 'Ujung Runcing',
    shapes: [triEdgeTop(), triBL(), triBR()],
    dots: dots([
      [50, 14],
      [50, 82],
    ]),
  },

  // 3-dot cards (4)
  {
    id: 't06',
    name: 'Tiga Pilar',
    shapes: [sqTL(), rectRightHigh(), triBL()],
    dots: dots([
      [17, 17],
      [50, 70],
      [88, 50],
    ]),
  },
  {
    id: 't07',
    name: 'Poros 45',
    shapes: [triEdgeLeft(), sqTR(), rectBottom()],
    dots: dots([
      [15, 70],
      [52, 46],
      [52, 92],
    ]),
  },
  {
    id: 't08',
    name: 'Lantai Kubus',
    shapes: [sqTop(), sqLeft(), sqRight(), rectBottom()],
    dots: dots([
      [50, 17],
      [50, 70],
      [50, 128],
    ]),
  },
  {
    id: 't09',
    name: 'Kait Sisi',
    shapes: [triTR(), rectLeftHigh(), sqBR()],
    dots: dots([
      [50, 42],
      [50, 88],
      [83, 123],
    ]),
  },

  // 4-dot cards (4)
  {
    id: 't10',
    name: 'Empat Sudut',
    shapes: [sqTL(), sqBR(), triTR(), triBL()],
    dots: dots([
      [17, 17],
      [83, 123],
      [44, 62],
      [58, 82],
    ]),
  },
  {
    id: 't11',
    name: 'Jembatan Miring',
    shapes: [triEdgeTop(), triEdgeBottom(), sqLeft(), sqRight()],
    dots: dots([
      [17, 70],
      [83, 70],
      [50, 48],
      [50, 92],
    ]),
  },
  {
    id: 't12',
    name: 'Bilah Panjang',
    shapes: [rectTop(), rectLeftLow(), triBR()],
    dots: dots([
      [40, 12],
      [62, 12],
      [52, 58],
      [52, 86],
    ]),
  },
  {
    id: 't13',
    name: 'Kompas Tajam',
    shapes: [triTL(), triEdgeRight(), sqBL()],
    dots: dots([
      [16, 16],
      [86, 70],
      [42, 64],
      [56, 94],
    ]),
  },

  // 5-dot cards (3)
  {
    id: 't14',
    name: 'Benteng Lima',
    shapes: [sqTL(), sqTR(), rectLeftMid(), rectRightMid()],
    dots: dots([
      [17, 17],
      [83, 17],
      [50, 52],
      [50, 82],
      [50, 114],
    ]),
  },
  {
    id: 't15',
    name: 'Anak Panah',
    shapes: [triEdgeTop(), triEdgeLeft(), rectRightLow()],
    dots: dots([
      [50, 14],
      [14, 70],
      [54, 52],
      [54, 80],
      [88, 90],
    ]),
  },
  {
    id: 't16',
    name: 'Diagonal Ganda',
    shapes: [triTL(), triTR(), triBL(), triBR()],
    dots: dots([
      [50, 38],
      [34, 66],
      [66, 66],
      [50, 96],
      [50, 120],
    ]),
  },

  // 6-dot cards (2)
  {
    id: 't17',
    name: 'Mahkota Enam',
    shapes: [sqTop(), sqBottom(), rectLeftMid(), rectRightMid()],
    dots: dots([
      [50, 17],
      [50, 123],
      [12, 58],
      [12, 82],
      [88, 58],
      [88, 82],
    ]),
  },
  {
    id: 't18',
    name: 'Inti Geometri',
    shapes: [triEdgeTop(), triEdgeBottom(), rectLeftMid(), rectRightMid()],
    dots: dots([
      [40, 52],
      [60, 52],
      [40, 70],
      [60, 70],
      [40, 88],
      [60, 88],
    ]),
  },
];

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
