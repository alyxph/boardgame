import {
  cloneBoard,
  coordToAlgebraic,
  createInitialBoard,
  getBoardSize,
  getLegalStepsForBoard,
  getLegalStepsForState,
  isDraughtsVariant,
  isPromotionRow,
  oppositeColor,
  sameCoord,
} from './moveGenerator';
import type {
  BoardGrid,
  CheckersPlayer,
  CheckersSettings,
  CheckersState,
  Coord,
  MoveHistoryEntry,
  PieceColor,
} from './types';

export const MAX_CHECKERS_PLAYERS = 2;
export const DRAW_QUIET_MOVE_LIMIT = 40;

export function createDefaultCheckersSettings(): CheckersSettings {
  return {
    variant: 'classic',
    forcedCapture: false,
    firstTurn: 'black',
    hostColor: 'black',
    turnTimerSec: 0,
    botDifficulty: 'medium',
  };
}

export function computePositionHash(board: BoardGrid, currentTurn: PieceColor): string {
  const rows = board.map((row) =>
    row
      .map((cell) => {
        if (!cell) return '.';
        if (cell.color === 'black') return cell.isKing ? 'B' : 'b';
        return cell.isKing ? 'W' : 'w';
      })
      .join(''),
  );
  return `${currentTurn}:${rows.join('/')}`;
}

export function countPiecesOnBoard(board: BoardGrid): { black: number; white: number } {
  let black = 0;
  let white = 0;
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'black') black++;
      else white++;
    }
  }
  return { black, white };
}

function createTurnEndsAt(settings: CheckersSettings, now: number): number | null {
  return settings.turnTimerSec > 0 ? now + settings.turnTimerSec * 1000 : null;
}

export function createWaitingCheckersState(
  roomCode: string,
  hostPlayerId: string,
  hostName: string,
  isBotRoom = false,
): CheckersState {
  const settings = createDefaultCheckersSettings();
  const boardSize = getBoardSize(settings.variant);
  const board = createInitialBoard(settings.variant);

  const players: CheckersPlayer[] = [
    {
      id: hostPlayerId,
      name: hostName.trim().slice(0, 20) || 'Pemain 1',
      color: settings.hostColor,
      isHost: true,
      isBot: false,
      connected: true,
    },
  ];

  if (isBotRoom) {
    players.push({
      id: 'chk-bot',
      name: 'Bot Checkers',
      color: oppositeColor(settings.hostColor),
      isHost: false,
      isBot: true,
      connected: true,
    });
  }

  return {
    roomCode,
    phase: 'waiting',
    settings,
    boardSize,
    board,
    players,
    currentTurn: settings.firstTurn,
    multiJump: null,
    quietMoveCount: 0,
    positionCounts: {},
    history: [],
    lastMove: null,
    capturedByColor: { black: 0, white: 0 },
    drawOffer: null,
    winnerColor: null,
    isDraw: false,
    endReason: null,
    turnEndsAt: null,
    turnNumber: 1,
  };
}

export function updateCheckersSettings(
  state: CheckersState,
  partial: Partial<CheckersSettings>,
): CheckersState {
  if (state.phase !== 'waiting') return state;

  const settings: CheckersSettings = {
    ...state.settings,
    ...partial,
  };
  const boardSize = getBoardSize(settings.variant);
  const board = createInitialBoard(settings.variant);

  const players = state.players.map((p) => ({
    ...p,
    color: p.isHost ? settings.hostColor : oppositeColor(settings.hostColor),
  }));

  return {
    ...state,
    settings,
    boardSize,
    board,
    players,
    currentTurn: settings.firstTurn,
  };
}

/**
 * Mengubah status Wajib Makan di ruang tunggu maupun di tengah permainan (selama tidak sedang multi-jump).
 */
export function setCheckersForcedCapture(
  state: CheckersState,
  enabled: boolean,
): CheckersState {
  if (state.phase === 'finished' || state.multiJump !== null) return state;
  if (state.settings.forcedCapture === enabled) return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      forcedCapture: enabled,
    },
  };
}

export function joinCheckersPlayer(
  state: CheckersState,
  playerId: string,
  rawName: string,
): { state: CheckersState; error?: string } {
  const cleanName = rawName.trim().slice(0, 20);
  if (!cleanName) {
    return { state, error: 'Masukkan nama pemain terlebih dahulu.' };
  }

  const existing = state.players.find((p) => p.id === playerId);
  if (existing) {
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === playerId ? { ...p, name: cleanName, connected: true } : p,
        ),
      },
    };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah dimulai.' };
  }
  if (state.players.length >= MAX_CHECKERS_PLAYERS) {
    return { state, error: 'Room sudah penuh (2 pemain).' };
  }

  const guestColor = oppositeColor(state.settings.hostColor);
  return {
    state: {
      ...state,
      players: [
        ...state.players,
        {
          id: playerId,
          name: cleanName,
          color: guestColor,
          isHost: false,
          isBot: false,
          connected: true,
        },
      ],
    },
  };
}

