import { describe, expect, it } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  STARTER_CARD_TEMPLATE,
  getCardTemplate,
} from './cardTemplates';
import {
  addTactaPlayer,
  createWaitingTactaState,
  sanitizeTactaState,
  startTactaGame,
} from './gameEngine';
import {
  ALLOWED_ROTATIONS,
  TABLE_BOUNDS,
  clipConvexPolygons,
  computeSnapCandidates,
  findFreeAreaPosition,
  getCardCorners,
  getShapeWorldVertices,
  isShapeVisible,
  localToWorld,
  polygonArea,
  validateFreeAreaPlacement,
  validatePlacement,
  worldToLocal,
} from './geometry';
import type { BoardCard, CardTransform } from './types';

function makeStarterCard(): BoardCard {
  return {
    id: 'starter-card',
    templateId: STARTER_CARD_TEMPLATE.id,
    ownerId: null,
    color: 'neutral',
    x: 0,
    y: 0,
    rotationDeg: 0,
    flipped: false,
    zIndex: 0,
  };
}

describe('Tacta Strict Geometry & Rulebook Validation (geometry.test.ts)', () => {
  it('1. corner-triangle bertemu edge-triangle menghasilkan sudut 45° dengan overlap murni hanya di segitiga target', () => {
    const starter = makeStarterCard();
    // Starter memiliki s-tri-right (edge-triangle); t01 memiliki tri-tl (corner-triangle)
    const t01 = getCardTemplate('t01');
    const candidates = computeSnapCandidates(t01, starter, 's-tri-right', [starter]);
    expect(candidates.length).toBeGreaterThan(0);

    const targetShape = STARTER_CARD_TEMPLATE.shapes.find((s) => s.id === 's-tri-right')!;
    const targetShapeVerts = getShapeWorldVertices(targetShape, starter);
    const targetShapeArea = polygonArea(targetShapeVerts);

    const diagonalCands = candidates.filter((c) => c.rotationDeg % 90 === 45);
    expect(diagonalCands.length).toBeGreaterThan(0);

    for (const cand of diagonalCands) {
      const overlap = clipConvexPolygons(getCardCorners(cand), getCardCorners(starter));
      const overlapArea = polygonArea(overlap);
      expect(overlapArea).toBeCloseTo(targetShapeArea, 1);

      const insideTarget = clipConvexPolygons(overlap, targetShapeVerts);
      expect(polygonArea(insideTarget)).toBeCloseTo(targetShapeArea, 1);
    }
  });

  it('2. menolak penempatan yang memotong badan kartu target (mematahkan outline)', () => {
    const starter = makeStarterCard();
    // Starter memiliki s-tri-tr (corner-triangle); t01 memiliki tri-tl (corner-triangle)
    // Jika tri-tl dicoba ditutupkan langsung ke s-tri-tr, badan t01 pasti masuk ke badan starter
    const t01 = getCardTemplate('t01');
    const badSnapCands = computeSnapCandidates(t01, starter, 's-tri-tr', [starter]);
    expect(badSnapCands).toHaveLength(0);

    // Uji langsung validatePlacement pada transformasi yang menimpa badan starter meski sudutnya cocok
    const overlappingIdentical: CardTransform = {
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
    };
    const sqCheck = validatePlacement(
      getCardTemplate('t02'),
      overlappingIdentical,
      starter,
      's-sq-tl',
      [starter],
    );
    expect(sqCheck.valid).toBe(false);
  });

  it('3. menolak penempatan yang menyenggol/menimpa kartu ke-2 di sebelahnya', () => {
    const starter = makeStarterCard();
    // Pasang kartu t02 di sisi kanan bawah menutupi s-rect-bottom?
    // Gunakan s-sq-tl pada starter (sudut kiri-atas: world [-50..-12] x [-70..-32])
    const t02 = getCardTemplate('t02'); // memiliki sq-tl
    const sqCands = computeSnapCandidates(t02, starter, 's-sq-tl', [starter]);
    expect(sqCands.length).toBeGreaterThan(0);

    // Ambil salah satu kandidat legal (misal menjulur ke kiri atau atas dari s-sq-tl)
    const chosen = sqCands[0];

    // Letakkan kartu ke-2 (blocker) yang bertabrakan nyata dengan area badan `chosen`
    const blocker: BoardCard = {
      id: 'blocker-card',
      templateId: 't01',
      ownerId: 'p2',
      color: 'green',
      x: chosen.x + 15,
      y: chosen.y - 10,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };

    const blockedCheck = validatePlacement(
      t02,
      chosen,
      starter,
      's-sq-tl',
      [starter, blocker],
    );
    expect(blockedCheck.valid).toBe(false);

    // Pastikan computeSnapCandidates juga tidak lagi menawarkan kandidat yang menabrak blocker
    const filteredCands = computeSnapCandidates(t02, starter, 's-sq-tl', [starter, blocker]);
    expect(
      filteredCands.some(
        (c) =>
          Math.abs(c.x - chosen.x) < 0.01 &&
          Math.abs(c.y - chosen.y) < 0.01 &&
          c.rotationDeg === chosen.rotationDeg &&
          c.flipped === chosen.flipped,
      ),
    ).toBe(false);
  });

  it('4. saat tidak ada langkah legal, mode Taruh di Area Kosong aktif dan melarang sentuhan kartu atau keluar batas meja', () => {
    // Tutup seluruh 5 bentuk di starter agar tidak ada lagi bentuk terbuka yang bisa di-snap
    const starter = makeStarterCard();
    const blockers: BoardCard[] = [
      // Tutup s-sq-tl, s-tri-tr (bagian atas)
      {
        id: 'cover-top',
        templateId: 't01',
        ownerId: 'p2',
        color: 'green',
        x: 0,
        y: -50,
        rotationDeg: 90,
        flipped: false,
        zIndex: 1,
      },
      // Tutup sisi kiri (s-tri-left)
      {
        id: 'cover-left',
        templateId: 't01',
        ownerId: 'p2',
        color: 'green',
        x: -55,
        y: 0,
        rotationDeg: 0,
        flipped: false,
        zIndex: 2,
      },
      // Tutup sisi kanan (s-tri-right)
      {
        id: 'cover-right',
        templateId: 't01',
        ownerId: 'p2',
        color: 'green',
        x: 55,
        y: 0,
        rotationDeg: 0,
        flipped: false,
        zIndex: 3,
      },
      // Tutup bagian bawah (s-rect-bottom)
      {
        id: 'cover-bottom',
        templateId: 't01',
        ownerId: 'p2',
        color: 'green',
        x: 0,
        y: 60,
        rotationDeg: 90,
        flipped: false,
        zIndex: 4,
      },
    ];

    const allCards = [starter, ...blockers];
    for (const shape of STARTER_CARD_TEMPLATE.shapes) {
      expect(isShapeVisible(starter, shape, allCards)).toBe(false);
    }

    // Uji deteksi buntu di state permainan: papan hanya memiliki bentuk 'rectangle' (t18),
    // sedangkan kartu terluar p1 hanya memiliki bentuk 'triangle' (t10) -> 0 snap legal!
    let state = createWaitingTactaState('TCT-0001', 'p1', 'Andi', false);
    state = addTactaPlayer(state, 'p2', 'Budi', false).state;
    state = startTactaGame(state).state;

    state.boardCards = [
      {
        id: 'only-rects',
        templateId: 't18', // hanya memiliki bentuk 'rectangle'
        ownerId: 'p2',
        color: 'green',
        x: 0,
        y: 0,
        rotationDeg: 0,
        flipped: false,
        zIndex: 0,
      },
    ];
    state.currentTurnIndex = 0;
    state.decks.p1 = [{ id: 'p1-c1', templateId: 't10' }]; // t10 hanya memiliki bentuk 'triangle'

    const sanitized = sanitizeTactaState(state, 'p1');
    expect(sanitized.mustPlaceFreeArea).toBe(true);

    // Penempatan bebas menempel/menyentuh kartu di papan harus ditolak
    expect(
      validateFreeAreaPlacement(
        { x: CARD_WIDTH, y: 0, rotationDeg: 0, flipped: false },
        state.boardCards,
      ).valid,
    ).toBe(false);

    // Penempatan bebas keluar batas meja harus ditolak
    expect(
      validateFreeAreaPlacement(
        { x: TABLE_BOUNDS.maxX - 10, y: 0, rotationDeg: 0, flipped: false },
        state.boardCards,
      ).valid,
    ).toBe(false);

    // Penempatan bebas di area kosong dalam batas meja diterima
    const freeSpot = findFreeAreaPosition(state.boardCards);
    expect(freeSpot).not.toBeNull();
    expect(validateFreeAreaPlacement(freeSpot!, state.boardCards).valid).toBe(true);
  });

  it('round-trips localToWorld dan worldToLocal di semua 8 sudut dan status flip', () => {
    const pt = { x: 23.5, y: 112.25 };
    for (const flipped of [false, true]) {
      for (const rotationDeg of ALLOWED_ROTATIONS) {
        const transform: CardTransform = { x: 145, y: -80, rotationDeg, flipped };
        const world = localToWorld(pt, transform);
        const back = worldToLocal(world, transform);
        expect(back.x).toBeCloseTo(pt.x, 6);
        expect(back.y).toBeCloseTo(pt.y, 6);
      }
    }
    expect(CARD_HEIGHT).toBe(140);
    expect(CARD_WIDTH).toBe(100);
  });
});
