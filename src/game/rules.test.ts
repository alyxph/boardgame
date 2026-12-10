import { describe, expect, it } from 'vitest';
import { createInitialBoard, SEQUENCE_BOARD_LAYOUT } from './boardLayout';
import { createDoubleDeck, isOneEyedJack, isTwoEyedJack } from './deck';
import {
  addBotPlayer,
  addOrReconnectPlayer,
  autoBalanceTeams,
  createInitialHostState,
  exchangeDeadCard,
  getCardsPerPlayer,
  getValidTargets,
  isDeadCard,
  playCard,
  removeBotPlayer,
  sanitizeStateForPlayer,
  setTeamCount,
  setWinMode,
  startGame,
} from './rules';
import { chooseBotAction } from './botAi';
import {
  applySequenceLocksToBoard,
  detectSequencesAfterPlacement,
} from './sequenceDetector';
import type { BoardCell, Card, HostGameState, TeamColor } from '../types/game';

function makeCard(code: Card['code'], copy = 0): Card {
  const suit = code.slice(-1) as Card['suit'];
  const rank = code.slice(0, -1) as Card['rank'];
  return { id: `${code}-${copy}`, rank, suit, code };
}

function createPlayingTwoPlayerState(): HostGameState {
  let state = createInitialHostState('SEQ-1234', { id: 'p1', name: 'Andi' });
  state = addOrReconnectPlayer(state, 'p2', 'Budi').state;
  const started = startGame(state, () => 0.42);
  if (started.error) throw new Error(started.error);
  return started.state;
}

describe('Papan 10x10 dan Dek 104 Kartu', () => {
  it('memiliki tepat 4 sudut FREE dan 48 kartu non-Jack masing-masing muncul tepat 2 kali', () => {
    expect(SEQUENCE_BOARD_LAYOUT.length).toBe(10);
    const counts = new Map<string, number>();
    let freeCount = 0;

    SEQUENCE_BOARD_LAYOUT.forEach((row, r) => {
      expect(row.length).toBe(10);
      row.forEach((cell, c) => {
        if (cell === 'FREE') {
          freeCount++;
          const isCorner = (r === 0 || r === 9) && (c === 0 || c === 9);
          expect(isCorner).toBe(true);
        } else {
          expect(cell.startsWith('J')).toBe(false);
          counts.set(cell, (counts.get(cell) ?? 0) + 1);
        }
      });
    });

    expect(freeCount).toBe(4);
    expect(counts.size).toBe(48);
    for (const [card, count] of counts.entries()) {
      expect(count, `Kartu ${card} harus muncul tepat 2 kali`).toBe(2);
    }
  });

  it('membuat dek 104 kartu dengan 4 Two-Eyed Jack dan 4 One-Eyed Jack', () => {
    const deck = createDoubleDeck();
    expect(deck.length).toBe(104);
    expect(deck.filter(isTwoEyedJack).length).toBe(4);
    expect(deck.filter(isOneEyedJack).length).toBe(4);
  });
});