export function markCheckersPlayerDisconnected(
  state: CheckersState,
  playerId: string,
): CheckersState {
  if (state.phase === 'waiting') {
    const leaving = state.players.find((p) => p.id === playerId);
    if (!leaving || leaving.isHost || leaving.isBot) return state;
    return {
      ...state,
      players: state.players.filter((p) => p.id !== playerId),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
  };
}

export function startCheckersGame(
  state: CheckersState,
  now: number,
): { state: CheckersState; error?: string } {
  if (state.players.length < 2) {
    return { state, error: 'Menunggu pemain ke-2 bergabung sebelum mulai.' };
  }

  const boardSize = getBoardSize(state.settings.variant);
  const board = createInitialBoard(state.settings.variant);
  const firstTurn = state.settings.firstTurn;
  const initHash = computePositionHash(board, firstTurn);

  return {
    state: {
      ...state,
      phase: 'playing',
      boardSize,
      board,
      currentTurn: firstTurn,
      multiJump: null,
      quietMoveCount: 0,
      positionCounts: { [initHash]: 1 },
      history: [],
      lastMove: null,
      capturedByColor: { black: 0, white: 0 },
      drawOffer: null,
      winnerColor: null,
      isDraw: false,
      endReason: null,
      turnEndsAt: createTurnEndsAt(state.settings, now),
      turnNumber: 1,
    },
  };
}

function finalizeTurnChecks(state: CheckersState, now: number): CheckersState {
  const nextTurn = oppositeColor(state.currentTurn);
  const counts = countPiecesOnBoard(state.board);

  if (counts[nextTurn] === 0) {
    return {
      ...state,
      phase: 'finished',
      winnerColor: state.currentTurn,
      isDraw: false,
      endReason: 'no_pieces',
      turnEndsAt: null,
    };
  }

  const nextLegal = getLegalStepsForBoard(
    state.board,
    nextTurn,
    state.settings,
    null,
  );
  if (nextLegal.length === 0) {
    return {
      ...state,
      phase: 'finished',
      winnerColor: state.currentTurn,
      isDraw: false,
      endReason: 'no_moves',
      turnEndsAt: null,
    };
  }

  if (state.quietMoveCount >= DRAW_QUIET_MOVE_LIMIT) {
    return {
      ...state,
      phase: 'finished',
      winnerColor: null,
      isDraw: true,
      endReason: 'draw_40_moves',
      turnEndsAt: null,
    };
  }

  const nextHash = computePositionHash(state.board, nextTurn);
  const prevCount = state.positionCounts[nextHash] ?? 0;
  const nextCount = prevCount + 1;
  const positionCounts = {
    ...state.positionCounts,
    [nextHash]: nextCount,
  };

  if (nextCount >= 3) {
    return {
      ...state,
      positionCounts,
      currentTurn: nextTurn,
      phase: 'finished',
      winnerColor: null,
      isDraw: true,
      endReason: 'draw_threefold',
      turnEndsAt: null,
    };
  }

  return {
    ...state,
    currentTurn: nextTurn,
    positionCounts,
    turnEndsAt: createTurnEndsAt(state.settings, now),
    turnNumber: state.turnNumber + 1,
  };
}

export function applyCheckersStep(
  state: CheckersState,
  playerId: string,
  from: Coord,
  to: Coord,
  now: number,
): { state: CheckersState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }

  const actor = state.players.find((p) => p.id === playerId);
  if (!actor) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }
  if (actor.color !== state.currentTurn) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const legalSteps = getLegalStepsForState(state);
  const chosen = legalSteps.find(
    (s) => sameCoord(s.from, from) && sameCoord(s.to, to),
  );
  if (!chosen) {
    return {
      state,
      error: state.multiJump
        ? 'Lompatan berantai belum selesai—lanjutkan dengan bidak yang sama.'
        : 'Langkah tidak sesuai aturan.',
    };
  }

  const piece = state.board[from.row][from.col];
  if (!piece) {
    return { state, error: 'Bidak asal tidak ditemukan.' };
  }

  const draughts = isDraughtsVariant(state.settings.variant);
  const nextBoard = cloneBoard(state.board);
  nextBoard[from.row][from.col] = null;

  const isCapture = chosen.captured !== null;
  const wasKingBefore = piece.isKing;
  const isContinuingExistingChain = state.multiJump !== null;

  const nextCapturedList = isCapture
    ? [...(state.multiJump?.capturedCoords ?? []), chosen.captured!]
    : [];

  // Pada Checkers Klasik, bidak yang ditangkap langsung diangkat dan promosi langsung mengakhiri giliran.
  if (!draughts) {
    if (chosen.captured) {
      nextBoard[chosen.captured.row][chosen.captured.col] = null;
    }
    const promotedNow =
      !wasKingBefore && isPromotionRow(piece.color, to.row, state.boardSize);
    nextBoard[to.row][to.col] = {
      ...piece,
      isKing: piece.isKing || promotedNow,
    };

    const nextSeq = (state.lastMove?.seq ?? 0) + 1;
    const updatedCapturedByColor = {
      ...state.capturedByColor,
      [actor.color]: state.capturedByColor[actor.color] + (isCapture ? 1 : 0),
    };

    const canContinueJump =
      isCapture &&
      !promotedNow &&
      getLegalStepsForBoard(nextBoard, actor.color, state.settings, {
        piecePos: to,
        capturedCoords: nextCapturedList,
        startPos: state.multiJump?.startPos ?? from,
      }).length > 0;

    const history = appendOrExtendHistory(
      state.history,
      actor.color,
      from,
      to,
      isCapture,
      promotedNow,
      isContinuingExistingChain,
      state.boardSize,
    );

    const lastMove = {
      from,
      to,
      captured: chosen.captured ? [chosen.captured] : [],
      seq: nextSeq,
    };

    if (canContinueJump) {
      return {
        state: {
          ...state,
          board: nextBoard,
          multiJump: {
            piecePos: to,
            capturedCoords: nextCapturedList,
            startPos: state.multiJump?.startPos ?? from,
          },
          history,
          lastMove,
          capturedByColor: updatedCapturedByColor,
          drawOffer: null,
        },
      };
    }

    const quietMoveCount =
      isCapture || !wasKingBefore ? 0 : state.quietMoveCount + 1;

    return {
      state: finalizeTurnChecks(
        {
          ...state,
          board: nextBoard,
          multiJump: null,
          quietMoveCount,
          history,
          lastMove,
          capturedByColor: updatedCapturedByColor,
          drawOffer: null,
        },
        now,
      ),
    };
  }

  // Draughts: penangkapan tertunda hingga rantai lompatan selesai
  nextBoard[to.row][to.col] = { ...piece };
  const nextSeq = (state.lastMove?.seq ?? 0) + 1;

  const remainingChainSteps = isCapture
    ? getLegalStepsForBoard(nextBoard, actor.color, state.settings, {
        piecePos: to,
        capturedCoords: nextCapturedList,
        startPos: state.multiJump?.startPos ?? from,
      })
    : [];

  if (remainingChainSteps.length > 0) {
    const history = appendOrExtendHistory(
      state.history,
      actor.color,
      from,
      to,
      true,
      false,
      isContinuingExistingChain,
      state.boardSize,
    );

    return {
      state: {
        ...state,
        board: nextBoard,
        multiJump: {
          piecePos: to,
          capturedCoords: nextCapturedList,
          startPos: state.multiJump?.startPos ?? from,
        },
        history,
        lastMove: {
          from,
          to,
          captured: [],
          seq: nextSeq,
        },
        drawOffer: null,
      },
    };
  }

  // Rantai lompatan selesai (atau langkah biasa): angkat seluruh bidak lawan yg dilompati
  for (const cap of nextCapturedList) {
    nextBoard[cap.row][cap.col] = null;
  }

  const promotedAtEnd =
    !wasKingBefore && isPromotionRow(piece.color, to.row, state.boardSize);
  nextBoard[to.row][to.col] = {
    ...piece,
    isKing: piece.isKing || promotedAtEnd,
  };

  const history = appendOrExtendHistory(
    state.history,
    actor.color,
    from,
    to,
    isCapture,
    promotedAtEnd,
    isContinuingExistingChain,
    state.boardSize,
  );

  const updatedCapturedByColor = {
    ...state.capturedByColor,
    [actor.color]: state.capturedByColor[actor.color] + nextCapturedList.length,
  };
  const quietMoveCount =
    isCapture || !wasKingBefore ? 0 : state.quietMoveCount + 1;

  return {
    state: finalizeTurnChecks(
      {
        ...state,
        board: nextBoard,
        multiJump: null,
        quietMoveCount,
        history,
        lastMove: {
          from,
          to,
          captured: nextCapturedList,
          seq: nextSeq,
        },
        capturedByColor: updatedCapturedByColor,
        drawOffer: null,
      },
      now,
    ),
  };
}

