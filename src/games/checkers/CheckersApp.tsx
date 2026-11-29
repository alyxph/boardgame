import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type { GameCue } from '../../audio/gameAudio';
import { useGameSounds } from '../../audio/useGameSounds';
import { GameHeader } from '../../components/GameHeader';
import { useGameGuideOnStart } from '../../components/GameGuide';
import { PlayWaitingRoom } from '../../components/PlaySetup';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import type { ConnectionStatus } from '../../types/game';
import { countPiecesOnBoard } from './checkersEngine';
import { Board } from './components/Board';
import { Controls } from './components/Controls';
import { GameOverModal } from './components/GameOverModal';
import { Lobby } from './components/Lobby';
import { MoveHistory } from './components/MoveHistory';
import { hasForcedCapture } from './moveGenerator';
import {
  CheckersPeerClient,
  CheckersPeerHost,
  buildCheckersShareUrl,
  normalizeCheckersRoomCode,
} from './p2pManager';
import {
  CHECKERS_COLOR_LABEL,
  CHECKERS_VARIANT_META,
  type BoardTheme,
  type BotDifficulty,
  type CheckersState,
  type CheckersVariant,
  type Coord,
  type PieceColor,
  type TurnTimerOption,
} from './types';

interface CheckersAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

const BOT_DIFFICULTY_LABEL: Record<BotDifficulty, string> = {
  easy: 'Mudah',
  medium: 'Sedang',
  hard: 'Sulit',
};

function getCheckersCues(
  previous: CheckersState | null,
  next: CheckersState,
  viewerId: string,
): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (
    !previous ||
    previous.roomCode !== next.roomCode ||
    previous.phase === 'waiting' ||
    (previous.phase === 'finished' && next.phase === 'playing')
  ) {
    return next.phase === 'playing' && !next.lastMove ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (next.lastMove && next.lastMove.seq !== previous.lastMove?.seq) {
    cues.push(next.lastMove.captured.length > 0 ? 'remove' : 'pawn');
  }
  if (previous.phase === 'playing' && next.phase === 'finished') {
    if (next.isDraw) {
      cues.push('end');
    } else {
      const me = next.players.find((p) => p.id === viewerId);
      cues.push(me && me.color === next.winnerColor ? 'win' : 'end');
    }
  }
  return cues;
}

