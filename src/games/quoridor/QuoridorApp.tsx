import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { GameGuideButton, useGameGuideOnStart } from '../../components/GameGuide';
import { useGameSounds } from '../../audio/useGameSounds';
import type { GameCue } from '../../audio/gameAudio';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import type { ConnectionStatus } from '../../types/game';
import {
  Board3D,
  type ActionMode,
  type CameraPreset,
  type PendingWall,
} from './components/Board3D';
import { Controls } from './components/Controls';
import { GameHUD } from './components/GameHUD';
import { QuoridorLobby } from './components/QuoridorLobby';
import { getLegalPawnMoves, validateWallPlacement } from './gameEngine';
import {
  QuoridorPeerClient,
  QuoridorPeerHost,
  buildQRDShareUrl,
  normalizeQRDRoomCode,
} from './p2pManager';
import {
  QUORIDOR_COLOR_META,
  type QuoridorCoord,
  type QuoridorState,
} from './types';

interface QuoridorAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

function getQuoridorCues(previous: QuoridorState | null, next: QuoridorState, viewerId: string): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (!previous || previous.roomCode !== next.roomCode || previous.phase === 'waiting' ||
    (previous.phase === 'finished' && next.phase === 'playing')) {
    return next.phase === 'playing' && !next.lastAction ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (next.lastAction && next.lastAction.seq > (previous.lastAction?.seq ?? 0)) {
    cues.push(next.lastAction.type === 'wall' ? 'wall' : 'pawn');
  }
  if (previous.phase === 'playing' && next.phase === 'finished') {
    cues.push(next.winnerId === viewerId ? 'win' : 'end');
  }
  return cues;
}