function appendOrExtendHistory(
  history: readonly MoveHistoryEntry[],
  color: PieceColor,
  from: Coord,
  to: Coord,
  isCapture: boolean,
  promoted: boolean,
  extendLast: boolean,
  boardSize: number,
): MoveHistoryEntry[] {
  const fromStr = coordToAlgebraic(from, boardSize);
  const toStr = coordToAlgebraic(to, boardSize);
  const promoSuffix = promoted ? ' (Raja)' : '';

  if (extendLast && history.length > 0) {
    const prev = history[history.length - 1];
    if (prev.color === color) {
      const updated: MoveHistoryEntry = {
        ...prev,
        notation: `${prev.notation}×${toStr}${promoSuffix}`,
        capturedCount: prev.capturedCount + (isCapture ? 1 : 0),
        promoted: prev.promoted || promoted,
      };
      return [...history.slice(0, -1), updated];
    }
  }

  const sep = isCapture ? '×' : '–';
  return [
    ...history,
    {
      moveNumber: history.length + 1,
      color,
      notation: `${fromStr}${sep}${toStr}${promoSuffix}`,
      capturedCount: isCapture ? 1 : 0,
      promoted,
    },
  ];
}

export function offerCheckersDraw(
  state: CheckersState,
  playerId: string,
): { state: CheckersState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  const actor = state.players.find((p) => p.id === playerId);
  if (!actor) return { state, error: 'Pemain tidak ditemukan.' };
  if (state.drawOffer) {
    return { state, error: 'Masih ada tawaran seri yang menunggu respons.' };
  }

  const botOpponent = state.players.find((p) => p.id !== playerId && p.isBot);
  if (botOpponent) {
    const counts = countPiecesOnBoard(state.board);
    // Bot menerima seri jika posisi material seimbang atau bot kalah materi
    if (counts[botOpponent.color] <= counts[actor.color]) {
      return {
        state: {
          ...state,
          phase: 'finished',
          winnerColor: null,
          isDraw: true,
          endReason: 'draw_agreed',
          drawOffer: null,
          turnEndsAt: null,
        },
      };
    }
    return { state, error: 'Bot menolak tawaran seri karena posisi masih unggul.' };
  }

  return {
    state: {
      ...state,
      drawOffer: {
        fromColor: actor.color,
        fromName: actor.name,
      },
    },
  };
}

