import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from './cardTemplates';
import type {
  BoardCard,
  CardShape,
  CardTemplate,
  CardTransform,
  PlayerColor,
  PlayerScoreEntry,
  Point2D,
  SnapCandidate,
  TableBounds,
  VisibleDotInfo,
} from './types';

export const ALLOWED_ROTATIONS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export const OVERLAP_EPSILON = 1;
export const OUTLINE_AREA_TOLERANCE = 2.5;
export const TABLE_BOUNDS: TableBounds = {
  minX: -600,
  maxX: 600,
  minY: -440,
  maxY: 440,
};

const HALF_W = CARD_WIDTH / 2;
const HALF_H = CARD_HEIGHT / 2;

export interface PlacementValidationOptions {
  forbidOwnerId?: string;
  tableBounds?: TableBounds;
}

export interface PlacementValidationResult {
  valid: boolean;
  reason?: string;
  matchedPlayedShapeId?: string;
}

export function normalizeAngleDeg(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Transformasi koordinat lokal kartu [0..100] x [0..140] ke koordinat dunia.
 * Urutan: mirror horizontal (bila flipped) -> geser ke pusat kartu -> rotasi -> geser ke (transform.x, transform.y).
 */
export function localToWorld(point: Point2D, transform: CardTransform): Point2D {
  const lx = (transform.flipped ? CARD_WIDTH - point.x : point.x) - HALF_W;
  const ly = point.y - HALF_H;
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return {
    x: transform.x + lx * cos - ly * sin,
    y: transform.y + lx * sin + ly * cos,
  };
}

/**
 * Invers eksak dari localToWorld untuk memetakan titik dunia kembali ke ruang lokal kartu.
 */
export function worldToLocal(point: Point2D, transform: CardTransform): Point2D {
  const dx = point.x - transform.x;
  const dy = point.y - transform.y;
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rx = dx * cos + dy * sin + HALF_W;
  const ry = -dx * sin + dy * cos + HALF_H;

  return {
    x: transform.flipped ? CARD_WIDTH - rx : rx,
    y: ry,
  };
}

export function getCardCorners(transform: CardTransform): [Point2D, Point2D, Point2D, Point2D] {
  return [
    localToWorld({ x: 0, y: 0 }, transform),
    localToWorld({ x: CARD_WIDTH, y: 0 }, transform),
    localToWorld({ x: CARD_WIDTH, y: CARD_HEIGHT }, transform),
    localToWorld({ x: 0, y: CARD_HEIGHT }, transform),
  ];
}

export function getShapeWorldVertices(shape: CardShape, transform: CardTransform): Point2D[] {
  return shape.vertices.map((v) => localToWorld(v, transform));
}

export function isPointInCardOBB(
  worldPoint: Point2D,
  transform: CardTransform,
  epsilon = 0.01,
): boolean {
  const local = worldToLocal(worldPoint, transform);
  return (
    local.x >= -epsilon &&
    local.x <= CARD_WIDTH + epsilon &&
    local.y >= -epsilon &&
    local.y <= CARD_HEIGHT + epsilon
  );
}

export function isCardWithinTableBounds(
  transform: CardTransform,
  bounds: TableBounds = TABLE_BOUNDS,
  epsilon = 0.5,
): boolean {
  const corners = getCardCorners(transform);
  return corners.every(
    (c) =>
      c.x >= bounds.minX - epsilon &&
      c.x <= bounds.maxX + epsilon &&
      c.y >= bounds.minY - epsilon &&
      c.y <= bounds.maxY + epsilon,
  );
}

/**
 * Separating Axis Theorem (SAT) untuk dua poligon konveks 2D.
 * Mengembalikan true bila kedua poligon beririsan melebihi ambang `epsilon`.
 * (epsilon = 1 mengizinkan sentuhan tepi <= 1px; epsilon = -2 menuntut jarak minimal 2px.)
 */
export function polygonsOverlapSAT(
  polyA: readonly Point2D[],
  polyB: readonly Point2D[],
  epsilon = 1e-4,
): boolean {
  if (polyA.length < 3 || polyB.length < 3) return false;

  const polygons = [polyA, polyB];
  for (const poly of polygons) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const edgeX = p2.x - p1.x;
      const edgeY = p2.y - p1.y;
      const len = Math.hypot(edgeX, edgeY);
      if (len < 1e-9) continue;

      const nx = -edgeY / len;
      const ny = edgeX / len;

      let minA = Infinity;
      let maxA = -Infinity;
      for (const p of polyA) {
        const proj = p.x * nx + p.y * ny;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const p of polyB) {
        const proj = p.x * nx + p.y * ny;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      if (maxA <= minB + epsilon || maxB <= minA + epsilon) {
        return false;
      }
    }
  }

  return true;
}