export function CheckersApp({
  onBackToHome,
  initialRoomCode = '',
}: CheckersAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<CheckersPeerHost | null>(null);
  const clientRef = useRef<CheckersPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<CheckersState | null>(null);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('cyan');
  const [selectedFrom, setSelectedFrom] = useState<Coord | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [showMobileInfo, setShowMobileInfo] = useState(false);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  useWakeLock(Boolean(gameState));
  useGameGuideOnStart(gameState?.phase === 'playing');

  const getCues = useCallback(
    (previous: CheckersState | null, next: CheckersState) =>
      getCheckersCues(previous, next, playerIdRef.current),
    [],
  );
  useGameSounds(gameState, getCues);

  const teardown = useCallback(() => {
    if (hostRef.current) {
      hostRef.current.destroy();
      hostRef.current = null;
    }
    if (clientRef.current) {
      clientRef.current.leaveRoom();
      clientRef.current = null;
    }
  }, []);

  const suspendForUnload = useCallback(() => {
    if (hostRef.current) {
      hostRef.current.suspendForUnload();
      hostRef.current = null;
    }
    if (clientRef.current) {
      clientRef.current.suspendForUnload();
      clientRef.current = null;
    }
  }, []);

  const attachHostInstance = useCallback((name: string) => {
    const host = new CheckersPeerHost({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onStateChange: (nextState) => {
        setGameState(nextState);
        setErrorMessage(null);
      },
      onError: (msg) => setErrorMessage(msg),
      onHostStatePersist: (hostState) => {
        saveGameSession<CheckersState>('checkers', {
          role: 'host',
          playerId: playerIdRef.current,
          roomCode: hostState.roomCode,
          playerName: name,
          hostState,
        });
      },
    });
    hostRef.current = host;
    return host;
  }, []);

  const attachClientInstance = useCallback((name: string, code: string) => {
    const client = new CheckersPeerClient({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onAssignedPlayerId: (assignedId) => {
        playerIdRef.current = assignedId;
        setSessionPlayerId(assignedId);
      },
      onStateChange: (nextState) => {
        setGameState(nextState);
        setHostClosedInfo(null);
        setErrorMessage(null);
        saveGameSession<CheckersState>('checkers', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: nextState.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('checkers');
        }
        setHostClosedInfo({ reason, canRetry });
      },
    });
    clientRef.current = client;
    return client;
  }, []);

  useEffect(() => {
    const onUnload = () => suspendForUnload();
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      suspendForUnload();
    };
  }, [suspendForUnload]);

  // Pulihkan sesi tersimpan jika tab sempat refresh
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<CheckersState>('checkers');
    if (!saved) return;

    playerIdRef.current = saved.playerId;
    setSessionPlayerId(saved.playerId);
    setPlayerName(saved.playerName);
    setRole(saved.role);

    if (saved.role === 'host' && saved.hostState) {
      const host = attachHostInstance(saved.playerName);
      host.resumeFromSavedState(saved.playerId, saved.hostState);
    } else if (saved.role === 'client') {
      const client = attachClientInstance(saved.playerName, saved.roomCode);
      client.connect(saved.roomCode, saved.playerId, saved.playerName, {
        autoReconnect: true,
      });
    }
  }, [attachClientInstance, attachHostInstance, initialRoomCode]);

  // Bersihkan pilihan bidak saat giliran berpindah
  useEffect(() => {
    if (!gameState) {
      setSelectedFrom(null);
      return;
    }
    if (gameState.multiJump) {
      setSelectedFrom(gameState.multiJump.piecePos);
    } else {
      setSelectedFrom(null);
    }
  }, [gameState?.currentTurn, gameState?.turnNumber, gameState?.multiJump, gameState?.phase]);

  // Hitung mundur timer giliran
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing' || !gameState.turnEndsAt) {
      setRemainingSec(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((gameState.turnEndsAt! - Date.now()) / 1000));
      setRemainingSec(rem);
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [gameState]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startBotWaitingRoom(playerIdRef.current, cleanName);
  };

  const handleSubmitCreate = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    if (!cleanName) {
      setErrorMessage('Masukkan nama Anda terlebih dahulu.');
      return;
    }
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startP2P(playerIdRef.current, cleanName);
  };

  const handleSubmitJoin = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    const normalized = normalizeCheckersRoomCode(roomCodeInput);
    if (!cleanName) {
      setErrorMessage('Masukkan nama Anda terlebih dahulu.');
      return;
    }
    if (!normalized) {
      setErrorMessage('Masukkan kode room 4 angka yang valid (misal: 4821).');
      return;
    }
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('client');

    const client = attachClientInstance(cleanName, normalized);
    client.connect(normalized, playerIdRef.current, cleanName);
  };

  const handleLeaveRoom = () => {
    teardown();
    clearGameSession('checkers');
    setRole(null);
    setGameState(null);
    setSelectedFrom(null);
    setShowMobileInfo(false);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('checkers');
    onBackToHome();
  };

  const handleManualReconnect = () => {
    if (role === 'host') {
      hostRef.current?.reconnectHostNow();
    } else if (role === 'client') {
      setHostClosedInfo(null);
      clientRef.current?.reconnectNow();
    }
  };

  const copyToClipboard = async (text: string, field: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // abaikan
    }
  };

  const handleExecuteMove = useCallback(
    (from: Coord, to: Coord) => {
      setErrorMessage(null);
      if (role === 'host') {
        hostRef.current?.hostMakeMove(from, to);
      } else {
        clientRef.current?.makeMove(from, to);
      }
    },
    [role],
  );

  const myId = playerIdRef.current;
  const myPlayer = gameState?.players.find((p) => p.id === myId) ?? null;
  const myColor: PieceColor | null = myPlayer?.color ?? null;

  const pieceCounts = useMemo(
    () => (gameState ? countPiecesOnBoard(gameState.board) : { black: 0, white: 0 }),
    [gameState],
  );

  const forcedCaptureActive = useMemo(
    () => (gameState ? hasForcedCapture(gameState) : false),
    [gameState],
  );

  const reconnectBannerCard =
    gameState && connectionStatus !== 'connected' ? (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900 font-medium"
      >
        <span>
          {hostClosedInfo?.reason ||
            statusDetail ||
            (connectionStatus === 'connecting'
              ? 'Menyambung ulang koneksi...'
              : 'Koneksi sedang terputus.')}
        </span>
        <button
          type="button"
          onClick={handleManualReconnect}
          className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0"
        >
          Sambung Sekarang
        </button>
      </div>
    ) : null;

  // 1. Lobby
  if (!gameState) {
    return (
      <Lobby
        lobbyMode={lobbyMode}
        onLobbyModeChange={(m) => {
          setLobbyMode(m);
          setErrorMessage(null);
        }}
        playerName={playerName}
        onPlayerNameChange={setPlayerName}
        roomCodeInput={roomCodeInput}
        onRoomCodeChange={setRoomCodeInput}
        connectionStatus={connectionStatus}
        statusDetail={statusDetail}
        errorMessage={errorMessage}
        hostClosedInfo={hostClosedInfo}
        onManualReconnect={handleManualReconnect}
        onSubmitBot={handleSubmitBot}
        onSubmitCreate={handleSubmitCreate}
        onSubmitJoin={handleSubmitJoin}
        onGoHome={handleGoHome}
      />
    );
  }

  // 2. Ruang Tunggu
  if (gameState.phase === 'waiting') {
    const isBotRoom = gameState.roomCode === 'MODE-BOT';
    const shareUrl = buildCheckersShareUrl(gameState.roomCode);
    const canStart = gameState.players.length === 2;

    return (
      <PlayWaitingRoom
        game="checkers"
        isBotRoom={isBotRoom}
        roomCode={gameState.roomCode}
        connectionStatus={connectionStatus}
        copiedField={copiedField}
        onCopyCode={() => copyToClipboard(gameState.roomCode, 'code')}
        onCopyLink={() => copyToClipboard(shareUrl, 'link')}
        onLeaveRoom={handleLeaveRoom}
        leaveLabel={isBotRoom ? 'Ganti Mode' : role === 'host' ? 'Tutup Room' : 'Keluar Room'}
        onBack={handleGoHome}
        banner={reconnectBannerCard}
      >
        <div className="room-stack">
          {role === 'host' ? (
            <>
              <div>
                <span className="room-label">Varian Aturan</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {(['classic', 'brazilian8', 'international10'] as CheckersVariant[]).map(
                    (variant) => {
                      const meta = CHECKERS_VARIANT_META[variant];
                      return (
                        <button
                          key={variant}
                          type="button"
                          aria-pressed={gameState.settings.variant === variant}
                          onClick={() =>
                            hostRef.current?.hostUpdateSettings({ variant })
                          }
                          className="room-choice text-left"
                        >
                          <span className="block text-xs font-extrabold">
                            {meta.shortLabel}
                          </span>
                          <span className="block text-[11px] font-medium opacity-80 mt-0.5 leading-snug">
                            {meta.description}
                          </span>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="room-label">Warna Bidak Anda</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['black', 'white'] as PieceColor[]).map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={gameState.settings.hostColor === color}
                        onClick={() =>
                          hostRef.current?.hostUpdateSettings({ hostColor: color })
                        }
                        className="room-choice flex items-center justify-center gap-1.5"
                      >
                        <span
                          aria-hidden="true"
                          className={`w-3 h-3 rounded-full border ${
                            color === 'black'
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-white border-slate-400'
                          }`}
                        />
                        {CHECKERS_COLOR_LABEL[color]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="room-label">Jalan Duluan</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['black', 'white'] as PieceColor[]).map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={gameState.settings.firstTurn === color}
                        onClick={() =>
                          hostRef.current?.hostUpdateSettings({ firstTurn: color })
                        }
                        className="room-choice"
                      >
                        {CHECKERS_COLOR_LABEL[color]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="room-label">Wajib Makan</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([false, true] as const).map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        aria-pressed={gameState.settings.forcedCapture === val}
                        onClick={() =>
                          hostRef.current?.hostUpdateSettings({ forcedCapture: val })
                        }
                        className="room-choice"
                      >
                        {val ? 'On' : 'Off'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="room-label">Batas Waktu Giliran</span>
                  <div className="grid grid-cols-3 gap-1">
                    {([0, 30, 60] as TurnTimerOption[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={gameState.settings.turnTimerSec === sec}
                        onClick={() =>
                          hostRef.current?.hostUpdateSettings({ turnTimerSec: sec })
                        }
                        className="room-choice px-1 text-xs"
                      >
                        {sec === 0 ? 'Bebas' : `${sec} dtk`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {isBotRoom && (
                <div>
                  <span className="room-label">Tingkat Kesulitan Bot</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        aria-pressed={gameState.settings.botDifficulty === diff}
                        onClick={() =>
                          hostRef.current?.hostUpdateSettings({ botDifficulty: diff })
                        }
                        className="room-choice"
                      >
                        {BOT_DIFFICULTY_LABEL[diff]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-[#dfdfd5] bg-[#faf9f4] p-3 text-xs text-[#53635a] space-y-1">
              <p className="font-bold text-[#182621]">
                {CHECKERS_VARIANT_META[gameState.settings.variant].label}
              </p>
              <p>
                Wajib Makan: <strong>{gameState.settings.forcedCapture ? 'On' : 'Off'}</strong> ·
                Jalan Duluan: <strong>{CHECKERS_COLOR_LABEL[gameState.settings.firstTurn]}</strong> ·
                Timer:{' '}
                <strong>
                  {gameState.settings.turnTimerSec === 0
                    ? 'Tanpa batas'
                    : `${gameState.settings.turnTimerSec} dtk`}
                </strong>
              </p>
            </div>
          )}

          <div>
            <span className="room-label">Tema Papan</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['cyan', 'Biru Sian'],
                  ['wood', 'Kayu Klasik'],
                  ['slate', 'Slate'],
                ] as const
              ).map(([tId, label]) => (
                <button
                  key={tId}
                  type="button"
                  aria-pressed={boardTheme === tId}
                  onClick={() => setBoardTheme(tId)}
                  className="room-choice"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="room-section space-y-2">
            <h3 className="room-label m-0">
              Pemain ({gameState.players.length}/2)
            </h3>
            <div className="space-y-1.5">
              {gameState.players.map((p) => (
                <div key={p.id} className="room-player-row">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                        p.color === 'black'
                          ? 'bg-slate-900 border-slate-700'
                          : 'bg-white border-slate-400'
                      }`}
                    />
                    <span className="text-sm font-bold text-[#182621] truncate">
                      {p.name}
                    </span>
                    {p.id === myId && (
                      <span className="room-badge room-badge-me">Anda</span>
                    )}
                    {p.isHost && (
                      <span className="room-badge room-badge-host">Host</span>
                    )}
                    {p.isBot && (
                      <span className="room-badge room-badge-bot">Bot</span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#53635a] shrink-0">
                    Bidak {CHECKERS_COLOR_LABEL[p.color]}
                  </span>
                </div>
              ))}
              {gameState.players.length < 2 && (
                <p className="text-xs text-[#67756d] italic py-1">
                  Menunggu lawan bergabung lewat kode room...
                </p>
              )}
            </div>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
            >
              {errorMessage}
            </p>
          )}

          {role === 'host' ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={() => hostRef.current?.hostStartGame()}
              className="play-action"
            >
              {canStart ? 'Mulai Permainan' : 'Menunggu Lawan Bergabung...'}
            </button>
          ) : (
            <p className="text-sm text-[#53635a] text-center font-medium">
              Menunggu Host memulai permainan...
            </p>
          )}
        </div>
      </PlayWaitingRoom>
    );
  }

  // 3. Layar Permainan Aktif & Selesai
  const isBotRoom = gameState.roomCode === 'MODE-BOT';
  const isMyTurn =
    gameState.phase === 'playing' && myColor !== null && gameState.currentTurn === myColor;
  const bottomPlayer =
    myPlayer ??
    gameState.players.find((p) => p.color === 'white') ??
    gameState.players[0] ??
    null;
  const topPlayer =
    gameState.players.find((p) => p.id !== bottomPlayer?.id) ?? null;
  const recentMoves = gameState.history.slice(-6);

  const controlsNode = (
    <Controls
      state={gameState}
      myColor={myColor}
      isHost={role === 'host'}
      theme={boardTheme}
      onThemeChange={setBoardTheme}
      onToggleForcedCapture={(enabled) =>
        hostRef.current?.hostSetForcedCapture(enabled)
      }
      onOfferDraw={() =>
        role === 'host'
          ? hostRef.current?.hostOfferDraw()
          : clientRef.current?.offerDraw()
      }
      onRespondDraw={(accept) =>
        role === 'host'
          ? hostRef.current?.hostRespondDraw(accept)
          : clientRef.current?.respondDraw(accept)
      }
      onResign={() =>
        role === 'host' ? hostRef.current?.hostResign() : clientRef.current?.resign()
      }
    />
  );

  const sidePanel = (
    <div className="space-y-3">
      <div className="bg-[#fffefa] rounded-xl border border-[#dfdfd5] p-3.5 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#182621]">
            Pemain
          </h2>
          <span className="text-[11px] font-semibold text-[#53635a]">
            {CHECKERS_VARIANT_META[gameState.settings.variant].shortLabel}
          </span>
        </div>

        <div className="space-y-1.5">
          {gameState.players.map((p) => {
            const isActive = gameState.phase === 'playing' && gameState.currentTurn === p.color;
            return (
              <div
                key={p.id}
                className={[
                  'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors',
                  isActive
                    ? 'border-[#3d6b57] bg-[#e6f1e8]'
                    : 'border-[#dfdfd5] bg-[#faf9f4]',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                      p.color === 'black'
                        ? 'bg-slate-900 border-slate-700'
                        : 'bg-white border-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#182621] truncate">
                      {p.name}
                      {p.id === myId ? ' (Anda)' : ''}
                    </p>
                    <p className="text-[11px] text-[#53635a]">
                      Sisa {pieceCounts[p.color]} · Makan +{gameState.capturedByColor[p.color]}
                    </p>
                  </div>
                </div>
                {isActive && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#214a3f] text-white shrink-0">
                    Giliran
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {controlsNode}

      <MoveHistory history={gameState.history} />
    </div>
  );

  const renderBoardPlayerStrip = (
    player: (typeof gameState.players)[number] | null,
    position: 'top' | 'bottom',
  ) => {
    if (!player) return null;
    const isTurn =
      gameState.phase === 'playing' && gameState.currentTurn === player.color;
    const isLocal = player.id === myId;

    return (
      <div
        className={[
          'max-w-[min(100%,540px)] mx-auto flex items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-xs transition-colors',
          isTurn
            ? 'border-[#3d6b57] bg-[#e6f1e8]'
            : 'border-[#dfdfd5] bg-[#fffefa]',
        ].join(' ')}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-4 h-4 rounded-full border shrink-0 ${
              player.color === 'black'
                ? 'bg-slate-900 border-slate-700'
                : 'bg-white border-slate-400'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs sm:text-sm font-extrabold text-[#182621] truncate">
                {player.name}
                {isLocal ? ' (Anda)' : ''}
              </span>
              {player.isBot && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                  Bot
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium text-[#53635a]">
              Sisa {pieceCounts[player.color]} · Makan +{gameState.capturedByColor[player.color]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
          {position === 'bottom' && gameState.multiJump && isTurn && (
            <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
              Lanjut Lompat
            </span>
          )}
          {position === 'bottom' &&
            !gameState.multiJump &&
            forcedCaptureActive &&
            isMyTurn && (
              <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                Wajib Makan
              </span>
            )}
          {isTurn ? (
            <span className="text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#214a3f] text-white">
              {isLocal ? 'Giliran Anda' : 'Giliran'}
            </span>
          ) : position === 'top' ? (
            <span className="text-[11px] font-semibold text-[#53635a]">
              {CHECKERS_VARIANT_META[gameState.settings.variant].shortLabel}
            </span>
          ) : null}
          {isTurn && remainingSec !== null && (
            <span
              className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                remainingSec <= 10
                  ? 'bg-red-100 text-red-700'
                  : 'bg-[#fffefa] border border-[#cbd5cd] text-[#182621]'
              }`}
            >
              {remainingSec} dtk
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="game-table min-h-[100dvh] flex flex-col bg-[#f8f7f2]" data-game="checkers">
      <GameHeader
        title="Checkers & Draughts"
        room={isBotRoom ? 'Lawan Bot' : gameState.roomCode}
        details={
          myColor
            ? `Bidak ${CHECKERS_COLOR_LABEL[myColor]}`
            : undefined
        }
        connection={connectionStatus}
        sticky
        onBack={handleGoHome}
        onCopy={
          !isBotRoom
            ? () => copyToClipboard(buildCheckersShareUrl(gameState.roomCode), 'link')
            : undefined
        }
        onInfo={() => setShowMobileInfo(true)}
        onLeave={handleLeaveRoom}
        leaveLabel={isBotRoom ? 'Keluar' : role === 'host' ? 'Tutup Room' : 'Keluar'}
      />

      {reconnectBannerCard && (
        <div className="max-w-6xl w-full mx-auto px-3 pt-2">{reconnectBannerCard}</div>
      )}

      {errorMessage && (
        <div className="max-w-6xl w-full mx-auto px-3 pt-2">
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs text-red-800 font-medium"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-700 font-bold hover:underline shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-2.5 sm:py-5">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
          <div className="space-y-2.5">
            {renderBoardPlayerStrip(topPlayer, 'top')}

            {gameState.phase === 'playing' &&
              gameState.drawOffer &&
              myColor &&
              gameState.drawOffer.fromColor !== myColor && (
                <div className="max-w-[min(100%,540px)] mx-auto rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                  <span className="text-xs font-bold text-amber-950">
                    {gameState.drawOffer.fromName} menawarkan hasil Seri.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        role === 'host'
                          ? hostRef.current?.hostRespondDraw(true)
                          : clientRef.current?.respondDraw(true)
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                    >
                      Terima
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        role === 'host'
                          ? hostRef.current?.hostRespondDraw(false)
                          : clientRef.current?.respondDraw(false)
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              )}

            <Board
              state={gameState}
              myColor={myColor}
              theme={boardTheme}
              selectedFrom={selectedFrom}
              onSelectFrom={setSelectedFrom}
              onExecuteMove={handleExecuteMove}
            />

            {renderBoardPlayerStrip(bottomPlayer, 'bottom')}

            {/* Dek Bawah Khusus HP: Riwayat Ringkas + Kontrol Papan */}
            <div className="lg:hidden max-w-[min(100%,540px)] mx-auto space-y-2.5">
              <div className="bg-[#fffefa] rounded-xl border border-[#dfdfd5] px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 py-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#53635a] shrink-0">
                    Langkah:
                  </span>
                  {recentMoves.length === 0 ? (
                    <span className="text-xs text-[#67756d] italic whitespace-nowrap">
                      Belum ada langkah
                    </span>
                  ) : (
                    recentMoves.map((mv) => (
                      <span
                        key={`${mv.moveNumber}-${mv.notation}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#dfdfd5] bg-[#faf9f4] px-2 py-0.5 text-[11px] font-mono font-bold text-[#182621] shrink-0"
                      >
                        <span className="text-[#67756d]">{mv.moveNumber}.</span>
                        {mv.notation}
                      </span>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowMobileInfo(true)}
                  className="text-[11px] font-bold text-[#214a3f] hover:underline shrink-0"
                >
                  Semua
                </button>
              </div>

              {controlsNode}
            </div>
          </div>

          <aside className="hidden lg:block">{sidePanel}</aside>
        </div>
      </main>

      {/* Bottom Sheet Info & Kontrol (HP) */}
      {showMobileInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info dan Riwayat Checkers"
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex items-end"
          onClick={() => setShowMobileInfo(false)}
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-2xl bg-[#f8f7f2] border-t border-[#dfdfd5] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-[#fffefa] border-b border-[#dfdfd5] px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#182621]">
                Info, Tema & Riwayat
              </h2>
              <button
                type="button"
                onClick={() => setShowMobileInfo(false)}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-[#e9eee7] text-[#214a3f]"
              >
                Tutup
              </button>
            </div>
            <div className="overflow-y-auto p-3.5">{sidePanel}</div>
          </div>
        </div>
      )}

      <GameOverModal
        state={gameState}
        myColor={myColor}
        isHost={role === 'host'}
        onRematch={() =>
          role === 'host'
            ? hostRef.current?.hostRequestRematch()
            : clientRef.current?.requestRematch()
        }
        onLeave={handleLeaveRoom}
      />
    </div>
  );
}
