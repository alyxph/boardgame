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
  VisibleDotInfo,
} from './types';

export const ALLOWED_ROTATIONS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const HALF_W = CARD_WIDTH / 2;
const HALF_H = CARD_HEIGHT / 2;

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

  // Rotasi balik (-rad)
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

/**
 * Separating Axis Theorem (SAT) untuk dua poligon konveks 2D.
 * Mengembalikan true bila kedua poligon saling beririsan dengan penetrasi > epsilon.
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

      // Sumbu normal satuan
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

export function cardsOverlapSAT(a: CardTransform, b: CardTransform): boolean {
  return polygonsOverlapSAT(getCardCorners(a), getCardCorners(b));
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
 * Menghasilkan titik-titik sampel di dalam bentuk untuk memeriksa apakah bentuk masih terlihat
 * (tidak tertutup penuh oleh kartu lain di zIndex yang lebih tinggi).
 */
export function getShapeSamplePoints(shape: CardShape): Point2D[] {
  const verts = shape.vertices;
  const center = getPolygonCentroid(verts);
  const samples: Point2D[] = [center];

  if (verts.length === 3) {
    for (let i = 0; i < 3; i++) {
      const v = verts[i];
      const next = verts[(i + 1) % 3];
      samples.push({
        x: center.x + (v.x - center.x) * 0.65,
        y: center.y + (v.y - center.y) * 0.65,
      });
      const mid = { x: (v.x + next.x) / 2, y: (v.y + next.y) / 2 };
      samples.push({
        x: center.x + (mid.x - center.x) * 0.65,
        y: center.y + (mid.y - center.y) * 0.65,
      });
    }
    return samples;
  }

  // Untuk segiempat (persegi & persegi panjang)
  const [p0, p1, p2, p3] = verts;
  const factors = [0.22, 0.5, 0.78];
  for (const u of factors) {
    for (const v of factors) {
      if (u === 0.5 && v === 0.5) continue;
      samples.push({
        x:
          (1 - u) * (1 - v) * p0.x +
          u * (1 - v) * p1.x +
          u * v * p2.x +
          (1 - u) * v * p3.x,
        y:
          (1 - u) * (1 - v) * p0.y +
          u * (1 - v) * p1.y +
          u * v * p2.y +
          (1 - u) * v * p3.y,
      });
    }
  }
  return samples;
}

export function isShapeVisible(
  boardCard: BoardCard,
  shape: CardShape,
  boardCards: readonly BoardCard[],
): boolean {
  const aboveCards = boardCards.filter((c) => c.zIndex > boardCard.zIndex);
  if (aboveCards.length === 0) return true;

  const worldSamples = getShapeSamplePoints(shape).map((pt) => localToWorld(pt, boardCard));
  let uncoveredCount = 0;
  for (const sample of worldSamples) {
    const covered = aboveCards.some((above) => isPointInCardOBB(sample, above, 0.05));
    if (!covered) {
      uncoveredCount += 1;
      if (uncoveredCount >= 2) return true;
    }
  }
  return false;
}

function verticesMatchSet(
  a: readonly Point2D[],
  b: readonly Point2D[],
  tolerance = 0.05,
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
 * Menghitung seluruh kandidat penempatan snap-to-shape yang legal untuk `playedTemplate`
 * di atas `targetShapeId` milik `targetBoardCard`.
 */
export function computeSnapCandidates(
  playedTemplate: CardTemplate,
  targetBoardCard: BoardCard,
  targetShapeId: string,
  boardCards: readonly BoardCard[],
): SnapCandidate[] {
  const targetTemplate = getCardTemplate(targetBoardCard.templateId);
  const targetShape = targetTemplate.shapes.find((s) => s.id === targetShapeId);
  if (!targetShape) return [];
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

        // Aturan legal: dilarang menutupi 100% luas kartu mana pun yang sudah ada di papan
        const coversExistingFully = boardCards.some((existing) =>
          doesCardFullyCoverCard(candidateTransform, existing),
        );
        if (coversExistingFully) {
          continue;
        }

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
): IndexedSnapCandidate[] {
  const list: IndexedSnapCandidate[] = [];
  for (const boardCard of boardCards) {
    const boardTemplate = getCardTemplate(boardCard.templateId);
    for (const shape of boardTemplate.shapes) {
      const cands = computeSnapCandidates(
        playedTemplate,
        boardCard,
        shape.id,
        boardCards,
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
 * dengan zIndex yang lebih tinggi) beserta koordinat dunianya.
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