describe('Konfigurasi Pemain, Tim, Jumlah Kartu, dan Giliran Selang-Seling', () => {
  it('mengembalikan jumlah kartu per pemain sesuai aturan resmi', () => {
    expect(getCardsPerPlayer(2)).toBe(7);
    expect(getCardsPerPlayer(3)).toBe(6);
    expect(getCardsPerPlayer(4)).toBe(6);
    expect(getCardsPerPlayer(6)).toBe(5);
    expect(getCardsPerPlayer(8)).toBe(4);
    expect(getCardsPerPlayer(9)).toBe(4);
    expect(getCardsPerPlayer(10)).toBe(3);
    expect(getCardsPerPlayer(12)).toBe(3);
  });

  it('menyusun giliran tim secara selang-seling untuk 2 tim (4 pemain) dan 3 tim (6 pemain)', () => {
    let s4 = createInitialHostState('SEQ-1001', { id: 'p1', name: 'P1' });
    s4 = addOrReconnectPlayer(s4, 'p2', 'P2').state;
    s4 = addOrReconnectPlayer(s4, 'p3', 'P3').state;
    s4 = addOrReconnectPlayer(s4, 'p4', 'P4').state;
    const res4 = startGame(s4);
    expect(res4.error).toBeUndefined();
    expect(res4.state.targetSequences).toBe(2);
    expect(res4.state.players.map((p) => p.team)).toEqual([
      'blue',
      'green',
      'blue',
      'green',
    ]);
    expect(res4.state.hands['p1'].length).toBe(6);

    let s6 = createInitialHostState('SEQ-1002', { id: 'p1', name: 'P1' });
    for (let i = 2; i <= 6; i++) {
      s6 = addOrReconnectPlayer(s6, `p${i}`, `P${i}`).state;
    }
    s6 = setTeamCount(s6, 3).state;
    s6 = autoBalanceTeams(s6);
    const res6 = startGame(s6);
    expect(res6.error).toBeUndefined();
    expect(res6.state.targetSequences).toBe(1);
    expect(res6.state.players.map((p) => p.team)).toEqual([
      'blue',
      'green',
      'red',
      'blue',
      'green',
      'red',
    ]);
    expect(res6.state.hands['p1'].length).toBe(5);
  });

  it('mensanitasi state agar pemain hanya melihat kartu tangannya sendiri', () => {
    const state = createPlayingTwoPlayerState();
    const sanitizedP1 = sanitizeStateForPlayer(state, 'p1');
    const sanitizedP2 = sanitizeStateForPlayer(state, 'p2');

    expect(sanitizedP1.myHand).toEqual(state.hands['p1']);
    expect(sanitizedP2.myHand).toEqual(state.hands['p2']);
    expect(sanitizedP1.myHand).not.toEqual(sanitizedP2.myHand);
    expect('deck' in sanitizedP1).toBe(false);
    expect('hands' in sanitizedP1).toBe(false);
  });
});