export function respondCheckersDraw(
  state: CheckersState,
  playerId: string,
  accept: boolean,
): { state: CheckersState; error?: string } {
  if (state.phase !== 'playing' || !state.drawOffer) {
    return { state, error: 'Tidak ada tawaran seri aktif.' };
  }
  const actor = state.players.find((p) => p.id === playerId);
  if (!actor || actor.color === state.drawOffer.fromColor) {
    return { state, error: 'Hanya lawan yang dapat merespons tawaran seri.' };
  }

  if (accept) {
    return {
      state: {
        ...state,
        phase: 'finished',
        winnerColor: null,
        isDraw: true,
        endReason: 'draw_agreed',
        drawOffer: null,
        turnEndsAt: null,
      },
    };
  }

  return {
    state: {
      ...state,
      drawOffer: null,
    },
  };
}

export function resignCheckersGame(
  state: CheckersState,
  playerId: string,
): { state: CheckersState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum dimulai atau sudah selesai.' };
  }
  const actor = state.players.find((p) => p.id === playerId);
  if (!actor) return { state, error: 'Pemain tidak ditemukan.' };

  return {
    state: {
      ...state,
      phase: 'finished',
      winnerColor: oppositeColor(actor.color),
      isDraw: false,
      endReason: 'resign',
      drawOffer: null,
      multiJump: null,
      turnEndsAt: null,
    },
  };
}

export function applyCheckersTimeout(
  state: CheckersState,
  now: number,
): CheckersState {
  if (state.phase !== 'playing' || state.turnEndsAt === null) return state;
  if (now < state.turnEndsAt) return state;

  return {
    ...state,
    phase: 'finished',
    winnerColor: oppositeColor(state.currentTurn),
    isDraw: false,
    endReason: 'timeout',
    drawOffer: null,
    multiJump: null,
    turnEndsAt: null,
  };
}

export function restartCheckersRematch(
  state: CheckersState,
  now: number,
): CheckersState {
  const nextHostColor = oppositeColor(state.settings.hostColor);
  const nextSettings: CheckersSettings = {
    ...state.settings,
    hostColor: nextHostColor,
  };
  const nextPlayers = state.players.map((p) => ({
    ...p,
    color: p.isHost ? nextHostColor : oppositeColor(nextHostColor),
  }));

  const res = startCheckersGame(
    {
      ...state,
      settings: nextSettings,
      players: nextPlayers,
    },
    now,
  );
  return res.state;
}
