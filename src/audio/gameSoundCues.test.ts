import { describe, expect, it } from 'vitest';
import { createInitialHostState, sanitizeStateForPlayer } from '../game/rules';
import { createInitialDominoHostState, sanitizeDominoStateForPlayer } from '../games/domino/rules';
import { createInitialGWHostState, sanitizeGWStateForPlayer } from '../games/guessWho/rules';
import type { SanitizedGameState } from '../types/game';
import type { DominoSanitizedState } from '../games/domino/types';
import type { GWSanitizedState } from '../games/guessWho/types';
import { addUnoPlayer, createWaitingUnoState, sanitizeUnoState, startUnoGame } from '../games/uno/rules';
import type { UnoSanitizedState } from '../games/uno/types';
import {
  addMonopolyPlayer,
  createWaitingMonopolyState,
  sanitizeMonopolyState,
  startMonopolyGame,
} from '../games/monopoly/rules';
import type { MonopolySanitizedState } from '../games/monopoly/types';
import {
  getDominoCues,
  getGuessCues,
  getMonopolyCues,
  getSequenceCues,
  getUnoCues,
} from './gameSoundCues';

describe('game sounds from confirmed state', () => {
  it('plays a Sequence chip once, including the move that wins the game', () => {
    const host = createInitialHostState('SEQ-1000', { id: 'me', name: 'Me' });
    const before: SanitizedGameState = { ...sanitizeStateForPlayer(host, 'me'), phase: 'playing' };
    const after: SanitizedGameState = {
      ...before, phase: 'finished', winnerTeam: 'blue',
      lastMove: { timestamp: 12, playerId: 'me', playerName: 'Me', team: 'blue', action: 'place' },
    };
    expect(getSequenceCues(before, after)).toEqual(['chip', 'win']);
    expect(getSequenceCues(after, { ...after, lastMove: { ...after.lastMove! } })).toEqual([]);
    expect(getSequenceCues(null, after)).toEqual([]);
  });

  it('plays sequence_ally when own team forms a 5-in-a-row Sequence and sequence_enemy when opponent does', () => {
    const host = createInitialHostState('SEQ-1001', { id: 'me', name: 'Me' });
    const base: SanitizedGameState = {
      ...sanitizeStateForPlayer(host, 'me'),
      phase: 'playing',
      players: [
        { id: 'me', name: 'Me', team: 'blue', isHost: true, connected: true, cardCount: 7 },
        { id: 'opp', name: 'Lawan', team: 'green', isHost: false, connected: true, cardCount: 7 },
      ],
    };

    const allySeq = {
      id: 'seq-ally-1',
      team: 'blue' as const,
      cells: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }, { row: 0, col: 3 }, { row: 0, col: 4 }],
      direction: 'H' as const,
      lineKey: 'H:0',
    };
    const afterAlly: SanitizedGameState = {
      ...base,
      sequences: [allySeq],
      lastMove: { timestamp: 20, playerId: 'me', playerName: 'Me', team: 'blue', action: 'place' },
    };
    expect(getSequenceCues(base, afterAlly)).toEqual(['chip', 'sequence_ally']);

    const enemySeq = {
      id: 'seq-enemy-1',
      team: 'green' as const,
      cells: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }],
      direction: 'H' as const,
      lineKey: 'H:2',
    };
    const afterEnemy: SanitizedGameState = {
      ...afterAlly,
      sequences: [allySeq, enemySeq],
      lastMove: { timestamp: 25, playerId: 'opp', playerName: 'Lawan', team: 'green', action: 'place' },
    };
    expect(getSequenceCues(afterAlly, afterEnemy)).toEqual(['chip', 'sequence_enemy']);
  });

  it('distinguishes repeated Domino draws from a duplicate network update', () => {
    const host = createInitialDominoHostState('DOM-1000', 'me', 'Me', 'solo', 100);
    const draw: DominoSanitizedState = {
      ...sanitizeDominoStateForPlayer(host, 'me'), phase: 'playing',
      boneyardCount: 5, lastMove: { action: 'draw', playerId: 'other', playerName: 'Other' },
    };
    expect(getDominoCues(draw, { ...draw, boneyardCount: 4 })).toEqual(['draw']);
    expect(getDominoCues(draw, { ...draw })).toEqual([]);
  });

  it('sounds the Guess What question and answer separately', () => {
    const host = createInitialGWHostState('GW-1000', { id: 'me', name: 'Me' }, true);
    const before: GWSanitizedState = { ...sanitizeGWStateForPlayer(host, 'me'), phase: 'playing' };
    const question: GWSanitizedState = {
      ...before, turnStage: 'answering',
      activeQuestion: { askedByPlayerId: 'other', text: 'Berkacamata?', answer: null },
    };
    const answered: GWSanitizedState = {
      ...question, turnStage: 'eliminating', activeQuestion: { ...question.activeQuestion!, answer: 'no' },
    };
    expect(getGuessCues(before, question)).toEqual(['question']);
    expect(getGuessCues(question, answered)).toEqual(['no']);
    expect(getGuessCues(answered, { ...answered })).toEqual([]);
    expect(getGuessCues(answered, { ...answered, myFlippedIds: ['closed'] })).toEqual(['card']);
  });

  it('plays distinct UNO cues for card play, UNO call, catch penalty, and winning', () => {
    const waiting = addUnoPlayer(createWaitingUnoState('UNO-1', 'me', 'Me'), 'opp', 'Lawan').state;
    const host = startUnoGame(waiting).state;
    const base: UnoSanitizedState = {
      ...sanitizeUnoState(host, 'me'),
      phase: 'playing',
      lastActionSeq: 1,
      lastAction: { seq: 1, type: 'start', playerId: 'me', playerName: 'Me', text: 'Mulai' },
    };

    expect(getUnoCues(null, base)).toEqual(['start']);

    const playedUno: UnoSanitizedState = {
      ...base,
      lastActionSeq: 2,
      lastAction: { seq: 2, type: 'play_uno', playerId: 'me', playerName: 'Me', text: 'UNO!' },
    };
    expect(getUnoCues(base, playedUno)).toEqual(['card', 'uno_call']);

    const caught: UnoSanitizedState = {
      ...playedUno,
      lastActionSeq: 3,
      lastAction: { seq: 3, type: 'catch_uno', playerId: 'opp', playerName: 'Lawan', text: 'Tangkap!' },
    };
    expect(getUnoCues(playedUno, caught)).toEqual(['uno_penalty']);

    const won: UnoSanitizedState = {
      ...caught,
      phase: 'finished',
      winnerId: 'me',
      lastActionSeq: 4,
      lastAction: { seq: 4, type: 'round_win', playerId: 'me', playerName: 'Me', text: 'Menang!' },
    };
    expect(getUnoCues(caught, won)).toEqual(['card', 'win']);
  });

  it('plays Monopoly cues for dice roll, cash transaction, jail penalty, and win', () => {
    const waiting = addMonopolyPlayer(
      createWaitingMonopolyState('MNP-1', 'me', 'Me'),
      'opp',
      'Lawan',
    ).state;
    const host = startMonopolyGame(waiting).state;
    const base: MonopolySanitizedState = sanitizeMonopolyState(host, 'me');

    expect(getMonopolyCues(null, base)).toEqual(['start']);

    const afterRoll: MonopolySanitizedState = {
      ...base,
      lastActionSeq: base.lastActionSeq + 1,
      logs: [...base.logs, { seq: base.lastActionSeq + 1, type: 'roll', text: 'Lempar dadu' }],
    };
    expect(getMonopolyCues(base, afterRoll)).toEqual(['dice']);

    const afterBuy: MonopolySanitizedState = {
      ...afterRoll,
      lastActionSeq: afterRoll.lastActionSeq + 1,
      logs: [...afterRoll.logs, { seq: afterRoll.lastActionSeq + 1, type: 'buy', text: 'Beli' }],
    };
    expect(getMonopolyCues(afterRoll, afterBuy)).toEqual(['cash']);

    const afterWin: MonopolySanitizedState = {
      ...afterBuy,
      phase: 'finished',
      winnerId: 'me',
      lastActionSeq: afterBuy.lastActionSeq + 1,
      logs: [...afterBuy.logs, { seq: afterBuy.lastActionSeq + 1, type: 'bankrupt', text: 'Bangkrut' }],
    };
    expect(getMonopolyCues(afterBuy, afterWin)).toEqual(['jail', 'win']);
  });
});