describe('Aturan Kartu Jack & Dead Card & Reshuffle Dek', () => {
  it('Two-Eyed Jack (JD/JC) bisa ditaruh di kotak kosong mana saja kecuali sudut FREE', () => {
    const state = createPlayingTwoPlayerState();
    const jd = makeCard('JD', 0);
    const targets = getValidTargets(state.board, jd, 'blue');
    expect(targets.length).toBe(96);
    expect(targets.some((t) => t.row === 0 && t.col === 0)).toBe(false);
  });

  it('One-Eyed Jack (JS/JH) hanya bisa mencabut chip lawan yang tidak terkunci', () => {
    let state = createPlayingTwoPlayerState();
    const js = makeCard('JS', 0);
    state.hands['p1'] = [js, ...state.hands['p1'].slice(1)];

    // Pasang 1 chip lawan bebas, 1 chip lawan terkunci, 1 chip sendiri
    state.board[1][1].chip = 'green';
    state.board[1][2].chip = 'green';
    state.board[1][2].locked = true;
    state.board[1][3].chip = 'blue';

    const targets = getValidTargets(state.board, js, 'blue');
    expect(targets).toEqual([{ row: 1, col: 1 }]);

    // Mencoba cabut chip terkunci harus ditolak
    const failLocked = playCard(state, 'p1', js.id, 1, 2);
    expect(failLocked.error).toBeDefined();

    // Cabut chip lawan bebas berhasil dan langsung ganti giliran (tidak bisa taruh chip di giliran sama)
    const ok = playCard(state, 'p1', js.id, 1, 1);
    expect(ok.error).toBeUndefined();
    expect(ok.state.board[1][1].chip).toBeNull();
    expect(ok.state.currentTurnIndex).toBe(1);
  });

  it('Dead Card dapat ditukar maksimal 1 kali per giliran sebelum langkah utama', () => {
    let state = createPlayingTwoPlayerState();
    const card2S = makeCard('2S', 0);
    const card3S = makeCard('3S', 0);
    state.hands['p1'] = [card2S, card3S];

    // Isi kedua kotak 2S: (0,1) dan (8,6) serta kedua kotak 3S: (0,2) dan (8,5)
    state.board[0][1].chip = 'green';
    state.board[8][6].chip = 'blue';
    state.board[0][2].chip = 'green';
    state.board[8][5].chip = 'blue';

    expect(isDeadCard(state.board, card2S)).toBe(true);
    expect(isDeadCard(state.board, makeCard('JD', 0))).toBe(false);

    const firstExchange = exchangeDeadCard(state, 'p1', card2S.id);
    expect(firstExchange.error).toBeUndefined();
    expect(firstExchange.state.currentTurnIndex).toBe(0); // Masih giliran p1
    expect(firstExchange.state.hasExchangedDeadCardThisTurn).toBe(true);
    expect(firstExchange.state.hands['p1'].length).toBe(2);

    // Tukar Dead Card kedua kali di giliran yang sama harus ditolak
    const secondExchange = exchangeDeadCard(firstExchange.state, 'p1', card3S.id);
    expect(secondExchange.error).toBeDefined();
  });

  it('mengocok ulang tumpukan buangan saat dek habis', () => {
    let state = createPlayingTwoPlayerState();
    const card2S = makeCard('2S', 0);
    const discarded = [makeCard('4S', 0), makeCard('5S', 0)];
    state.hands['p1'] = [card2S];
    state.deck = [];
    state.discardPile = discarded;

    const played = playCard(state, 'p1', card2S.id, 0, 1);
    expect(played.error).toBeUndefined();
    // 2 kartu buangan lama + 1 kartu 2S yang baru dibuang = 3 dikocok -> 1 ditarik -> sisa 2 di dek
    expect(played.state.hands['p1'].length).toBe(1);
    expect(played.state.deck.length).toBe(2);
    expect(played.state.discardPile.length).toBe(0);
  });
});

