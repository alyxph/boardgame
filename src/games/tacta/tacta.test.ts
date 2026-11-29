import { describe, expect, it } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_TEMPLATES,
  CARD_WIDTH,
  STARTER_CARD_TEMPLATE,
  getCardTemplate,
} from './cardTemplates';
import {
  addTactaPlayer,
  applyPassTurn,
  applyPlaceCard,
  chooseBotMove,
  createWaitingTactaState,
  sanitizeTactaState,
  startTactaGame,
} from './gameEngine';
import {
  ALLOWED_ROTATIONS,
  computeAllSnapCandidatesForCard,
  computeBoardScores,
  computeSnapCandidates,
  computeVisibleDots,
  doesCardFullyCoverCard,
  findBestSnapCandidate,
  getShapeWorldVertices,
  isPointInCardOBB,
  isShapeVisible,
  localToWorld,
  polygonsOverlapSAT,
  worldToLocal,
} from './geometry';
import { generateTactaRoomCode, normalizeTactaRoomCode } from './p2pManager';
import type { BoardCard, CardTransform } from './types';

describe('Tacta Card Templates', () => {
  it('defines 18 unique balanced templates plus starter card without self-overlapping shapes', () => {
    expect(CARD_TEMPLATES).toHaveLength(18);
    const ids = new Set(CARD_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(18);

    for (const tpl of [STARTER_CARD_TEMPLATE, ...CARD_TEMPLATES]) {
      expect(tpl.shapes.length).toBeGreaterThanOrEqual(2);
      expect(tpl.shapes.length).toBeLessThanOrEqual(4);

      if (tpl.id === 'starter') {
        expect(tpl.dots.length).toBe(0);
      } else {
        expect(tpl.dots.length).toBeGreaterThanOrEqual(1);
        expect(tpl.dots.length).toBeLessThanOrEqual(6);
      }

      // Cek semua verteks dan titik berada dalam batas kartu [0..100] x [0..140]
      for (const shape of tpl.shapes) {
        for (const v of shape.vertices) {
          expect(v.x).toBeGreaterThanOrEqual(-1e-6);
          expect(v.x).toBeLessThanOrEqual(CARD_WIDTH + 1e-6);
          expect(v.y).toBeGreaterThanOrEqual(-1e-6);
          expect(v.y).toBeLessThanOrEqual(CARD_HEIGHT + 1e-6);
        }
      }
      for (const d of tpl.dots) {
        expect(d.x).toBeGreaterThan(5);
        expect(d.x).toBeLessThan(CARD_WIDTH - 5);
        expect(d.y).toBeGreaterThan(5);
        expect(d.y).toBeLessThan(CARD_HEIGHT - 5);
      }

      // Cek tidak ada 2 bentuk pada kartu yang sama yang saling tumpang tindih
      for (let i = 0; i < tpl.shapes.length; i++) {
        for (let j = i + 1; j < tpl.shapes.length; j++) {
          expect(
            polygonsOverlapSAT(tpl.shapes[i].vertices, tpl.shapes[j].vertices, 0.01),
          ).toBe(false);
        }
      }
    }
  });
});

describe('Tacta Geometry, Snapping, and Visibility', () => {
  it('round-trips localToWorld and worldToLocal across all 8 angles and flip states', () => {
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
  });

  it('computes 45-degree diagonal snap candidates between corner triangle and edge-45 triangle', () => {
    const starter: BoardCard = {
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

    // t01 memiliki tri-tl (segitiga sudut); starter memiliki s-tri-right (segitiga tepi 45°)
    const t01 = getCardTemplate('t01');
    const candidates = computeSnapCandidates(t01, starter, 's-tri-right', [starter]);
    expect(candidates.length).toBeGreaterThan(0);

    const hasDiagonalAngle = candidates.some(
      (c) => c.rotationDeg === 45 || c.rotationDeg === 135 || c.rotationDeg === 225 || c.rotationDeg === 315,
    );
    expect(hasDiagonalAngle).toBe(true);

    // Pastikan setiap kandidat benar-benar menutup persis verteks bentuk target
    const targetShape = STARTER_CARD_TEMPLATE.shapes.find((s) => s.id === 's-tri-right')!;
    const targetVerts = getShapeWorldVertices(targetShape, starter);
    for (const cand of candidates) {
      const playedShape = t01.shapes.find((s) => s.id === cand.playedShapeId)!;
      const candVerts = getShapeWorldVertices(playedShape, cand);
      for (const cv of candVerts) {
        const hasMatch = targetVerts.some(
          (tv) => Math.hypot(cv.x - tv.x, cv.y - tv.y) < 0.05,
        );
        expect(hasMatch).toBe(true);
      }
    }
  });

  it('rejects candidates that cover 100% of an existing board card', () => {
    const base: BoardCard = {
      id: 'c1',
      templateId: 't01',
      ownerId: 'p1',
      color: 'cyan',
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };
    // Kartu baru dengan template t01 di posisi identik menutupi 100% kartu c1
    const samePos: CardTransform = { x: 0, y: 0, rotationDeg: 0, flipped: false };
    expect(doesCardFullyCoverCard(samePos, base)).toBe(true);

    const candidates = computeSnapCandidates(getCardTemplate('t01'), base, 'tri-tl', [base]);
    for (const cand of candidates) {
      expect(doesCardFullyCoverCard(cand, base)).toBe(false);
    }
  });

  it('counts only visible dots not covered by higher zIndex cards', () => {
    // t01 punya 1 titik di pusat (50, 70) -> world (0, 0) saat ditempatkan di (0,0)
    const c1: BoardCard = {
      id: 'c1',
      templateId: 't01',
      ownerId: 'p1',
      color: 'cyan',
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };
    expect(computeVisibleDots([c1])).toHaveLength(1);

    // c2 menutupi titik pusat (0, 0) dengan zIndex lebih tinggi, sedangkan titik c2 sendiri terlihat
    const c2: BoardCard = {
      id: 'c2',
      templateId: 't02',
      ownerId: 'p2',
      color: 'magenta',
      x: 10,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 2,
    };
    expect(isPointInCardOBB({ x: 0, y: 0 }, c2)).toBe(true);
    const scores = computeBoardScores([c1, c2], ['p1', 'p2']);
    expect(scores.p1.score).toBe(0);
    expect(scores.p2.score).toBe(1);
  });

  it('marks a shape as hidden when covered by a higher zIndex card', () => {
    const starter: BoardCard = {
      id: 'starter',
      templateId: STARTER_CARD_TEMPLATE.id,
      ownerId: null,
      color: 'neutral',
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 0,
    };
    const sqTR = STARTER_CARD_TEMPLATE.shapes.find((s) => s.id === 's-sq-tr')!;
    expect(isShapeVisible(starter, sqTR, [starter])).toBe(true);

    // Kartu c2 menutupi s-sq-tr di sudut kanan atas starter (lokal x:66..100, y:0..34 -> world x:16..50, y:-70..-36)
    const c2: BoardCard = {
      id: 'c2',
      templateId: 't01',
      ownerId: 'p1',
      color: 'cyan',
      x: 33,
      y: -53,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };
    expect(isShapeVisible(starter, sqTR, [starter, c2])).toBe(false);
  });

  it('picks diagonal edge-triangle snap over horizontal flat snap when dragging diagonally near tri-tr', () => {
    const t01Board: BoardCard = {
      id: 'b1',
      templateId: 't01',
      ownerId: 'p1',
      color: 'cyan',
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };

    const indexed = computeAllSnapCandidatesForCard(getCardTemplate('t13'), [t01Board]);

    // Posisi diagonal dekat tri-tr (termasuk sedikit melebar seperti saat menyeret manual)
    const diagClose = findBestSnapCandidate(75, -85, 315, false, indexed);
    expect(diagClose).not.toBeNull();
    expect(diagClose?.targetShapeId).toBe('tri-tr');
    expect(diagClose?.playedShapeId).toBe('tri-edge-right');
    expect(diagClose?.rotationDeg).toBe(315);
    expect(diagClose?.flipped).toBe(true);

    const diagWide = findBestSnapCandidate(124, -105, 315, false, indexed);
    expect(diagWide).not.toBeNull();
    expect(diagWide?.targetShapeId).toBe('tri-tr');
    expect(diagWide?.playedShapeId).toBe('tri-edge-right');

    // Jika orientasi tepat 135° unflipped, pilih tepat kandidat 135° unflipped
    const diagExact135 = findBestSnapCandidate(35, -55, 135, false, indexed);
    expect(diagExact135?.rotationDeg).toBe(135);
    expect(diagExact135?.flipped).toBe(false);

    // Jika orientasi tepat 90° dan pusat dekat (-20, -20), pilih kandidat datar tri-tl
    const flat90 = findBestSnapCandidate(-15, -18, 90, false, indexed);
    expect(flat90?.playedShapeId).toBe('tri-tl');
    expect(flat90?.rotationDeg).toBe(90);
  });
});

describe('Tacta Game Engine & Bot AI', () => {
  it('deals 18 cards per player, exposes full hand in myHand, and respects showLiveScore flag', () => {
    let state = createWaitingTactaState('TCT-4821', 'p1', 'Andi', false);
    state = addTactaPlayer(state, 'p2', 'Budi', false).state;
    state = startTactaGame(state).state;

    expect(state.phase).toBe('playing');
    expect(state.boardCards).toHaveLength(1);
    expect(state.decks.p1).toHaveLength(18);
    expect(state.decks.p2).toHaveLength(18);

    const sanitizedP1 = sanitizeTactaState(state, 'p1');
    expect(sanitizedP1.myHand).toHaveLength(18);
    expect(sanitizedP1.myHand.map((c) => c.id)).toEqual(state.decks.p1.map((c) => c.id));
    expect(sanitizedP1.myDeckCount).toBe(18);
    expect(sanitizedP1.scores).toBeNull();
    expect(sanitizedP1.visibleDots).toBeNull();

    // Uji mode Live Score aktif
    state.showLiveScore = true;
    const withLive = sanitizeTactaState(state, 'p1');
    expect(withLive.scores).not.toBeNull();
  });

  it('allows playing any chosen card from the middle of the hand and rejects invalid cardId', () => {
    let state = createWaitingTactaState('TCT-9999', 'p1', 'Andi', true);
    state = addTactaPlayer(state, 'p2', 'Budi', false).state;
    state = startTactaGame(state).state;

    const invalidRes = applyPlaceCard(state, 'p1', {
      cardId: 'kartu-palsu',
      targetCardId: 'starter-card',
      targetShapeId: 's-tri-tl',
      candidateIndex: 0,
    });
    expect(invalidRes.error).toBeDefined();

    // Pilih kartu ke-8 dari tangan (index 7) yang memiliki kandidat snap legal ke starter-card
    const starter = state.boardCards[0];
    const starterTpl = getCardTemplate(starter.templateId);
    let pickedAction: Parameters<typeof applyPlaceCard>[2] | null = null;
    const midCard = state.decks.p1[7];
    for (const shape of starterTpl.shapes) {
      const cands = computeSnapCandidates(
        getCardTemplate(midCard.templateId),
        starter,
        shape.id,
        state.boardCards,
      );
      if (cands.length > 0) {
        pickedAction = {
          cardId: midCard.id,
          targetCardId: starter.id,
          targetShapeId: shape.id,
          candidateIndex: 0,
        };
        break;
      }
    }

    // Jika index 7 kebetulan tidak punya match ke starter, cari kartu tengah mana pun yang cocok
    if (!pickedAction) {
      for (let i = 1; i < state.decks.p1.length - 1 && !pickedAction; i++) {
        const card = state.decks.p1[i];
        for (const shape of starterTpl.shapes) {
          const cands = computeSnapCandidates(
            getCardTemplate(card.templateId),
            starter,
            shape.id,
            state.boardCards,
          );
          if (cands.length > 0) {
            pickedAction = {
              cardId: card.id,
              targetCardId: starter.id,
              targetShapeId: shape.id,
              candidateIndex: 0,
            };
            break;
          }
        }
      }
    }

    expect(pickedAction).not.toBeNull();
    const res = applyPlaceCard(state, 'p1', pickedAction!);
    expect(res.error).toBeUndefined();
    expect(res.state.decks.p1).toHaveLength(17);
    expect(res.state.decks.p1.some((c) => c.id === pickedAction!.cardId)).toBe(false);
    expect(res.state.currentTurnIndex).toBe(1);
  });

  it('plays a valid move via Bot AI and updates turn & board state', () => {
    let state = createWaitingTactaState('TCT-1234', 'p1', 'Host', true);
    state = addTactaPlayer(state, 'bot-1', 'Bot 1', true).state;
    state = startTactaGame(state).state;

    // Giliran p1: ambil langkah valid dari helper bot
    const move1 = chooseBotMove(state, 'p1');
    expect(move1.type).toBe('PLACE_CARD');
    if (move1.type === 'PLACE_CARD') {
      expect(typeof move1.action.cardId).toBe('string');
      const res = applyPlaceCard(state, 'p1', move1.action);
      expect(res.error).toBeUndefined();
      state = res.state;
      expect(state.boardCards).toHaveLength(2);
      expect(state.decks.p1).toHaveLength(17);
      expect(state.currentTurnIndex).toBe(1);
    }

    // Giliran p1 tidak boleh jalan lagi saat giliran bot-1
    const illegalTurn = applyPassTurn(state, 'p1');
    expect(illegalTurn.error).toBeDefined();
  });

  it('generates and normalizes plain 4-digit room codes cleanly', () => {
    expect(generateTactaRoomCode()).toMatch(/^\d{4}$/);
    expect(normalizeTactaRoomCode('4821')).toBe('4821');
    expect(normalizeTactaRoomCode(' 48 21 ')).toBe('4821');
    expect(normalizeTactaRoomCode('TCT-4821')).toBe('');
    expect(normalizeTactaRoomCode('SEQ-4821')).toBe('');
    expect(normalizeTactaRoomCode('123')).toBe('');
  });
});