export function QuoridorApp({
  onBackToHome,
  initialRoomCode = '',
}: QuoridorAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<QuoridorPeerHost | null>(null);
  const clientRef = useRef<QuoridorPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);
  const [maxPlayers, setMaxPlayers] = useState<2 | 4>(2);

  const [gameState, setGameState] = useState<QuoridorState | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>('move');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('2.5d');
  const [pendingWall, setPendingWall] = useState<PendingWall | null>(null);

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
    (previous: QuoridorState | null, next: QuoridorState) => getQuoridorCues(previous, next, playerIdRef.current),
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
    const host = new QuoridorPeerHost({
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
        saveGameSession<QuoridorState>('quoridor', {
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
    const client = new QuoridorPeerClient({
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
        saveGameSession<QuoridorState>('quoridor', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: nextState.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('quoridor');
        }
        setHostClosedInfo({ reason, canRetry });
      },
    });
    clientRef.current = client;
    return client;
  }, []);

  useEffect(() => {
    const handlePageHide = () => suspendForUnload();
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pagehide', handlePageHide);
      suspendForUnload();
    };
  }, [suspendForUnload]);

  // Pulihkan sesi Quoridor tersimpan
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<QuoridorState>('quoridor');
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

  // Reset preview tembok saat berganti giliran/mode
  useEffect(() => {
    setPendingWall(null);
  }, [actionMode, gameState?.currentTurnIndex, gameState?.turnNumber]);

  // Shortcut keyboard: R putar orientasi tembok, V ganti sudut kamera
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        setActionMode((prev) => (prev === 'H' ? 'V' : prev === 'V' ? 'H' : 'H'));
      } else if (e.key === 'v' || e.key === 'V') {
        setCameraPreset((prev) => (prev === '2.5d' ? 'top' : '2.5d'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startQuickBotMatch(playerIdRef.current, cleanName, maxPlayers);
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
    host.startP2P(playerIdRef.current, cleanName, maxPlayers);
  };

  const handleSubmitJoin = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    const normalized = normalizeQRDRoomCode(roomCodeInput);
    if (!cleanName) {
      setErrorMessage('Masukkan nama Anda terlebih dahulu.');
      return;
    }
    if (!normalized) {
      setErrorMessage('Masukkan kode room yang valid (misal: QRD-4821).');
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
    clearGameSession('quoridor');
    setRole(null);
    setGameState(null);
    setActionMode('move');
    setPendingWall(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('quoridor');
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
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // abaikan
    }
  };

  const handleMovePawn = useCallback(
    (target: QuoridorCoord) => {
      if (role === 'host') {
        hostRef.current?.hostMovePawn(target);
      } else {
        clientRef.current?.movePawn(target);
      }
      setPendingWall(null);
    },
    [role],
  );

  const handlePlaceWall = useCallback(
    (slot: PendingWall) => {
      if (!gameState) return;
      const check = validateWallPlacement(
        gameState,
        playerIdRef.current,
        slot.r,
        slot.c,
        slot.orientation,
      );
      if (!check.ok) {
        setErrorMessage(check.reason ?? 'Pemasangan tembok tidak valid.');
        return;
      }

      if (role === 'host') {
        hostRef.current?.hostPlaceWall(slot.r, slot.c, slot.orientation);
      } else {
        clientRef.current?.placeWall(slot.r, slot.c, slot.orientation);
      }
      setPendingWall(null);
      setActionMode('move');
    },
    [gameState, role],
  );

  const handleSelectWallSlot = useCallback(
    (slot: PendingWall, confirmDirect: boolean) => {
      if (confirmDirect && slot.valid) {
        handlePlaceWall(slot);
      } else if (confirmDirect && !slot.valid && gameState) {
        const check = validateWallPlacement(
          gameState,
          playerIdRef.current,
          slot.r,
          slot.c,
          slot.orientation,
        );
        setErrorMessage(check.reason ?? 'Posisi tembok ilegal atau menutup semua jalan.');
      } else {
        setPendingWall(slot);
      }
    },
    [gameState, handlePlaceWall],
  );

  const myId = playerIdRef.current;
  const activePlayer = gameState?.players[gameState.currentTurnIndex] ?? null;
  const isMyTurn =
    Boolean(gameState) &&
    gameState?.phase === 'playing' &&
    activePlayer?.id === myId;
  const myPlayer = gameState?.players.find((p) => p.id === myId) ?? null;

  const legalMoves = useMemo(() => {
    if (!gameState || !isMyTurn) return [];
    return getLegalPawnMoves(gameState, myId);
  }, [gameState, isMyTurn, myId]);

  const reconnectBannerCard =
    gameState && connectionStatus !== 'connected' ? (
      <div
          role="status"
          className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50/95 border border-amber-300 px-3 py-2 text-xs text-amber-900 font-medium shadow-md"
        >
          <span>
            {statusDetail ||
              (connectionStatus === 'connecting'
                ? 'Menyambung ulang koneksi...'
                : 'Koneksi sedang terputus.')}
          </span>
          <button
            type="button"
            onClick={handleManualReconnect}
            className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold"
          >
        Sambung Sekarang
      </button>
      </div >
    ) : null;

  const reconnectBanner = reconnectBannerCard ? (
    <div className="shrink-0 max-w-6xl w-full mx-auto px-3 pt-2 z-20">
      {reconnectBannerCard}
    </div>
  ) : null;

  // 1. Lobby
  if (!gameState) {
    return (
      <QuoridorLobby
        lobbyMode={lobbyMode}
        onLobbyModeChange={(m) => {
          setLobbyMode(m);
          setErrorMessage(null);
        }}
        playerName={playerName}
        onPlayerNameChange={setPlayerName}
        roomCodeInput={roomCodeInput}
        onRoomCodeChange={setRoomCodeInput}
        maxPlayers={maxPlayers}
        onMaxPlayersChange={setMaxPlayers}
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

  // 2. Waiting Room
  if (gameState.phase === 'waiting') {
    const shareUrl = buildQRDShareUrl(gameState.roomCode);
    const canStart = gameState.players.length === gameState.maxPlayers;

    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
        <header className="bg-[#183B56] text-white border-b border-[#122D42]">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoHome}
                className="font-bold tracking-tight text-sm sm:text-base hover:opacity-85"
              >
                QUORIDOR
              </button>
              <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded">
                {gameState.roomCode}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <GameGuideButton />
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20"
              >
                {role === 'host' ? 'Tutup Room' : 'Keluar'}
              </button>
            </div>
          </div>
        </header>

        {reconnectBanner}

        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Kode Room Quoridor
                </p>
                <p className="text-2xl font-mono font-extrabold text-[#183B56]">
                  {gameState.roomCode}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-1.5">
                <button
                  type="button"
                  onClick={() => copyToClipboard(gameState.roomCode, 'code')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#183B56] hover:bg-slate-50"
                >
                  {copiedField === 'code' ? 'Kode Disalin' : 'Salin Kode'}
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard(shareUrl, 'link')}
                  className="px-3 py-1.5 rounded-lg bg-[#183B56] text-white text-xs font-semibold hover:bg-[#122D42]"
                >
                  {copiedField === 'link' ? 'Link Disalin' : 'Salin Link'}
                </button>
              </div>
            </div>

            {role === 'host' && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-600">Mode Pemain</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([2, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => hostRef.current?.hostUpdateMaxPlayers(cnt)}
                      className={[
                        'px-3 py-1.5 rounded-lg text-xs font-bold border',
                        gameState.maxPlayers === cnt
                          ? 'bg-[#183B56] border-[#183B56] text-white'
                          : 'bg-slate-50 border-slate-200 text-[#183B56]',
                      ].join(' ')}
                    >
                      {cnt} Pemain
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
                  Pemain ({gameState.players.length}/{gameState.maxPlayers})
                </h2>
                {role === 'host' && gameState.players.length < gameState.maxPlayers && (
                  <button
                    type="button"
                    onClick={() => hostRef.current?.hostAddBot()}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#183B56] text-[11px] font-bold"
                  >
                    + Tambah Bot AI
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {gameState.players.map((p) => {
                  const meta = QUORIDOR_COLOR_META[p.color];
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-3 h-3 rounded-full shrink-0 ${meta.dotClass}`} />
                        <span className="text-xs sm:text-sm font-bold text-[#183B56] truncate">
                          {p.name}
                        </span>
                        {p.id === myId && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            Anda
                          </span>
                        )}
                        {p.isHost && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#183B56] text-white">
                            Host
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Bot AI
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {role === 'host' && p.isBot && (
                          <button
                            type="button"
                            onClick={() => hostRef.current?.hostRemoveBot(p.id)}
                            className="text-[11px] font-semibold text-red-600 hover:underline"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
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
                className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] disabled:opacity-50 text-white text-sm font-bold py-2.5 transition-colors"
              >
                {canStart
                  ? 'Mulai Permainan'
                  : `Menunggu ${gameState.maxPlayers - gameState.players.length} Pemain Lagi...`}
              </button>
            ) : (
              <p className="text-xs text-slate-600 text-center">
                Menunggu Host memulai permainan...
              </p>
            )}
          </div>
        </main>
      </div>
    );
  }

  // 3. Playing / Finished 2.5D Viewport
  const winner = gameState.players.find((p) => p.id === gameState.winnerId) ?? null;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[#F4F6FA]">
      <GameHUD
        state={gameState}
        myPlayerId={myId}
        role={role}
        connectionStatus={connectionStatus}
        cameraPreset={cameraPreset}
        copiedLink={copiedField === 'link'}
        onToggleCamera={() =>
          setCameraPreset((prev) => (prev === '2.5d' ? 'top' : '2.5d'))
        }
        onCopyLink={() => copyToClipboard(buildQRDShareUrl(gameState.roomCode), 'link')}
        onLeaveRoom={handleLeaveRoom}
        onGoHome={handleGoHome}
      />

      {/* Canvas 3D Three.js memenuhi seluruh area tengah viewport */}
      <main className="flex-1 min-h-0 relative">
        <Board3D
          state={gameState}
          myPlayerId={myId}
          isMyTurn={isMyTurn}
          actionMode={actionMode}
          legalMoves={legalMoves}
          cameraPreset={cameraPreset}
          pendingWall={pendingWall}
          onMovePawn={handleMovePawn}
          onSelectWallSlot={handleSelectWallSlot}
        />

        {(reconnectBannerCard || errorMessage) && (
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md space-y-1.5">
            {reconnectBannerCard}
            {errorMessage && (
              <div
                role="alert"
                className="pointer-events-auto flex items-center justify-between gap-2 rounded-lg bg-red-50/95 border border-red-200 px-3 py-1.5 text-xs text-red-800 font-medium shadow-md"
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
            )}
          </div>
        )}

        {/* Notifikasi aksi terakhir tipis di pojok kiri atas canvas */}
        {gameState.logs.length > 0 && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 max-w-[260px] sm:max-w-sm rounded-lg bg-white/90 border border-slate-200 px-2.5 py-1 shadow-xs">
            <p className="text-[11px] font-medium text-[#183B56] truncate">
              {gameState.logs[gameState.logs.length - 1]}
            </p>
          </div>
        )}
      </main>

      <Controls
        isMyTurn={isMyTurn}
        isPlaying={gameState.phase === 'playing'}
        wallsLeft={myPlayer?.wallsLeft ?? 0}
        actionMode={actionMode}
        pendingWall={pendingWall}
        onChangeMode={setActionMode}
        onConfirmPendingWall={() => {
          if (pendingWall) handlePlaceWall(pendingWall);
        }}
        onCancelPendingWall={() => setPendingWall(null)}
      />

      {/* Modal Kemenangan */}
      {gameState.phase === 'finished' && winner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hasil Akhir Permainan Quoridor"
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-center">
            <div className="space-y-1">
              <span
                className={`inline-block text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full text-white ${QUORIDOR_COLOR_META[winner.color].dotClass}`}
              >
                Permainan Selesai
              </span>
              <h2 className="text-xl font-extrabold text-[#183B56] pt-1">
                {winner.name} Menang!
              </h2>
              <p className="text-xs text-slate-600">
                Berhasil menyeberangi labirin menuju garis finish dalam {gameState.turnNumber}{' '}
                giliran.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {role === 'host' ? (
                <button
                  type="button"
                  onClick={() => hostRef.current?.hostPlayAgain()}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4"
                >
                  Main Lagi
                </button>
              ) : (
                <p className="flex-1 text-xs text-slate-600 self-center">
                  Menunggu Host memulai ulang...
                </p>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="min-h-[42px] rounded-xl border border-slate-300 text-[#183B56] text-xs font-bold px-4 hover:bg-slate-50"
              >
                Keluar Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
