import { describe, expect, it } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_SUITS,
  CARD_TEMPLATES,
  CARD_WIDTH,
  STARTER_CARD_TEMPLATE,
  getCardTemplate,
  getTemplatesForSuitCount,
} from './cardTemplates';
import {
  addTactaPlayer,
  applyPlaceCard,
  applyPlaceFreeArea,
  chooseBotMove,
  createWaitingTactaState,
  determineFirstPlayerIndex,
  getPlayableOuterCards,
  sanitizeTactaState,
  setPlayStyle,
  setSuitCount,
  startTactaGame,
} from './gameEngine';
import {
  clipConvexPolygons,
  computeBoardScores,
  computeSnapCandidates,
  computeVisibleDots,
  findFreeAreaPosition,
  isPointInCardOBB,
  polygonArea,
  polygonsOverlapSAT,
} from './geometry';
import { generateTactaRoomCode, normalizeTactaRoomCode } from './p2pManager';
import { TACTA_PLAYER_COLORS, type BoardCard, type Point2D } from './types';

function isPointInsideConvexPolygon(pt: Point2D, poly: readonly Point2D[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
    if (Math.abs(cross) < 1e-7) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return sign !== 0;
}

describe('Tacta Official Card Templates & Colors', () => {
  it('defines 6 official colors, 18 balanced templates across 3 suits, and all dots inside edge shapes', () => {
    expect(TACTA_PLAYER_COLORS).toEqual(['blue', 'green', 'orange', 'pink', 'purple', 'red']);
    expect(CARD_TEMPLATES).toHaveLength(18);
    expect(getTemplatesForSuitCount(1)).toHaveLength(6);
    expect(getTemplatesForSuitCount(2)).toHaveLength(12);
    expect(getTemplatesForSuitCount(3)).toHaveLength(18);

    for (const suit of CARD_SUITS) {
      const suitCards = CARD_TEMPLATES.filter((t) => t.suit === suit);
      expect(suitCards).toHaveLength(6);
      expect(suitCards.map((c) => c.value)).toEqual([1, 2, 3, 4, 5, 6]);
    }

    for (const tpl of [STARTER_CARD_TEMPLATE, ...CARD_TEMPLATES]) {
      expect(tpl.shapes.length).toBeGreaterThanOrEqual(2);
      expect(tpl.dots.length).toBe(tpl.value);

      for (const shape of tpl.shapes) {
        expect(shape.filled).toBe(shape.dotCount > 0);
        expect(shape.dots).toHaveLength(shape.dotCount);

        for (const v of shape.vertices) {
          expect(v.x).toBeGreaterThanOrEqual(-1e-6);
          expect(v.x).toBeLessThanOrEqual(CARD_WIDTH + 1e-6);
          expect(v.y).toBeGreaterThanOrEqual(-1e-6);
          expect(v.y).toBeLessThanOrEqual(CARD_HEIGHT + 1e-6);
        }

        // Semua titik di dalam bentuk tepi tersebut harus benar-benar berada di dalam poligon bentuknya
        for (const d of shape.dots) {
          expect(isPointInsideConvexPolygon(d, shape.vertices)).toBe(true);
        }
      }

      // Tidak ada 2 bentuk pada kartu yang sama yang saling tumpang tindih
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

describe('Tacta Official Rules, Modes, Scoring, and Bot AI', () => {
  it('enforces Top/Bottom outer cards only, exposes only 2 outer cards in myHand, and assigns lowest outer value first', () => {
    let state = createWaitingTactaState('TCT-4821', 'p1', 'Andi', false);
    state = addTactaPlayer(state, 'p2', 'Budi', false).state;
    state = startTactaGame(state).state;

    expect(state.phase).toBe('playing');
    expect(state.boardCards).toHaveLength(1);
    expect(state.decks.p1).toHaveLength(18);
    expect(state.decks.p2).toHaveLength(18);

    const sanitizedP1 = sanitizeTactaState(state, 'p1');
    expect(sanitizedP1.myHand).toEqual(getPlayableOuterCards(state.decks.p1));
    expect(sanitizedP1.myHand).toHaveLength(2);
    expect(sanitizedP1.myDeckCount).toBe(18);
    expect(sanitizedP1.scores).toBeNull();

    // Verifikasi penentu pemain pertama berdasarkan nilai terluar terkecil
    const customDecks = {
      p1: [
        { id: 'a1', templateId: 't06' }, // value 6
        { id: 'a2', templateId: 't01' }, // tengah (tidak ikut penentuan awal)
        { id: 'a3', templateId: 't04' }, // value 4 -> min=4, sum=10
      ],
      p2: [
        { id: 'b1', templateId: 't05' }, // value 5
        { id: 'b2', templateId: 't06' }, // tengah
        { id: 'b3', templateId: 't02' }, // value 2 -> min=2 -> harus p2 duluan!
      ],
    };
    const first = determineFirstPlayerIndex(state.players, customDecks);
    expect(first.index).toBe(1);
    expect(first.minValue).toBe(2);

    // Uji penolakan kartu tengah (bukan Atas/Bawah)
    const activePlayer = state.players[state.currentTurnIndex];
    const middleCard = state.decks[activePlayer.id][5];
    const rejectMiddle = applyPlaceCard(state, activePlayer.id, {
      cardId: middleCard.id,
      targetCardId: 'starter-card',
      targetShapeId: 's-sq-tl',
      candidateIndex: 0,
    });
    expect(rejectMiddle.error).toBeDefined();
  });

  it('supports Quick Round (1 or 2 suits) and Bot AI plays outer cards or Free Area placement cleanly', () => {
    let wait1 = createWaitingTactaState('TCT-1111', 'p1', 'Host', true);
    wait1 = addTactaPlayer(wait1, 'bot-1', 'Bot 1', true).state;
    wait1 = setSuitCount(wait1, 1);
    const started1 = startTactaGame(wait1).state;
    expect(started1.decks.p1).toHaveLength(6);
    expect(started1.decks['bot-1']).toHaveLength(6);

    const active = started1.players[started1.currentTurnIndex];
    const move = chooseBotMove(started1, active.id);
    expect(move.type).toBe('PLACE_CARD');
    if (move.type === 'PLACE_CARD') {
      const res = applyPlaceCard(started1, active.id, move.action);
      expect(res.error).toBeUndefined();
      expect(res.state.boardCards).toHaveLength(2);
      expect(res.state.decks[active.id]).toHaveLength(5);
    }
  });

  it('supports Free Play mode (no own-color cover, immediate finish on first empty deck) and tie-breaker by first finisher', () => {
    let wait = createWaitingTactaState('TCT-2222', 'p1', 'Andi', true);
    wait = addTactaPlayer(wait, 'p2', 'Budi', false).state;
    wait = setPlayStyle(wait, 'free_play');
    let state = startTactaGame(wait).state;

    // Pasang 1 kartu milik p1 di posisi aman pada starter
    const starter = state.boardCards[0];
    const t02 = getCardTemplate('t02');
    const cands = computeSnapCandidates(t02, starter, 's-sq-tl', state.boardCards);
    expect(cands.length).toBeGreaterThan(0);

    // Beri p1 kartu terakhir t02 dan p2 kartu t01 (dengan nilai 1 titik, sudah di papan sebelumnya)
    state.decks.p1 = [{ id: 'p1-last', templateId: 't02' }];
    state.decks.p2 = [{ id: 'p2-1', templateId: 't01' }];

    // Di Mode Bebas, p2 boleh langsung bermain kapan saja (real-time tanpa tunggu giliran p1)
    const p2CanSnapToStarter = computeSnapCandidates(
      getCardTemplate('t01'),
      starter,
      's-sq-tl',
      state.boardCards,
      { forbidOwnerId: 'p2' },
    );
    expect(p2CanSnapToStarter.length).toBeGreaterThan(0);

    // P1 pasang kartu terakhir di Mode Bebas -> game langsung selesai seketika!
    const winRes = applyPlaceCard(state, 'p1', {
      cardId: 'p1-last',
      targetCardId: starter.id,
      targetShapeId: 's-sq-tl',
      candidateIndex: 0,
    });
    expect(winRes.error).toBeUndefined();
    expect(winRes.state.phase).toBe('finished');
    expect(winRes.state.firstFinisherId).toBe('p1');
    expect(winRes.state.winnerIds).toEqual(['p1']);

    // Uji Mode Bebas melarang menutup kartu warna sendiri
    const p1CardOnBoard: BoardCard = {
      id: 'p1-board',
      templateId: 't02',
      ownerId: 'p1',
      color: 'blue',
      x: 160,
      y: 0,
      rotationDeg: 0,
      flipped: false,
      zIndex: 1,
    };
    const stateOwnBlock = {
      ...state,
      boardCards: [starter, p1CardOnBoard],
      decks: {
        p1: [{ id: 'p1-x', templateId: 't01' }],
        p2: [{ id: 'p2-x', templateId: 't01' }],
      },
    };
    const illegalOwn = applyPlaceCard(stateOwnBlock, 'p1', {
      cardId: 'p1-x',
      targetCardId: 'p1-board',
      targetShapeId: 'sq-tl',
      candidateIndex: 0,
    });
    expect(illegalOwn.error).toBeDefined();

    // Uji Tie-Breaker di mode Standar: p1 dan p2 skor sama (masing-masing 1 titik terlihat), tapi p2 habis duluan -> p2 menang
    let stdState = createWaitingTactaState('TCT-3333', 'p1', 'Andi', true);
    stdState = addTactaPlayer(stdState, 'p2', 'Budi', false).state;
    stdState = startTactaGame(stdState).state;
    stdState.boardCards = [
      {
        id: 'b-rects-only',
        templateId: 't18', // hanya rectangle
        ownerId: 'p1',
        color: 'blue',
        x: 0,
        y: 0,
        rotationDeg: 0,
        flipped: false,
        zIndex: 0,
      },
      {
        id: 'b-p2-dot',
        templateId: 't18',
        ownerId: 'p2',
        color: 'green',
        x: 220,
        y: 0,
        rotationDeg: 0,
        flipped: false,
        zIndex: 1,
      },
    ];
    // Kedua pemain masing-masing punya 1 kartu terakhir t10 (hanya triangle -> buntu sehingga pakai Area Kosong)
    // t18 bernilai 6 titik (total 6 titik masing-masing sudah sama), t10 bernilai 4 titik (total 10 titik sama!)
    stdState.currentTurnIndex = 1; // p2 main dulu & habis kartu pertama
    stdState.decks.p1 = [{ id: 'p1-final', templateId: 't10' }];
    stdState.decks.p2 = [{ id: 'p2-final', templateId: 't10' }];

    const free2 = findFreeAreaPosition(stdState.boardCards)!;
    const afterP2 = applyPlaceFreeArea(stdState, 'p2', {
      cardId: 'p2-final',
      x: free2.x,
      y: free2.y,
      rotationDeg: free2.rotationDeg,
      flipped: free2.flipped,
    });
    expect(afterP2.error).toBeUndefined();
    expect(afterP2.state.firstFinisherId).toBe('p2');
    expect(afterP2.state.phase).toBe('playing');

    const free1 = findFreeAreaPosition(afterP2.state.boardCards)!;
    const afterP1 = applyPlaceFreeArea(afterP2.state, 'p1', {
      cardId: 'p1-final',
      x: free1.x,
      y: free1.y,
      rotationDeg: free1.rotationDeg,
      flipped: free1.flipped,
    });
    expect(afterP1.error).toBeUndefined();
    expect(afterP1.state.phase).toBe('finished');
    expect(afterP1.state.wonByTieBreaker).toBe(true);
    expect(afterP1.state.winnerIds).toEqual(['p2']);

    // Sanity check scoring helpers still work accurately
    const scores = computeBoardScores(afterP1.state.boardCards, ['p1', 'p2']);
    expect(scores.p1.score).toBe(scores.p2.score);
    expect(computeVisibleDots(afterP1.state.boardCards).length).toBe(
      scores.p1.score + scores.p2.score,
    );
    expect(isPointInCardOBB({ x: 0, y: 0 }, stdState.boardCards[0])).toBe(true);
    expect(polygonArea(clipConvexPolygons([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 15 }, { x: 5, y: 15 }]))).toBeCloseTo(25, 4);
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
