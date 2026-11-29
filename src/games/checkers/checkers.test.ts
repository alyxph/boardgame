import { describe, expect, it } from 'vitest';
import { chooseCheckersBotMove } from './botAI';
import {
  DRAW_QUIET_MOVE_LIMIT,
  applyCheckersStep,
  countPiecesOnBoard,
  createDefaultCheckersSettings,
  createWaitingCheckersState,
  offerCheckersDraw,
  resignCheckersGame,
  respondCheckersDraw,
  restartCheckersRematch,
  setCheckersForcedCapture,
  startCheckersGame,
  updateCheckersSettings,
} from './checkersEngine';
import {
  createInitialBoard,
  getLegalStepsForBoard,
  isDarkSquare,
  sameCoord,
} from './moveGenerator';
import type { BoardGrid, CheckersSettings, CheckersState } from './types';

function emptyBoard(size = 8): BoardGrid {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function makePlayingState(
  board: BoardGrid,
  overrides: Partial<CheckersState> = {},
  settingsOverrides: Partial<CheckersSettings> = {},
): CheckersState {
  const base = createWaitingCheckersState('CHK-1001', 'p1', 'Andi', true);
  const settings: CheckersSettings = {
    ...createDefaultCheckersSettings(),
    ...settingsOverrides,
  };
  return {
    ...base,
    phase: 'playing',
    boardSize: board.length,
    board,
    settings,
    currentTurn: 'black',
    players: [
      { id: 'p1', name: 'Andi', color: 'black', isHost: true, isBot: false, connected: true },
      { id: 'p2', name: 'Bima', color: 'white', isHost: false, isBot: false, connected: true },
    ],
    ...overrides,
  };
}

describe('Checkers & Draughts — Aturan & Engine', () => {
  it('menyusun papan awal 8×8 (12 bidak/sisi) dan 10×10 (20 bidak/sisi) dengan sudut kanan bawah terang', () => {
    const b8 = createInitialBoard('classic');
    expect(b8).toHaveLength(8);
    expect(countPiecesOnBoard(b8)).toEqual({ black: 12, white: 12 });
    expect(isDarkSquare(7, 7)).toBe(false);
    expect(isDarkSquare(0, 0)).toBe(false);

    const b10 = createInitialBoard('international10');
    expect(b10).toHaveLength(10);
    expect(countPiecesOnBoard(b10)).toEqual({ black: 20, white: 20 });
    expect(isDarkSquare(9, 9)).toBe(false);
  });

  it('Checkers Klasik: bidak biasa hanya menangkap ke depan dan wajib makan default Off (bisa dinyalakan On)', () => {
    const board = emptyBoard(8);
    board[3][2] = { id: 'b1', color: 'black', isKing: false };
    // Lawan tepat di belakang kiri-atas (tidak boleh dimakan mundur oleh Man Klasik)
    board[2][1] = { id: 'w-back', color: 'white', isKing: false };
    // Lawan di depan kanan-bawah
    board[4][3] = { id: 'w-front', color: 'white', isKing: false };

    const settings = createDefaultCheckersSettings();
    expect(settings.forcedCapture).toBe(false);

    // Default forcedCapture Off: boleh menangkap ke depan maupun geser biasa maju
    const relaxedSteps = getLegalStepsForBoard(board, 'black', settings, null);
    expect(relaxedSteps.length).toBeGreaterThan(1);
    expect(relaxedSteps.some((s) => s.captured === null)).toBe(true);
    expect(relaxedSteps.some((s) => sameCoord(s.to, { row: 5, col: 4 }))).toBe(true);

    // Jika forcedCapture On, hanya langkah tangkap ke depan yang legal
    const forcedSteps = getLegalStepsForBoard(
      board,
      'black',
      { ...settings, forcedCapture: true },
      null,
    );
    expect(forcedSteps).toHaveLength(1);
    expect(forcedSteps[0].to).toEqual({ row: 5, col: 4 });
    expect(forcedSteps[0].captured).toEqual({ row: 4, col: 3 });

    // Toggle cepat saat permainan aktif
    let playing = makePlayingState(board);
    expect(playing.settings.forcedCapture).toBe(false);
    playing = setCheckersForcedCapture(playing, true);
    expect(playing.settings.forcedCapture).toBe(true);
    // Diabaikan jika sedang multiJump
    playing = {
      ...playing,
      multiJump: {
        piecePos: { row: 3, col: 2 },
        capturedCoords: [{ row: 4, col: 3 }],
        startPos: { row: 1, col: 0 },
      },
    };
    const unchanged = setCheckersForcedCapture(playing, false);
    expect(unchanged.settings.forcedCapture).toBe(true);
  });

  it('Checkers Klasik: mengunci bidak saat lompat berantai dan promosi ke Raja langsung mengakhiri giliran', () => {
    const board = emptyBoard(8);
    // Hitam di (3,2) melompat (4,3) -> (5,4), lalu melompat (6,5) -> (7,6) (promosi ke Raja!)
    board[3][2] = { id: 'b1', color: 'black', isKing: false };
    board[4][3] = { id: 'w1', color: 'white', isKing: false };
    board[6][5] = { id: 'w2', color: 'white', isKing: false };
    // Bidak putih tambahan yang sebetulnya bisa dimakan mundur jika Raja langsung aktif
    board[6][7] = { id: 'w3', color: 'white', isKing: false };

    let state = makePlayingState(board);

    const step1 = applyCheckersStep(state, 'p1', { row: 3, col: 2 }, { row: 5, col: 4 }, 1000);
    expect(step1.error).toBeUndefined();
    expect(step1.state.currentTurn).toBe('black');
    expect(step1.state.multiJump?.piecePos).toEqual({ row: 5, col: 4 });

    const step2 = applyCheckersStep(
      step1.state,
      'p1',
      { row: 5, col: 4 },
      { row: 7, col: 6 },
      1100,
    );
    expect(step2.error).toBeUndefined();
    expect(step2.state.board[7][6]?.isKing).toBe(true);
    // Promosi langsung mengakhiri giliran di Klasik
    expect(step2.state.multiJump).toBeNull();
    expect(step2.state.currentTurn).toBe('white');
    expect(step2.state.history).toHaveLength(1);
    expect(step2.state.history[0].capturedCount).toBe(2);
  });

  it('Draughts Brasil/Internasional: Majority Capture, tangkap mundur, Raja Terbang, dan delayed removal', () => {
    const board = emptyBoard(8);
    // b1 bisa makan 1 ke kanan-bawah (0,5 -> 2,7); b2 (di 4,1) bisa makan 2 berantai -> wajib b2!
    board[0][5] = { id: 'b1', color: 'black', isKing: false };
    board[1][6] = { id: 'w1', color: 'white', isKing: false };

    board[4][1] = { id: 'b2', color: 'black', isKing: false };
    board[5][2] = { id: 'w2', color: 'white', isKing: false };
    board[5][4] = { id: 'w3', color: 'white', isKing: false }; // dimakan mundur setelah (6,3) -> (4,5)

    const draughtsForced: CheckersSettings = {
      ...createDefaultCheckersSettings(),
      variant: 'brazilian8',
      forcedCapture: true,
    };

    const steps = getLegalStepsForBoard(board, 'black', draughtsForced, null);
    // Majority Capture saat Wajib Makan On memaksa b2 (2 tangkapan) sehingga b1 (1 tangkapan) tidak legal
    expect(steps).toHaveLength(1);
    expect(steps[0].from).toEqual({ row: 4, col: 1 });
    expect(steps[0].to).toEqual({ row: 6, col: 3 });

    // Saat Wajib Makan Off (default), jalur 1 tangkapan b1 maupun geser biasa tetap tersedia
    const draughtsFree: CheckersSettings = {
      ...createDefaultCheckersSettings(),
      variant: 'brazilian8',
      forcedCapture: false,
    };
    const freeSteps = getLegalStepsForBoard(board, 'black', draughtsFree, null);
    expect(freeSteps.some((s) => sameCoord(s.from, { row: 0, col: 5 }))).toBe(true);
    expect(freeSteps.some((s) => s.captured === null)).toBe(true);

    // Jalankan langkah pertama Draughts: bidak w2 tetap di papan (delayed removal) sampai rantai selesai
    const state = makePlayingState(board, {}, { variant: 'brazilian8', forcedCapture: true });
    const hop1 = applyCheckersStep(state, 'p1', { row: 4, col: 1 }, { row: 6, col: 3 }, 2000);
    expect(hop1.state.board[5][2]).not.toBeNull();
    expect(hop1.state.multiJump?.piecePos).toEqual({ row: 6, col: 3 });

    // Hop ke-2 mundur ke (4,5) -> rantai selesai, w2 & w3 terangkat
    const hop2 = applyCheckersStep(hop1.state, 'p1', { row: 6, col: 3 }, { row: 4, col: 5 }, 2100);
    expect(hop2.state.board[5][2]).toBeNull();
    expect(hop2.state.board[5][4]).toBeNull();
    expect(hop2.state.currentTurn).toBe('white');
    expect(hop2.state.capturedByColor.black).toBe(2);

    // Uji Raja Terbang jarak jauh di Draughts
    const kingBoard = emptyBoard(8);
    kingBoard[1][0] = { id: 'bk', color: 'black', isKing: true };
    kingBoard[3][2] = { id: 'w-far', color: 'white', isKing: false };
    const kingSteps = getLegalStepsForBoard(kingBoard, 'black', draughtsForced, null);
    // Bisa mendarat di (4,3), (5,4), (6,5), (7,6) setelah melompati (3,2)
    expect(kingSteps.map((s) => s.to)).toEqual([
      { row: 4, col: 3 },
      { row: 5, col: 4 },
      { row: 6, col: 5 },
      { row: 7, col: 6 },
    ]);
  });

  it('Draughts: bidak yang hanya melewati baris promosi di tengah rantai tidak promosi menjadi Raja', () => {
    const board = emptyBoard(8);
    // Putih di (2,1) lompat ke (0,3) melewati baris promosi 0, lalu wajib lompat lagi (1,4) -> (2,5)
    board[2][1] = { id: 'w1', color: 'white', isKing: false };
    board[1][2] = { id: 'b1', color: 'black', isKing: false };
    board[1][4] = { id: 'b2', color: 'black', isKing: false };
    // Bidak hitam tersisa agar permainan belum langsung berakhir setelah 2 tangkapan
    board[6][1] = { id: 'b3', color: 'black', isKing: false };

    const state = makePlayingState(
      board,
      { currentTurn: 'white' },
      { variant: 'brazilian8', firstTurn: 'white' },
    );

    const h1 = applyCheckersStep(state, 'p2', { row: 2, col: 1 }, { row: 0, col: 3 }, 1000);
    expect(h1.state.board[0][3]?.isKing).toBe(false);
    expect(h1.state.multiJump?.piecePos).toEqual({ row: 0, col: 3 });

    const h2 = applyCheckersStep(h1.state, 'p2', { row: 0, col: 3 }, { row: 2, col: 5 }, 1100);
    expect(h2.state.board[2][5]?.isKing).toBe(false);
    expect(h2.state.currentTurn).toBe('black');
  });

  it('mendeteksi kemenangan saat bidak habis atau lawan terblokir, serta seri 40 langkah, 3x ulang, dan sepakat', () => {
    // 1. Menang karena lawan kehabisan bidak
    const bWin = emptyBoard(8);
    bWin[2][1] = { id: 'b1', color: 'black', isKing: false };
    bWin[3][2] = { id: 'w1', color: 'white', isKing: false };
    const winState = applyCheckersStep(
      makePlayingState(bWin),
      'p1',
      { row: 2, col: 1 },
      { row: 4, col: 3 },
      1000,
    ).state;
    expect(winState.phase).toBe('finished');
    expect(winState.winnerColor).toBe('black');
    expect(winState.endReason).toBe('no_pieces');

    // 2. Seri 40 langkah Raja tanpa tangkapan
    const bQuiet = emptyBoard(8);
    bQuiet[3][2] = { id: 'bk', color: 'black', isKing: true };
    bQuiet[6][5] = { id: 'wk', color: 'white', isKing: true };
    const quietState = applyCheckersStep(
      makePlayingState(bQuiet, { quietMoveCount: DRAW_QUIET_MOVE_LIMIT - 1 }),
      'p1',
      { row: 3, col: 2 },
      { row: 2, col: 1 },
      1000,
    ).state;
    expect(quietState.phase).toBe('finished');
    expect(quietState.isDraw).toBe(true);
    expect(quietState.endReason).toBe('draw_40_moves');

    // 3. Pengulangan posisi 3 kali
    let repState = makePlayingState(bQuiet);
    const cycle = [
      { pid: 'p1', from: { row: 3, col: 2 }, to: { row: 2, col: 1 } },
      { pid: 'p2', from: { row: 6, col: 5 }, to: { row: 5, col: 4 } },
      { pid: 'p1', from: { row: 2, col: 1 }, to: { row: 3, col: 2 } },
      { pid: 'p2', from: { row: 5, col: 4 }, to: { row: 6, col: 5 } },
    ] as const;
    for (let round = 0; round < 3; round++) {
      for (const mv of cycle) {
        if (repState.phase === 'finished') break;
        repState = applyCheckersStep(repState, mv.pid, mv.from, mv.to, 2000).state;
      }
    }
    expect(repState.phase).toBe('finished');
    expect(repState.isDraw).toBe(true);
    expect(repState.endReason).toBe('draw_threefold');

    // 4. Tawarkan seri, terima, serta rematch tukar warna
    let offerState = makePlayingState(bQuiet);
    offerState = offerCheckersDraw(offerState, 'p1').state;
    expect(offerState.drawOffer?.fromColor).toBe('black');
    offerState = respondCheckersDraw(offerState, 'p2', true).state;
    expect(offerState.isDraw).toBe(true);
    expect(offerState.endReason).toBe('draw_agreed');

    const rematch = restartCheckersRematch(offerState, 5000);
    expect(rematch.phase).toBe('playing');
    expect(rematch.settings.hostColor).toBe('white');
    expect(rematch.players.find((p) => p.id === 'p1')?.color).toBe('white');

    // 5. Menyerah (p1 kini memegang Putih setelah rematch tukar warna -> Hitam menang)
    const resigned = resignCheckersGame(rematch, 'p1').state;
    expect(resigned.phase).toBe('finished');
    expect(resigned.winnerColor).toBe('black');
    expect(resigned.endReason).toBe('resign');
  });

  it('Bot AI Minimax memilih langkah legal di Checkers Klasik dan Draughts Internasional 10×10', () => {
    let classicWait = createWaitingCheckersState('MODE-BOT', 'p1', 'Andi', true);
    classicWait = updateCheckersSettings(classicWait, {
      variant: 'classic',
      botDifficulty: 'medium',
      firstTurn: 'white',
    });
    const classicStart = startCheckersGame(classicWait, 1000).state;
    const classicMove = chooseCheckersBotMove(classicStart);
    expect(classicMove).not.toBeNull();
    const classicLegal = getLegalStepsForBoard(
      classicStart.board,
      'white',
      classicStart.settings,
      null,
    );
    expect(
      classicLegal.some(
        (s) =>
          sameCoord(s.from, classicMove!.from) && sameCoord(s.to, classicMove!.to),
      ),
    ).toBe(true);

    let intlWait = createWaitingCheckersState('MODE-BOT', 'p1', 'Andi', true);
    intlWait = updateCheckersSettings(intlWait, {
      variant: 'international10',
      botDifficulty: 'hard',
      firstTurn: 'white',
    });
    const intlStart = startCheckersGame(intlWait, 1000).state;
    const intlMove = chooseCheckersBotMove(intlStart);
    expect(intlMove).not.toBeNull();
    const intlLegal = getLegalStepsForBoard(
      intlStart.board,
      'white',
      intlStart.settings,
      null,
    );
    expect(
      intlLegal.some(
        (s) => sameCoord(s.from, intlMove!.from) && sameCoord(s.to, intlMove!.to),
      ),
    ).toBe(true);
  });
});
