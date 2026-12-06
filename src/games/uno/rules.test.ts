import { describe, expect, it } from 'vitest';
import { chooseUnoBotMove } from './botAi';
import { calculateHandPoints, createUnoDeck, getCardPoints } from './deck';
import {
  addUnoBot,
  addUnoPlayer,
  callUno,
  canPlayCard,
  catchUno,
  createWaitingUnoState,
  drawUnoCard,
  passAfterDraw,
  playUnoCard,
  sanitizeUnoState,
  startNextUnoRound,
  startUnoGame,
  updateUnoSettings,
} from './rules';
import type { UnoCard, UnoHostState } from './types';

function makePlayingState(playerCount = 3, stacking = true): UnoHostState {
  let state = createWaitingUnoState('UNO-1000', 'p1', 'Raka', {
    matchMode: 'single_round',
    stacking,
  });
  for (let i = 2; i <= playerCount; i++) {
    state = addUnoPlayer(state, `p${i}`, `Pemain ${i}`).state;
  }
  return startUnoGame(state, () => 0.37).state;
}

describe('UNO — Dek 108 Kartu, Aturan, & Bot AI', () => {
  it('membuat dek standar tepat 108 kartu dan menghitung skor kartu dengan benar', () => {
    const deck = createUnoDeck();
    expect(deck).toHaveLength(108);

    const uniqueIds = new Set(deck.map((c) => c.id));
    expect(uniqueIds.size).toBe(108);

    expect(deck.filter((c) => c.value === '0')).toHaveLength(4);
    expect(deck.filter((c) => c.value === '7')).toHaveLength(8);
    expect(deck.filter((c) => c.value === 'skip')).toHaveLength(8);
    expect(deck.filter((c) => c.value === 'reverse')).toHaveLength(8);
    expect(deck.filter((c) => c.value === 'draw2')).toHaveLength(8);
    expect(deck.filter((c) => c.value === 'wild')).toHaveLength(4);
    expect(deck.filter((c) => c.value === 'wild4')).toHaveLength(4);

    expect(getCardPoints({ id: '1', color: 'red', value: '0' })).toBe(0);
    expect(getCardPoints({ id: '2', color: 'blue', value: '9' })).toBe(9);
    expect(getCardPoints({ id: '3', color: 'green', value: 'skip' })).toBe(20);
    expect(getCardPoints({ id: '4', color: 'yellow', value: 'draw2' })).toBe(20);
    expect(getCardPoints({ id: '5', color: 'wild', value: 'wild' })).toBe(50);
    expect(getCardPoints({ id: '6', color: 'wild', value: 'wild4' })).toBe(50);

    expect(
      calculateHandPoints([
        { id: 'a', color: 'red', value: '5' },
        { id: 'b', color: 'blue', value: 'reverse' },
        { id: 'c', color: 'wild', value: 'wild4' },
      ]),
    ).toBe(75);
  });

  it('membagikan 7 kartu per pemain dan membuka kartu angka non-wild', () => {
    const state = makePlayingState(4);
    expect(state.phase).toBe('playing');
    expect(state.discardPile).toHaveLength(1);
    const opener = state.discardPile[0];
    expect(opener.color).not.toBe('wild');
    expect(Number(opener.value)).toBeGreaterThanOrEqual(0);
    expect(Number(opener.value)).toBeLessThanOrEqual(9);

    for (const p of state.players) {
      expect(state.hands[p.id]).toHaveLength(7);
    }
    expect(state.drawPile).toHaveLength(108 - 4 * 7 - 1);
  });

  it('memvalidasi pencocokan warna/angka dan mewajibkan pilihan warna pada Wild & Wild +4', () => {
    const red5: UnoCard = { id: 'r5', color: 'red', value: '5' };
    const blue5: UnoCard = { id: 'b5', color: 'blue', value: '5' };
    const blue9: UnoCard = { id: 'b9', color: 'blue', value: '9' };
    const wildCard: UnoCard = { id: 'w1', color: 'wild', value: 'wild' };

    expect(canPlayCard(blue5, red5, 'red', 0, null)).toBe(true);
    expect(canPlayCard(blue9, red5, 'red', 0, null)).toBe(false);
    expect(canPlayCard(wildCard, red5, 'red', 0, null)).toBe(true);

    let state = makePlayingState(2);
    state = {
      ...state,
      discardPile: [red5],
      activeColor: 'red',
      hands: {
        ...state.hands,
        p1: [wildCard, blue9],
        p2: [blue5, { id: 'r2', color: 'red', value: '2' }],
      },
    };

    const missingColor = playUnoCard(state, 'p1', 'w1');
    expect(missingColor.error).toBeDefined();

    const played = playUnoCard(state, 'p1', 'w1', 'blue');
    expect(played.error).toBeUndefined();
    expect(played.state.activeColor).toBe('blue');
    expect(played.state.currentTurnIndex).toBe(1);
  });

  it('menerapkan aturan Reverse 2 pemain seperti Skip, sedangkan 3+ pemain membalik arah', () => {
    // 2 pemain: Reverse membuat giliran kembali ke pemain yang sama
    let twoP = makePlayingState(2);
    const revCard: UnoCard = { id: 'rev-r', color: 'red', value: 'reverse' };
    const opener: UnoCard = { id: 'op-r3', color: 'red', value: '3' };
    twoP = {
      ...twoP,
      discardPile: [opener],
      activeColor: 'red',
      hands: {
        p1: [revCard, { id: 'r1', color: 'red', value: '1' }],
        p2: [{ id: 'b1', color: 'blue', value: '1' }, { id: 'b2', color: 'blue', value: '2' }],
      },
    };
    const afterTwoP = playUnoCard(twoP, 'p1', 'rev-r').state;
    expect(afterTwoP.players[afterTwoP.currentTurnIndex].id).toBe('p1');

    // 3 pemain: arah berbalik dari p1 -> p3
    let threeP = makePlayingState(3);
    threeP = {
      ...threeP,
      discardPile: [opener],
      activeColor: 'red',
      direction: 1,
      currentTurnIndex: 0,
      hands: {
        p1: [revCard, { id: 'r1', color: 'red', value: '1' }],
        p2: [{ id: 'b1', color: 'blue', value: '1' }, { id: 'b2', color: 'blue', value: '2' }],
        p3: [{ id: 'g1', color: 'green', value: '1' }, { id: 'g2', color: 'green', value: '2' }],
      },
    };
    const afterThreeP = playUnoCard(threeP, 'p1', 'rev-r').state;
    expect(afterThreeP.direction).toBe(-1);
    expect(afterThreeP.players[afterThreeP.currentTurnIndex].id).toBe('p3');
  });

  it('menjalankan Skip, +2, dan Wild +4 pada mode tanpa tumpuk maupun mode tumpuk', () => {
    const opener: UnoCard = { id: 'op', color: 'green', value: '4' };
    const skipGreen: UnoCard = { id: 'sg', color: 'green', value: 'skip' };
    const draw2Green: UnoCard = { id: 'd2g', color: 'green', value: 'draw2' };
    const draw2Blue: UnoCard = { id: 'd2b', color: 'blue', value: 'draw2' };
    const green9: UnoCard = { id: 'g9', color: 'green', value: '9' };

    // Tanpa tumpuk: Skip melompati p2 -> p3; Draw2 memberi p2 +2 kartu & melompati ke p3
    let noStack = makePlayingState(3, false);
    noStack = {
      ...noStack,
      discardPile: [opener],
      activeColor: 'green',
      hands: {
        p1: [skipGreen, draw2Green, { id: 'r8', color: 'red', value: '8' }],
        p2: [draw2Blue, { id: 'y1', color: 'yellow', value: '1' }],
        p3: [draw2Green, green9],
      },
    };
    const afterSkip = playUnoCard(noStack, 'p1', 'sg').state;
    expect(afterSkip.players[afterSkip.currentTurnIndex].id).toBe('p3');

    const afterDraw2NoStack = playUnoCard(noStack, 'p1', 'd2g').state;
    expect(afterDraw2NoStack.hands.p2).toHaveLength(4);
    expect(afterDraw2NoStack.players[afterDraw2NoStack.currentTurnIndex].id).toBe('p3');
    expect(afterDraw2NoStack.pendingDrawCount).toBe(0);

    // Dengan tumpuk: p1 main +2, p2 tidak boleh main green9, wajib +2 atau ambil +2; p2 tumpuk -> penalti +4 untuk p3
    let withStack = makePlayingState(3, true);
    withStack = {
      ...withStack,
      discardPile: [opener],
      activeColor: 'green',
      hands: {
        p1: [draw2Green, { id: 'r8', color: 'red', value: '8' }],
        p2: [draw2Blue, green9, { id: 'y1', color: 'yellow', value: '1' }],
        p3: [{ id: 'y2', color: 'yellow', value: '2' }, { id: 'y3', color: 'yellow', value: '3' }],
      },
    };
    withStack = playUnoCard(withStack, 'p1', 'd2g').state;
    expect(withStack.pendingDrawCount).toBe(2);
    expect(withStack.pendingDrawType).toBe('draw2');

    const invalidReply = playUnoCard(withStack, 'p2', 'g9');
    expect(invalidReply.error).toBeDefined();

    withStack = playUnoCard(withStack, 'p2', 'd2b').state;
    expect(withStack.pendingDrawCount).toBe(4);
    expect(withStack.players[withStack.currentTurnIndex].id).toBe('p3');

    const afterPenaltyDraw = drawUnoCard(withStack, 'p3').state;
    expect(afterPenaltyDraw.hands.p3).toHaveLength(6);
    expect(afterPenaltyDraw.pendingDrawCount).toBe(0);
    expect(afterPenaltyDraw.pendingDrawType).toBeNull();
    expect(afterPenaltyDraw.players[afterPenaltyDraw.currentTurnIndex].id).toBe('p1');
  });

  it('mengizinkan memainkan kartu baru hasil draw atau menekan Lewati, dan otomatis pindah jika tidak cocok', () => {
    const opener: UnoCard = { id: 'op', color: 'red', value: '4' };
    const matchingDraw: UnoCard = { id: 'r7', color: 'red', value: '7' };
    const nonMatchingDraw: UnoCard = { id: 'b9', color: 'blue', value: '9' };

    let state = makePlayingState(2);
    state = {
      ...state,
      discardPile: [opener],
      activeColor: 'red',
      drawPile: [matchingDraw, nonMatchingDraw],
      hands: {
        p1: [{ id: 'g1', color: 'green', value: '1' }, { id: 'g2', color: 'green', value: '2' }],
        p2: [{ id: 'y1', color: 'yellow', value: '1' }, { id: 'y2', color: 'yellow', value: '2' }],
      },
    };

    // Draw kartu yang cocok -> tetap giliran p1 dengan drawnCardId terisi
    const drawnMatch = drawUnoCard(state, 'p1').state;
    expect(drawnMatch.drawnCardId).toBe('r7');
    expect(drawnMatch.players[drawnMatch.currentTurnIndex].id).toBe('p1');

    // Bisa langsung memainkan kartu baru itu
    const playedDrawn = playUnoCard(drawnMatch, 'p1', 'r7').state;
    expect(playedDrawn.drawnCardId).toBeNull();
    expect(playedDrawn.players[playedDrawn.currentTurnIndex].id).toBe('p2');

    // Atau memilih Lewati Giliran
    const passed = passAfterDraw(drawnMatch, 'p1').state;
    expect(passed.drawnCardId).toBeNull();
    expect(passed.players[passed.currentTurnIndex].id).toBe('p2');

    // Draw kartu yang tidak cocok -> langsung pindah giliran ke p2
    const stateMismatch = { ...state, drawPile: [nonMatchingDraw] };
    const drawnMismatch = drawUnoCard(stateMismatch, 'p1').state;
    expect(drawnMismatch.drawnCardId).toBeNull();
    expect(drawnMismatch.hands.p1).toHaveLength(3);
    expect(drawnMismatch.players[drawnMismatch.currentTurnIndex].id).toBe('p2');
  });

  it('mengocok ulang discard pile menjadi draw pile saat dek ambil habis', () => {
    let state = makePlayingState(2);
    state = {
      ...state,
      drawPile: [],
      discardPile: [
        { id: 'd1', color: 'blue', value: '1' },
        { id: 'd2', color: 'green', value: '2' },
        { id: 'd3', color: 'red', value: '8' },
      ],
      activeColor: 'red',
      hands: {
        p1: [{ id: 'y4', color: 'yellow', value: '4' }],
        p2: [{ id: 'y5', color: 'yellow', value: '5' }],
      },
    };

    const next = drawUnoCard(state, 'p1', () => 0.25).state;
    expect(next.hands.p1).toHaveLength(2);
    expect(next.discardPile).toHaveLength(1);
    expect(next.discardPile[0].id).toBe('d3');
    expect(next.drawPile).toHaveLength(1);
  });

  it('menjalankan mekanik callUno (2 kartu & penyelamatan) serta catchUno (+2 penalti)', () => {
    const opener: UnoCard = { id: 'op', color: 'red', value: '3' };
    const r5: UnoCard = { id: 'r5', color: 'red', value: '5' };
    const b8: UnoCard = { id: 'b8', color: 'blue', value: '8' };

    let state = makePlayingState(2);
    state = {
      ...state,
      discardPile: [opener],
      activeColor: 'red',
      hands: {
        p1: [r5, b8],
        p2: [{ id: 'r9', color: 'red', value: '9' }, { id: 'g1', color: 'green', value: '1' }],
      },
    };

    // Main tanpa callUno -> p1 menjadi rentan tertangkap
    const vulnerableState = playUnoCard(state, 'p1', 'r5').state;
    expect(vulnerableState.unoVulnerablePlayerId).toBe('p1');

    // Tidak bisa menangkap diri sendiri
    expect(catchUno(vulnerableState, 'p1').error).toBeDefined();

    // p2 menangkap p1 -> p1 menarik 2 kartu penalti
    const caught = catchUno(vulnerableState, 'p2').state;
    expect(caught.hands.p1).toHaveLength(3);
    expect(caught.unoVulnerablePlayerId).toBeNull();

    // Pre-call UNO saat kartu tersisa 2 membuat p1 aman saat membuang kartu kedua terakhir
    const armed = callUno(state, 'p1').state;
    const safeAfterPlay = playUnoCard(armed, 'p1', 'r5').state;
    expect(safeAfterPlay.unoVulnerablePlayerId).toBeNull();
    expect(safeAfterPlay.lastAction?.type).toBe('play_uno');
  });

  it('menghitung skor ronde, penalti kartu terakhir +2, dan melanjutkan ronde hingga target 500 poin', () => {
    let state = createWaitingUnoState('UNO-2000', 'p1', 'Raka', {
      matchMode: 'target_score',
      targetScore: 100,
    });
    state = addUnoPlayer(state, 'p2', 'Sari').state;
    state = updateUnoSettings(state, { targetScore: 100 });
    state = startUnoGame(state, () => 0.4).state;

    // p1 menghabiskan kartu dengan +2; p2 wajib tarik 2 kartu dulu sebelum hitung skor
    state = {
      ...state,
      discardPile: [{ id: 'op', color: 'blue', value: '1' }],
      activeColor: 'blue',
      drawPile: [
        { id: 'w-a', color: 'wild', value: 'wild4' },
        { id: 'y-9', color: 'yellow', value: '9' },
      ],
      hands: {
        p1: [{ id: 'b-d2', color: 'blue', value: 'draw2' }],
        p2: [{ id: 'g-5', color: 'green', value: '5' }],
      },
    };

    const round1End = playUnoCard(state, 'p1', 'b-d2').state;
    // Sisa kartu p2 = 5 + 50 (wild4) + 9 = 64 poin (< target 100 -> round_over)
    expect(round1End.phase).toBe('round_over');
    expect(round1End.lastRoundSummary?.pointsEarned).toBe(64);
    expect(round1End.players.find((p) => p.id === 'p1')?.score).toBe(64);

    // Lanjut ronde 2
    const round2 = startNextUnoRound(round1End, () => 0.2).state;
    expect(round2.phase).toBe('playing');
    expect(round2.roundNumber).toBe(2);
    expect(round2.players.find((p) => p.id === 'p1')?.score).toBe(64);

    // Di ronde 2, p1 menang dengan kartu Wild milik p2 tersisa -> 64 + 50 >= 100 -> finished
    const round2Ready: UnoHostState = {
      ...round2,
      discardPile: [{ id: 'op2', color: 'red', value: '2' }],
      activeColor: 'red',
      hands: {
        p1: [{ id: 'r7', color: 'red', value: '7' }],
        p2: [{ id: 'w-b', color: 'wild', value: 'wild' }],
      },
    };
    const matchEnd = playUnoCard(round2Ready, 'p1', 'r7').state;
    expect(matchEnd.phase).toBe('finished');
    expect(matchEnd.winnerId).toBe('p1');
    expect(matchEnd.players.find((p) => p.id === 'p1')?.score).toBe(114);
  });

  it('menyembunyikan kartu tangan lawan saat state disanitasi dan Bot AI selalu memilih langkah legal', () => {
    let state = createWaitingUnoState('MODE-BOT', 'p1', 'Raka');
    state = addUnoBot(state).state;
    state = startUnoGame(state, () => 0.3).state;

    const sanitized = sanitizeUnoState(state, 'p1');
    expect(sanitized.myHand).toEqual(state.hands.p1);
    expect('hands' in sanitized).toBe(false);
    expect('drawPile' in sanitized).toBe(false);

    // Bot AI pada situasi stack +2
    const botId = state.players[1].id;
    const stackState: UnoHostState = {
      ...state,
      currentTurnIndex: 1,
      discardPile: [{ id: 'd2', color: 'red', value: 'draw2' }],
      activeColor: 'red',
      pendingDrawCount: 2,
      pendingDrawType: 'draw2',
      hands: {
        ...state.hands,
        [botId]: [
          { id: 'r1', color: 'red', value: '1' },
          { id: 'b-d2', color: 'blue', value: 'draw2' },
        ],
      },
    };
    const botMove = chooseUnoBotMove(stackState, botId, () => 0.1);
    expect(botMove).toEqual({
      type: 'PLAY_CARD',
      cardId: 'b-d2',
      chosenColor: undefined,
      callUnoFirst: true,
    });
  });
});