export function cardsOverlapSAT(
  a: CardTransform,
  b: CardTransform,
  epsilon = OVERLAP_EPSILON,
): boolean {
  return polygonsOverlapSAT(getCardCorners(a), getCardCorners(b), epsilon);
}

export function signedPolygonArea(poly: readonly Point2D[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(poly: readonly Point2D[]): number {
  return Math.abs(signedPolygonArea(poly));
}

function ensureCCW(poly: readonly Point2D[]): Point2D[] {
  const arr = poly.map((p) => ({ x: p.x, y: p.y }));
  if (signedPolygonArea(arr) < 0) arr.reverse();
  return arr;
}

function crossEdgePoint(edgeA: Point2D, edgeB: Point2D, p: Point2D): number {
  return (edgeB.x - edgeA.x) * (p.y - edgeA.y) - (edgeB.y - edgeA.y) * (p.x - edgeA.x);
}

function intersectSegmentWithLine(
  s: Point2D,
  e: Point2D,
  clipA: Point2D,
  clipB: Point2D,
): Point2D {
  const valS = crossEdgePoint(clipA, clipB, s);
  const valE = crossEdgePoint(clipA, clipB, e);
  const denom = valS - valE;
  if (Math.abs(denom) < 1e-12) {
    return { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  }
  const t = valS / denom;
  return {
    x: s.x + t * (e.x - s.x),
    y: s.y + t * (e.y - s.y),
  };
}

/**
 * Sutherland–Hodgman clipping untuk menghitung poligon irisan antara dua poligon konveks.
 */
export function clipConvexPolygons(
  subject: readonly Point2D[],
  clip: readonly Point2D[],
): Point2D[] {
  if (subject.length < 3 || clip.length < 3) return [];
  let output = ensureCCW(subject);
  const clipper = ensureCCW(clip);

  for (let i = 0; i < clipper.length; i++) {
    const clipA = clipper[i];
    const clipB = clipper[(i + 1) % clipper.length];
    const input = output;
    output = [];
    if (input.length === 0) break;

    let s = input[input.length - 1];
    for (const e of input) {
      const eInside = crossEdgePoint(clipA, clipB, e) >= -1e-7;
      const sInside = crossEdgePoint(clipA, clipB, s) >= -1e-7;
      if (eInside) {
        if (!sInside) {
          output.push(intersectSegmentWithLine(s, e, clipA, clipB));
        }
        output.push(e);
      } else if (sInside) {
        output.push(intersectSegmentWithLine(s, e, clipA, clipB));
      }
      s = e;
    }
  }

  return output;
}

/**
 * Mengecek apakah topCard menutupi 100% luas bottomCard berdasarkan keempat titik sudut OBB-nya.
 */
export function doesCardFullyCoverCard(topCard: CardTransform, bottomCard: CardTransform): boolean {
  const corners = getCardCorners(bottomCard);
  return corners.every((corner) => isPointInCardOBB(corner, topCard, 0.5));
}

function getPolygonCentroid(vertices: readonly Point2D[]): Point2D {
  let sx = 0;
  let sy = 0;
  for (const v of vertices) {
    sx += v.x;
    sy += v.y;
  }
  return { x: sx / vertices.length, y: sy / vertices.length };
}

/**
 * Bentuk target hanya dianggap terlihat dan boleh dipilih jika belum tertutup oleh kartu lain di atasnya.
 */
export function isShapeVisible(
  boardCard: BoardCard,
  shape: CardShape,
  boardCards: readonly BoardCard[],
): boolean {
  const aboveCards = boardCards.filter((c) => c.zIndex > boardCard.zIndex);
  if (aboveCards.length === 0) return true;

  const shapeVerts = getShapeWorldVertices(shape, boardCard);
  for (const above of aboveCards) {
    const overlapPoly = clipConvexPolygons(shapeVerts, getCardCorners(above));
    if (polygonArea(overlapPoly) > OUTLINE_AREA_TOLERANCE) {
      return false;
    }
  }
  return true;
}

function verticesMatchSet(
  a: readonly Point2D[],
  b: readonly Point2D[],
  tolerance = 0.08,
): boolean {
  if (a.length !== b.length) return false;
  const used = new Array<boolean>(b.length).fill(false);

  for (const pa of a) {
    let matched = false;
    for (let j = 0; j < b.length; j++) {
      if (used[j]) continue;
      const pb = b[j];
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) <= tolerance) {
        used[j] = true;
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

/**
 * Validasi penempatan kartu resmi Tacta:
 * 1. Bentuk target ada dan masih terlihat.
 * 2. Jika forbidOwnerId aktif (Mode Bebas), dilarang menutup kartu milik pemain sendiri.
 * 3. Kartu baru sepenuhnya di dalam batas meja (TABLE_BOUNDS).
 * 4. Tepat 1 bentuk kartu baru menutup 1 bentuk kartu target berukuran & jenis identik.
 * 5. Continuous Outline: irisan antara kartu baru & kartu target HANYA terjadi pada area bentuk yang dicocokkan.
 * 6. Tidak menimpa kartu lain mana pun di papan selain kartu target (batas toleransi sentuhan tepi <= 1px).
 */
export function validatePlacement(
  playedTemplate: CardTemplate,
  candidateTransform: CardTransform,
  targetBoardCard: BoardCard,
  targetShapeId: string,
  boardCards: readonly BoardCard[],
  options: PlacementValidationOptions = {},
): PlacementValidationResult {
  const targetTemplate = getCardTemplate(targetBoardCard.templateId);
  const targetShape = targetTemplate.shapes.find((s) => s.id === targetShapeId);
  if (!targetShape) {
    return { valid: false, reason: 'Bentuk target tidak ditemukan.' };
  }

  if (options.forbidOwnerId && targetBoardCard.ownerId === options.forbidOwnerId) {
    return {
      valid: false,
      reason: 'Mode Bebas melarang menutup kartu warna sendiri.',
    };
  }

  if (!isShapeVisible(targetBoardCard, targetShape, boardCards)) {
    return { valid: false, reason: 'Bentuk target sudah tertutup kartu lain.' };
  }

  const bounds = options.tableBounds ?? TABLE_BOUNDS;
  if (!isCardWithinTableBounds(candidateTransform, bounds)) {
    return { valid: false, reason: 'Kartu melewati batas area meja bermain.' };
  }

  const targetWorldVerts = getShapeWorldVertices(targetShape, targetBoardCard);
  const matchedPlayedShape = playedTemplate.shapes.find((ps) => {
    if (ps.kind !== targetShape.kind) return false;
    const playedVerts = getShapeWorldVertices(ps, candidateTransform);
    return verticesMatchSet(playedVerts, targetWorldVerts);
  });

  if (!matchedPlayedShape) {
    return {
      valid: false,
      reason: 'Bentuk pada kartu baru tidak cocok tepat di atas bentuk target.',
    };
  }

  // Aturan Continuous Outline: overlap dengan targetCard hanya boleh di area targetShape
  const newCorners = getCardCorners(candidateTransform);
  const targetCorners = getCardCorners(targetBoardCard);
  const overlapWithTarget = clipConvexPolygons(newCorners, targetCorners);
  const overlapArea = polygonArea(overlapWithTarget);
  const shapeArea = polygonArea(targetWorldVerts);
  const overlapInsideShape = polygonArea(
    clipConvexPolygons(overlapWithTarget, targetWorldVerts),
  );

  if (
    Math.abs(overlapArea - shapeArea) > OUTLINE_AREA_TOLERANCE ||
    overlapArea - overlapInsideShape > OUTLINE_AREA_TOLERANCE
  ) {
    return {
      valid: false,
      reason: 'Penempatan mematahkan outline atau memotong badan kartu target.',
    };
  }

  // Dilarang menimpa kartu lain selain kartu target
  for (const existing of boardCards) {
    if (existing.id === targetBoardCard.id) continue;
    if (polygonsOverlapSAT(newCorners, getCardCorners(existing), OVERLAP_EPSILON)) {
      return {
        valid: false,
        reason: 'Kartu baru menimpa atau bertabrakan dengan kartu lain di papan.',
      };
    }
  }

  return { valid: true, matchedPlayedShapeId: matchedPlayedShape.id };
}

/**
 * Menghitung seluruh kandidat penempatan snap-to-shape yang legal untuk `playedTemplate`
 * di atas `targetShapeId` milik `targetBoardCard`.
 */
export function computeSnapCandidates(
  playedTemplate: CardTemplate,
  targetBoardCard: BoardCard,
  targetShapeId: string,
  boardCards: readonly BoardCard[],
  options: PlacementValidationOptions = {},
): SnapCandidate[] {
  const targetTemplate = getCardTemplate(targetBoardCard.templateId);
  const targetShape = targetTemplate.shapes.find((s) => s.id === targetShapeId);
  if (!targetShape) return [];
  if (options.forbidOwnerId && targetBoardCard.ownerId === options.forbidOwnerId) {
    return [];
  }
  if (!isShapeVisible(targetBoardCard, targetShape, boardCards)) return [];

  const targetWorldVerts = getShapeWorldVertices(targetShape, targetBoardCard);
  const targetCentroid = getPolygonCentroid(targetWorldVerts);

  const candidates: SnapCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const playedShape of playedTemplate.shapes) {
    if (playedShape.kind !== targetShape.kind) continue;

    for (const flipped of [false, true]) {
      for (const rotationDeg of ALLOWED_ROTATIONS) {
        const originTransform: CardTransform = {
          x: 0,
          y: 0,
          rotationDeg,
          flipped,
        };
        const rotatedVerts = getShapeWorldVertices(playedShape, originTransform);
        const rotatedCentroid = getPolygonCentroid(rotatedVerts);

        const x = targetCentroid.x - rotatedCentroid.x;
        const y = targetCentroid.y - rotatedCentroid.y;

        const translatedVerts = rotatedVerts.map((v) => ({
          x: v.x + x,
          y: v.y + y,
        }));

        if (!verticesMatchSet(translatedVerts, targetWorldVerts)) {
          continue;
        }

        const candidateTransform: CardTransform = {
          x: Math.round(x * 10000) / 10000,
          y: Math.round(y * 10000) / 10000,
          rotationDeg: normalizeAngleDeg(rotationDeg),
          flipped,
        };

        const check = validatePlacement(
          playedTemplate,
          candidateTransform,
          targetBoardCard,
          targetShapeId,
          boardCards,
          options,
        );
        if (!check.valid) continue;

        const dedupeKey = `${Math.round(candidateTransform.x * 100)}:${Math.round(candidateTransform.y * 100)}:${candidateTransform.rotationDeg}:${candidateTransform.flipped ? 1 : 0}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        candidates.push({
          ...candidateTransform,
          playedShapeId: playedShape.id,
          targetCardId: targetBoardCard.id,
          targetShapeId,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (a.flipped !== b.flipped) return a.flipped ? 1 : -1;
    return a.rotationDeg - b.rotationDeg;
  });

  return candidates;
}

/**
 * Validasi penempatan mode "Taruh di Area Kosong" saat pemain tidak memiliki langkah snap legal:
 * harus sepenuhnya di dalam batas meja dan tidak menyentuh atau menimpa kartu lain mana pun.
 */
export function validateFreeAreaPlacement(
  candidateTransform: CardTransform,
  boardCards: readonly BoardCard[],
  bounds: TableBounds = TABLE_BOUNDS,
): { valid: boolean; reason?: string } {
  if (!isCardWithinTableBounds(candidateTransform, bounds)) {
    return { valid: false, reason: 'Kartu harus berada di dalam batas area meja.' };
  }

  const newCorners = getCardCorners(candidateTransform);
  for (const existing of boardCards) {
    // epsilon = -2 menuntut celah minimal 2px agar kartu tidak menyentuh kartu lain
    if (polygonsOverlapSAT(newCorners, getCardCorners(existing), -2)) {
      return {
        valid: false,
        reason: 'Penempatan bebas tidak boleh menyentuh atau menimpa kartu lain.',
      };
    }
  }

  return { valid: true };
}

/**
 * Mencari koordinat area kosong legal secara deterministik di dalam batas meja (untuk Bot AI / bantuan).
 */
export function findFreeAreaPosition(
  boardCards: readonly BoardCard[],
  rotationDeg = 0,
  flipped = false,
  bounds: TableBounds = TABLE_BOUNDS,
): CardTransform | null {
  const step = 40;
  const maxRings = Math.ceil(
    Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / step,
  );

  for (let ring = 1; ring <= maxRings; ring++) {
    const r = ring * step;
    for (let dx = -r; dx <= r; dx += step) {
      for (const dy of [-r, r]) {
        const candidate: CardTransform = { x: dx, y: dy, rotationDeg, flipped };
        if (validateFreeAreaPlacement(candidate, boardCards, bounds).valid) {
          return candidate;
        }
      }
    }
    for (let dy = -r + step; dy <= r - step; dy += step) {
      for (const dx of [-r, r]) {
        const candidate: CardTransform = { x: dx, y: dy, rotationDeg, flipped };
        if (validateFreeAreaPlacement(candidate, boardCards, bounds).valid) {
          return candidate;
        }
      }
    }
  }

  return null;
}

export interface IndexedSnapCandidate extends SnapCandidate {
  candidateIndex: number;
  targetCentroidX: number;
  targetCentroidY: number;
}

/**
 * Mengumpulkan seluruh kandidat snap legal untuk satu kartu di semua bentuk papan yang terlihat,
 * lengkap dengan indeks lokal dan titik tengah bentuk target.
 */
export function computeAllSnapCandidatesForCard(
  playedTemplate: CardTemplate,
  boardCards: readonly BoardCard[],
  options: PlacementValidationOptions = {},
): IndexedSnapCandidate[] {
  const list: IndexedSnapCandidate[] = [];
  for (const boardCard of boardCards) {
    if (options.forbidOwnerId && boardCard.ownerId === options.forbidOwnerId) {
      continue;
    }
    const boardTemplate = getCardTemplate(boardCard.templateId);
    for (const shape of boardTemplate.shapes) {
      const cands = computeSnapCandidates(
        playedTemplate,
        boardCard,
        shape.id,
        boardCards,
        options,
      );
      if (cands.length === 0) continue;
      const verts = getShapeWorldVertices(shape, boardCard);
      const cx = verts.reduce((sum, v) => sum + v.x, 0) / verts.length;
      const cy = verts.reduce((sum, v) => sum + v.y, 0) / verts.length;
      for (let idx = 0; idx < cands.length; idx++) {
        list.push({
          ...cands[idx],
          candidateIndex: idx,
          targetCentroidX: cx,
          targetCentroidY: cy,
        });
      }
    }
  }
  return list;
}

/**
 * Memilih kandidat snap terbaik berdasarkan posisi pusat kartu yang diseret dan kemiripan orientasi.
 */
export function findBestSnapCandidate(
  worldX: number,
  worldY: number,
  rotDeg: number,
  isFlipped: boolean,
  candidates: readonly IndexedSnapCandidate[],
): IndexedSnapCandidate | null {
  const normRot = normalizeAngleDeg(rotDeg);
  let best: IndexedSnapCandidate | null = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    const distCenter = Math.hypot(cand.x - worldX, cand.y - worldY);
    const distTarget = Math.hypot(
      cand.targetCentroidX - worldX,
      cand.targetCentroidY - worldY,
    );
    if (distCenter > 68 && distTarget > 54) continue;

    const rawDiff = Math.abs(normalizeAngleDeg(cand.rotationDeg) - normRot);
    const angleDiff = Math.min(rawDiff, 360 - rawDiff);

    const score =
      angleDiff === 0 && cand.flipped === isFlipped
        ? -1000 + distCenter
        : distCenter + angleDiff * 0.45 + (cand.flipped === isFlipped ? 0 : 12);

    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

/**
 * Mengembalikan seluruh titik poin yang masih terlihat (tidak tertutup oleh kartu mana pun
 * dengan zIndex yang lebih tinggi) beserta koordinat dunianya menggunakan point-in-OBB.
 */
export function computeVisibleDots(boardCards: readonly BoardCard[]): VisibleDotInfo[] {
  const sorted = [...boardCards].sort((a, b) => a.zIndex - b.zIndex);
  const visible: VisibleDotInfo[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const card = sorted[i];
    if (!card.ownerId || card.color === 'neutral') continue;

    const template = getCardTemplate(card.templateId);
    for (const dot of template.dots) {
      const worldDot = localToWorld({ x: dot.x, y: dot.y }, card);
      let covered = false;
      for (let j = i + 1; j < sorted.length; j++) {
        if (isPointInCardOBB(worldDot, sorted[j], 0.01)) {
          covered = true;
          break;
        }
      }
      if (!covered) {
        visible.push({
          cardId: card.id,
          dotId: dot.id,
          ownerId: card.ownerId,
          color: card.color as PlayerColor,
          x: worldDot.x,
          y: worldDot.y,
        });
      }
    }
  }

  return visible;
}

export function computeBoardScores(
  boardCards: readonly BoardCard[],
  playerIds: readonly string[],
): Record<string, PlayerScoreEntry> {
  const scores: Record<string, PlayerScoreEntry> = {};
  for (const id of playerIds) {
    scores[id] = {
      playerId: id,
      score: 0,
      totalDotsPlaced: 0,
      cardsPlaced: 0,
    };
  }

  for (const card of boardCards) {
    if (!card.ownerId || !scores[card.ownerId]) continue;
    const tpl = getCardTemplate(card.templateId);
    scores[card.ownerId].cardsPlaced += 1;
    scores[card.ownerId].totalDotsPlaced += tpl.dots.length;
  }

  const visibleDots = computeVisibleDots(boardCards);
  for (const dot of visibleDots) {
    if (scores[dot.ownerId]) {
      scores[dot.ownerId].score += 1;
    }
  }

  return scores;
}