describe('Deteksi Sequence Resmi (Corner FREE, Overlap Maks 1, Deret 6-9 vs 10)', () => {
  function placeChips(board: BoardCell[][], coords: [number, number][], team: TeamColor) {
    for (const [r, c] of coords) {
      board[r][c].chip = team;
    }
  }

  it('menghitung 4 chip + 1 sudut FREE sebagai 1 Sequence dan mengunci 4 chip tersebut', () => {
    const board = createInitialBoard();
    placeChips(board, [[0, 1], [0, 2], [0, 3], [0, 4]], 'blue');
    const res = detectSequencesAfterPlacement(board, [], 'blue', 0, 4, 2);
    expect(res.sequences.length).toBe(1);
    const lockedBoard = applySequenceLocksToBoard(board, res.sequences);
    expect(lockedBoard[0][0].locked).toBe(false); // FREE sudut
    expect(lockedBoard[0][1].locked).toBe(true);
    expect(lockedBoard[0][4].locked).toBe(true);
  });

  it('deret lurus 6, 7, 8, dan 9 chip tetap dihitung 1 Sequence; deret 10 chip penuh dihitung 2 Sequence', () => {
    const board = createInitialBoard();
    // 5 chip awal -> 1 Sequence
    placeChips(board, [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]], 'blue');
    let seqs = detectSequencesAfterPlacement(board, [], 'blue', 2, 4, 2).sequences;
    expect(seqs.length).toBe(1);

    // Tambah chip ke-6, 7, 8, 9 pada baris yang sama -> harus tetap 1 Sequence!
    for (const col of [5, 6, 7, 8]) {
      board[2][col].chip = 'blue';
      seqs = detectSequencesAfterPlacement(board, seqs, 'blue', 2, col, 2).sequences;
      expect(seqs.length, `Deret ${col + 1} chip harus tetap 1 Sequence`).toBe(1);
    }

    // Tambah chip ke-10 (kolom 9) -> deret lurus 10 chip penuh = 2 Sequence!
    board[2][9].chip = 'blue';
    seqs = detectSequencesAfterPlacement(board, seqs, 'blue', 2, 9, 2).sequences;
    expect(seqs.length).toBe(2);
  });

  it('deret 10 chip penuh tetap dihitung 2 Sequence meskipun Sequence pertama terkunci di tengah (kolom 2..6)', () => {
    const board = createInitialBoard();
    placeChips(board, [[3, 2], [3, 3], [3, 4], [3, 5], [3, 6]], 'green');
    let seqs = detectSequencesAfterPlacement(board, [], 'green', 3, 4, 2).sequences;
    expect(seqs.length).toBe(1);

    // Lengkapi kolom 0, 1, 7, 8 -> 9 chip, masih 1 Sequence
    for (const col of [0, 1, 7, 8]) {
      board[3][col].chip = 'green';
      seqs = detectSequencesAfterPlacement(board, seqs, 'green', 3, col, 2).sequences;
      expect(seqs.length).toBe(1);
    }

    // Lengkapi kolom 9 -> 10 chip penuh -> 2 Sequence!
    board[3][9].chip = 'green';
    seqs = detectSequencesAfterPlacement(board, seqs, 'green', 3, 9, 2).sequences;
    expect(seqs.length).toBe(2);
  });

  it('mengizinkan maksimal 1 chip dipakai ulang saat membentuk Sequence kedua yang berpotongan', () => {
    const board = createInitialBoard();
    // Sequence 1 horizontal: (4,2)..(4,6)
    placeChips(board, [[4, 2], [4, 3], [4, 4], [4, 5], [4, 6]], 'blue');
    let seqs = detectSequencesAfterPlacement(board, [], 'blue', 4, 4, 2).sequences;
    expect(seqs.length).toBe(1);

    // Sequence 2 vertikal berbagi tepat 1 chip (4,4): (2,4),(3,4),(4,4),(5,4),(6,4)
    placeChips(board, [[2, 4], [3, 4], [5, 4], [6, 4]], 'blue');
    seqs = detectSequencesAfterPlacement(board, seqs, 'blue', 6, 4, 2).sequences;
    expect(seqs.length).toBe(2);
  });

  it('mendeteksi 2 Sequence sekaligus dalam 1 langkah (persilangan) dan memenangkan permainan', () => {
    let state = createPlayingTwoPlayerState();
    const jd = makeCard('JD', 0);
    state.hands['p1'] = [jd];

    // Siapkan hampir-Sequence horizontal dan vertikal yang bertemu di (5,5)
    for (const [r, c] of [
      [5, 3],
      [5, 4],
      [5, 6],
      [5, 7],
      [3, 5],
      [4, 5],
      [6, 5],
      [7, 5],
    ] as [number, number][]) {
      state.board[r][c].chip = 'blue';
    }

    const res = playCard(state, 'p1', jd.id, 5, 5);
    expect(res.error).toBeUndefined();
    expect(res.state.sequences.length).toBe(2);
    expect(res.state.phase).toBe('finished');
    expect(res.state.winnerTeam).toBe('blue');
  });
});

