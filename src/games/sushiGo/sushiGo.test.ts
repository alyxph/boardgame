import { describe, expect, it } from 'vitest';
import { createSushiDeck, dealHands, SUSHI_DECK_SIZE } from './deck';
import { finishReveal, pickCards, revealPicks, sanitizeState } from './gameEngine';
import { calculateMakiScores, calculatePuddingScores, scoreCardCategories } from './scoring';
import type { PlayedCard, SushiGameState, SushiPlayerState } from './types';

function player(id: string, cards: PlayedCard[] = []): SushiPlayerState {
  return { id, name: id, isBot: false, connected: true, hand: [], tableau: cards, pendingPick: null, totalScore: 0, roundScores: [] };
}

describe('dek Sushi Go', () => {
  it('berisi tepat 108 kartu dengan komposisi resmi', () => {
    const deck = createSushiDeck();
    expect(deck).toHaveLength(SUSHI_DECK_SIZE);
    const count = (type: PlayedCard['type']) => deck.filter((card) => card.type === type).length;
    expect(count('tempura')).toBe(14);
    expect(count('sashimi')).toBe(14);
    expect(count('dumpling')).toBe(14);
    expect(count('maki1')).toBe(6);
    expect(count('maki2')).toBe(12);
    expect(count('maki3')).toBe(8);
    expect(count('nigiriSalmon')).toBe(10);
    expect(count('nigiriSquid')).toBe(5);
    expect(count('nigiriEgg')).toBe(5);
    expect(count('pudding')).toBe(10);
    expect(count('wasabi')).toBe(6);
    expect(count('chopsticks')).toBe(4);
  });

  it('membagikan jumlah kartu sesuai jumlah pemain', () => {
    expect(dealHands(createSushiDeck(), 2).hands.every((hand) => hand.length === 10)).toBe(true);
    expect(dealHands(createSushiDeck(), 5).hands.every((hand) => hand.length === 7)).toBe(true);
  });
});

describe('scoring', () => {
  it('menghitung set, dumpling, dan Nigiri di Wasabi', () => {
    const cards: PlayedCard[] = [
      { id: 't1', type: 'tempura' }, { id: 't2', type: 'tempura' },
      { id: 's1', type: 'sashimi' }, { id: 's2', type: 'sashimi' }, { id: 's3', type: 'sashimi' },
      { id: 'd1', type: 'dumpling' }, { id: 'd2', type: 'dumpling' }, { id: 'd3', type: 'dumpling' },
      { id: 'n1', type: 'nigiriSquid', wasabiAttached: true },
    ];
    expect(scoreCardCategories(cards)).toEqual({ tempura: 5, sashimi: 10, dumpling: 6, nigiriWasabi: 9 });
  });

  it('membagi seri Maki peringkat pertama dan meniadakan peringkat kedua', () => {
    const scores = calculateMakiScores([
      player('a', [{ id: 'a1', type: 'maki3' }]),
      player('b', [{ id: 'b1', type: 'maki3' }]),
      player('c', [{ id: 'c1', type: 'maki2' }]),
    ]);
    expect(scores).toEqual({ a: 3, b: 3, c: 0 });
  });

  it('tidak memberi penalti Pudding untuk permainan dua pemain', () => {
    const scores = calculatePuddingScores([
      player('a', [{ id: 'p1', type: 'pudding' }]),
      player('b'),
    ]);
    expect(scores).toEqual({ a: 6, b: 0 });
  });
});

describe('engine dan state aman', () => {
  it('memainkan Wasabi sebelum Nigiri dan mengembalikan Chopsticks ke tangan', () => {
    const state: SushiGameState = {
      roomCode: 'MODE-BOT', hostId: 'a', phase: 'picking', round: 1, turn: 2, deck: [], winners: [], recentReveal: {},
      players: [
        { ...player('a', [{ id: 'c', type: 'chopsticks' }]), hand: [{ id: 'w', type: 'wasabi' }, { id: 'n', type: 'nigiriSquid' }], pendingPick: null },
        { ...player('b'), hand: [{ id: 't', type: 'tempura' }], pendingPick: ['t'] },
      ],
    };
    const picked = pickCards(state, 'a', ['n', 'w']);
    const revealed = revealPicks(picked.state).state;
    const a = revealed.players[0];
    expect(a.tableau.some((card) => card.type === 'chopsticks')).toBe(false);
    expect(a.hand).toEqual([{ id: 'c', type: 'chopsticks' }]);
    expect(a.tableau.find((card) => card.id === 'n')?.wasabiAttached).toBe(true);
    expect(finishReveal(revealed).state.phase).toBe('picking');
  });

  it('tidak membocorkan tangan pemain lain', () => {
    const state: SushiGameState = {
      roomCode: 'SGO-1234', hostId: 'a', phase: 'picking', round: 1, turn: 1, deck: [], winners: [], recentReveal: {},
      players: [
        { ...player('a'), hand: [{ id: 'a-card', type: 'tempura' }] },
        { ...player('b'), hand: [{ id: 'secret', type: 'sashimi' }] },
      ],
    };
    const sanitized = sanitizeState(state, 'a');
    expect(sanitized.myHand.map((card) => card.id)).toEqual(['a-card']);
    expect(JSON.stringify(sanitized)).not.toContain('secret');
  });
});
