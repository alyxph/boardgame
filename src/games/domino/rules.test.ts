import { describe, expect, it } from 'vitest';
import { chooseDominoBotAction } from './botAi';
import {
  addDominoBot,
  applyDrawTile,
  applyPassTurn,
  applyPlayTile,
  canStartDominoGame,
  createDominoDeck,
  createInitialDominoHostState,
  fillEmptySeatsWithBots,
  getPlayableSides,
  joinDominoPlayer,
  startDominoMatch,
  startNextDominoRound,
} from './rules';

describe('Domino engine', () => {
  it('membuat deck standar 28 kartu Double-Six unik', () => {
    const deck = createDominoDeck();
    expect(deck).toHaveLength(28);
    const ids = new Set(deck.map((t) => t.id));
    expect(ids.size).toBe(28);
  });

  it('membagikan 7 kartu per pemain dan menyisakan boneyard sesuai jumlah pemain', () => {
    let state2 = createInitialDominoHostState('DOM-1111', 'p1', 'Andi', 'solo', 100);
    state2 = fillEmptySeatsWithBots(state2, 2);
    const res2 = startDominoMatch(state2);
    expect(res2.error).toBeUndefined();
    expect(res2.state.players).toHaveLength(2);
    expect(res2.state.players.every((p) => p.hand.length === 7)).toBe(true);
    expect(res2.state.boneyard).toHaveLength(14);

    let state4 = createInitialDominoHostState('DOM-2222', 'p1', 'Andi', 'solo', 100);
    state4 = fillEmptySeatsWithBots(state4, 4);
    const res4 = startDominoMatch(state4);
    expect(res4.state.players).toHaveLength(4);
    expect(res4.state.boneyard).toHaveLength(0);
  });

  it('mengatur kursi Tim 2 vs 2 selang-seling (Biru vs Hijau berhadapan)', () => {
    let state = createInitialDominoHostState('DOM-3333', 'p1', 'Host', 'team2v2', 100);
    expect(canStartDominoGame(state).ok).toBe(false);

    state = joinDominoPlayer(state, 'p2', 'Budi').state;
    state = addDominoBot(state).state;
    state = addDominoBot(state).state;
    expect(canStartDominoGame(state).ok).toBe(true);

    const started = startDominoMatch(state).state;
    expect(started.players.map((p) => p.team)).toEqual(['blue', 'green', 'blue', 'green']);
  });

  it('menangani penempatan kiri/kanan, orientasi ujung, ambil kartu, dan skor kemenangan', () => {
    const base = createInitialDominoHostState('DOM-4444', 'p1', 'P1', 'solo', 10);
    const joined = joinDominoPlayer(base, 'p2', 'P2').state;
    const playingState = {
      ...joined,
      phase: 'playing' as const,
      roundNumber: 1,
      currentTurnPlayerId: 'p1',
      boneyard: [{ id: '4-6', a: 4, b: 6 }],
      players: [
        { ...joined.players[0], hand: [{ id: '3-5', a: 3, b: 5 }, { id: '2-3', a: 2, b: 3 }], handCount: 2 },
        { ...joined.players[1], hand: [{ id: '5-6', a: 5, b: 6 }], handCount: 1 },
      ],
    };

    // P1 taruh [3|5] -> ujung kiri 3, kanan 5
    const r1 = applyPlayTile(playingState, 'p1', '3-5', 'left');
    expect(r1.error).toBeUndefined();
    expect(r1.state.leftEnd).toBe(3);
    expect(r1.state.rightEnd).toBe(5);
    expect(r1.state.currentTurnPlayerId).toBe('p2');

    // P2 taruh [5|6] di kanan -> ujung kanan jadi 6, P2 habis kartu -> menang ronde (+5 poin dari [2|3] P1)
    const r2 = applyPlayTile(r1.state, 'p2', '5-6', 'right');
    expect(r2.error).toBeUndefined();
    expect(r2.state.phase).toBe('round_over');
    expect(r2.state.lastRoundSummary?.reason).toBe('domino');
    expect(r2.state.lastRoundSummary?.pointsAwarded).toBe(5);
    expect(r2.state.players.find((p) => p.id === 'p2')?.score).toBe(5);

    // Cek ambil kartu saat tidak ada yang cocok
    const drawCase = {
      ...playingState,
      board: [{ tile: { id: '0-0', a: 0, b: 0 }, leftVal: 0, rightVal: 0, isDouble: true, playedByPlayerId: 'p2' }],
      leftEnd: 0,
      rightEnd: 0,
    };
    const drawn = applyDrawTile(drawCase, 'p1');
    expect(drawn.error).toBeUndefined();
    expect(drawn.state.players[0].hand).toHaveLength(3);
    expect(drawn.state.boneyard).toHaveLength(0);
    expect(drawn.state.currentTurnPlayerId).toBe('p1');
  });

  it('menyelesaikan deadlock Tim 2 vs 2 dan menentukan pemenang saat mencapai target skor', () => {
    let state = createInitialDominoHostState('DOM-5555', 'b1', 'B1', 'team2v2', 10);
    state = joinDominoPlayer(state, 'g1', 'G1').state;
    state = joinDominoPlayer(state, 'b2', 'B2').state;
    state = joinDominoPlayer(state, 'g2', 'G2').state;
    const started = startDominoMatch(state).state;

    // Paksa situasi deadlock: boneyard kosong dan semua pass
    const forced = {
      ...started,
      board: [{ tile: { id: '6-6', a: 6, b: 6 }, leftVal: 6, rightVal: 6, isDouble: true, playedByPlayerId: 'b1' }],
      leftEnd: 6,
      rightEnd: 6,
      boneyard: [],
      currentTurnPlayerId: 'b1',
      players: [
        { ...started.players[0], hand: [{ id: '0-1', a: 0, b: 1 }], handCount: 1 }, // blue: 1
        { ...started.players[1], hand: [{ id: '2-3', a: 2, b: 3 }], handCount: 1 }, // green: 5
        { ...started.players[2], hand: [{ id: '1-1', a: 1, b: 1 }], handCount: 1 }, // blue: 2 -> total blue 3
        { ...started.players[3], hand: [{ id: '4-4', a: 4, b: 4 }], handCount: 1 }, // green: 8 -> total green 13
      ],
    };

    const p1 = applyPassTurn(forced, 'b1').state;
    const p2 = applyPassTurn(p1, 'g1').state;
    const p3 = applyPassTurn(p2, 'b2').state;
    const p4 = applyPassTurn(p3, 'g2').state;

    expect(p4.lastRoundSummary?.reason).toBe('deadlock');
    expect(p4.lastRoundSummary?.winnerTeam).toBe('blue');
    expect(p4.teamScores.blue).toBe(13);
    expect(p4.phase).toBe('finished');
    expect(p4.winnerTeam).toBe('blue');
  });

  it('memulai ronde berikutnya setelah round_over dan Bot memilih langkah sah', () => {
    let state = createInitialDominoHostState('DOM-6666', 'p1', 'Host', 'solo', 100);
    state = fillEmptySeatsWithBots(state, 3);
    const started = startDominoMatch(state).state;

    const currentId = started.currentTurnPlayerId!;
    const botOrPlayer = started.players.find((p) => p.id === currentId)!;
    const action = chooseDominoBotAction(started, botOrPlayer.id);
    expect(['play', 'draw', 'pass']).toContain(action.type);
    if (action.type === 'play') {
      const tile = botOrPlayer.hand.find((t) => t.id === action.tileId)!;
      expect(getPlayableSides(tile, started.leftEnd, started.rightEnd)).toContain(action.side);
    }

    const roundOverState = {
      ...started,
      phase: 'round_over' as const,
      lastRoundSummary: {
        roundNumber: 1,
        reason: 'domino' as const,
        winnerPlayerId: 'p1',
        winnerTeam: null,
        pointsAwarded: 15,
        isDraw: false,
        playerPips: {},
        revealedHands: {},
      },
    };
    const nextRound = startNextDominoRound(roundOverState);
    expect(nextRound.error).toBeUndefined();
    expect(nextRound.state.roundNumber).toBe(2);
    expect(nextRound.state.phase).toBe('playing');
  });
});