describe('Bot AI di Lobby & Pengambilan Keputusan', () => {
  it('mengizinkan 2 lawan 2 dengan 3 Bot AI dan menolak bot ke-4', () => {
    let state = createInitialHostState('SEQ-9999', { id: 'host', name: 'Host' });

    const b1 = addBotPlayer(state);
    expect(b1.error).toBeUndefined();
    expect(b1.state.players.length).toBe(2);
    expect(b1.state.teamCount).toBe(2);
    expect(b1.state.players[1].isBot).toBe(true);

    const b2 = addBotPlayer(b1.state);
    expect(b2.error).toBeUndefined();
    expect(b2.state.players.length).toBe(3);
    expect(b2.state.teamCount).toBe(3);

    const b3 = addBotPlayer(b2.state);
    expect(b3.error).toBeUndefined();
    expect(b3.state.players.length).toBe(4);
    expect(b3.state.teamCount).toBe(2);
    expect(
      ['blue', 'green'].map((team) =>
        b3.state.players.filter((player) => player.team === team).length,
      ),
    ).toEqual([2, 2]);
    expect(startGame(b3.state, () => 0.33).error).toBeUndefined();

    const b4 = addBotPlayer(b3.state);
    expect(b4.error).toBeDefined();

    // Hapus bot ketiga -> tim kembali seimbang untuk 3 pemain.
    const removedThird = removeBotPlayer(b3.state, 'bot-3');
    expect(removedThird.error).toBeUndefined();
    expect(removedThird.state.teamCount).toBe(3);
    expect(
      ['blue', 'green', 'red'].map((team) =>
        removedThird.state.players.filter((player) => player.team === team).length,
      ),
    ).toEqual([1, 1, 1]);

    // Hapus bot kedua -> kembali ke 2 pemain & 2 tim.
    const removed = removeBotPlayer(b2.state, 'bot-2');
    expect(removed.error).toBeUndefined();
    expect(removed.state.players.length).toBe(2);
    expect(removed.state.teamCount).toBe(2);
  });

  it('Bot AI memprioritaskan menukar Dead Card dan mengambil langkah yang langsung membentuk Sequence', () => {
    let state = createInitialHostState('SEQ-8888', { id: 'host', name: 'Host' });
    state = addBotPlayer(state).state;
    state = startGame(state, () => 0.33).state;

    // Set giliran ke bot-1 (tim green)
    state.currentTurnIndex = 1;

    // 1. Uji Dead Card exchange
    const dead2S = makeCard('2S', 0);
    state.hands['bot-1'] = [dead2S, makeCard('4S', 0)];
    state.board[0][1].chip = 'blue';
    state.board[8][6].chip = 'green';

    const deadDecision = chooseBotAction(state, 'bot-1', () => 0);
    expect(deadDecision).toEqual({ type: 'EXCHANGE_DEAD_CARD', cardId: dead2S.id });

    // 2. Uji langkah menyelesaikan Sequence (0,0 FREE + 0,1..0,3 green -> 0,4 adalah 5S)
    state.hasExchangedDeadCardThisTurn = true;
    state.board[0][1].chip = 'green';
    state.board[0][2].chip = 'green';
    state.board[0][3].chip = 'green';
    state.board[0][4].chip = null;
    const card5S = makeCard('5S', 0);
    state.hands['bot-1'] = [makeCard('7C', 0), card5S];

    const winDecision = chooseBotAction(state, 'bot-1', () => 0);
    expect(winDecision).toEqual({
      type: 'PLAY_CARD',
      cardId: card5S.id,
      row: 0,
      col: 4,
    });
  });
});

describe('Mode Menang Sampai Habis', () => {
  it('menyimpan winMode exhaust lewat setWinMode dan terus bermain melewati 2 dan 3 Sequence', () => {
    let wait = createInitialHostState('SEQ-5555', { id: 'p1', name: 'Andi' });
    wait = addOrReconnectPlayer(wait, 'p2', 'Budi').state;
    const modeRes = setWinMode(wait, 'exhaust');
    expect(modeRes.error).toBeUndefined();
    expect(modeRes.state.winMode).toBe('exhaust');

    let state = startGame(modeRes.state, () => 0.25).state;
    expect(state.winMode).toBe('exhaust');

    // Siapkan persilangan untuk p1 yang langsung membentuk 2 Sequence sekaligus di (5,5)
    for (const [r, c] of [
      [5, 3],
      [5, 4],
      [5, 6],
      [5, 7],
      [3, 5],
      [4, 5],
      [6, 5],
      [7, 5],
    ] as [number, number][]) {
      state.board[r][c].chip = 'blue';
    }
    const jd0 = makeCard('JD', 0);
    state.hands['p1'] = [jd0, ...state.hands['p1'].slice(1)];

    const afterTwo = playCard(state, 'p1', jd0.id, 5, 5);
    expect(afterTwo.error).toBeUndefined();
    expect(afterTwo.state.sequences.length).toBe(2);
    expect(afterTwo.state.phase).toBe('playing');
    expect(afterTwo.state.winnerTeam).toBeNull();

    // Lanjutkan ke giliran p1 untuk membentuk Sequence ke-3 di baris 0 dengan sudut FREE (0,0)
    state = {
      ...afterTwo.state,
      currentTurnIndex: 0,
    };
    state.board[0][1].chip = 'blue';
    state.board[0][2].chip = 'blue';
    state.board[0][3].chip = 'blue';
    const jc0 = makeCard('JC', 0);
    state.hands['p1'] = [jc0, ...state.hands['p1'].slice(1)];

    const afterThree = playCard(state, 'p1', jc0.id, 0, 4);
    expect(afterThree.error).toBeUndefined();
    expect(afterThree.state.sequences.length).toBe(3);
    expect(afterThree.state.phase).toBe('playing');
  });

  it('tidak mengocok ulang dek saat habis di mode Sampai Habis dan menyelesaikan game saat kartu/papan habis', () => {
    let wait = createInitialHostState('SEQ-5556', { id: 'p1', name: 'Andi' });
    wait = addOrReconnectPlayer(wait, 'p2', 'Budi').state;
    wait = setWinMode(wait, 'exhaust').state;
    let state = startGame(wait, () => 0.1).state;

    // Beri 1 Sequence untuk Biru dan skenario dek kosong + p1 memainkan kartu terakhirnya
    state.board[0][1].chip = 'blue';
    state.board[0][2].chip = 'blue';
    state.board[0][3].chip = 'blue';
    state.board[0][4].chip = 'blue';
    state.sequences = [
      {
        id: 'seq-b1',
        team: 'blue',
        direction: 'H',
        lineKey: 'H:0',
        cells: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
          { row: 0, col: 3 },
          { row: 0, col: 4 },
        ],
      },
    ];

    const jd0 = makeCard('JD', 0);
    state.deck = [];
    state.discardPile = [makeCard('4S', 0), makeCard('5S', 0)];
    state.hands['p1'] = [jd0];
    state.hands['p2'] = [];

    const finished = playCard(state, 'p1', jd0.id, 4, 4);
    expect(finished.error).toBeUndefined();
    expect(finished.state.deck.length).toBe(0);
    expect(finished.state.phase).toBe('finished');
    expect(finished.state.finishReason).toBe('cards_exhausted');
    expect(finished.state.winnerTeam).toBe('blue');

    // Jika skor sama (0-0), hasil Seri (winnerTeam === null) saat papan penuh
    let tieState = startGame(wait, () => 0.1).state;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        if ((r === 0 || r === 9) && (c === 0 || c === 9)) continue;
        tieState.board[r][c].chip = (r + Math.floor(c / 2)) % 2 === 0 ? 'blue' : 'green';
      }
    }
    // Kosongkan tepat 1 kotak (1,1) dan isi dengan JD
    tieState.board[1][1].chip = null;
    const jdTie = makeCard('JD', 1);
    tieState.hands['p1'] = [jdTie];
    const tieRes = playCard(tieState, 'p1', jdTie.id, 1, 1);
    expect(tieRes.error).toBeUndefined();
    expect(tieRes.state.phase).toBe('finished');
    expect(tieRes.state.finishReason).toBe('board_full');
    expect(tieRes.state.winnerTeam).toBeNull();
  });
});
