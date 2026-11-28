import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { GameGuideButton, useGameGuideOnStart } from '../../components/GameGuide';
import type { ConnectionStatus } from '../../types/game';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import { MarrakechActivityLog } from './components/MarrakechActivityLog';
import { MarrakechBoard } from './components/MarrakechBoard';
import { MarrakechControls } from './components/MarrakechControls';
import { MarrakechLobby } from './components/MarrakechLobby';
import { MarrakechPlayerPanel } from './components/MarrakechPlayerPanel';
import { areCoordsAdjacent, getStartingRugs, isLegalRugPlacement } from './gameEngine';
import {
  MarrakechPeerClient,
  MarrakechPeerHost,
  buildMRKShareUrl,
  normalizeMRKRoomCode,
} from './p2pManager';
import {
  MARRAKECH_COLOR_META,
  type Coord,
  type Direction,
  type MarrakechState,
} from './types';

interface MarrakechAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

export function MarrakechApp({
  onBackToHome,
  initialRoomCode = '',
}: MarrakechAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<MarrakechPeerHost | null>(null);
  const clientRef = useRef<MarrakechPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);
  const [botCount, setBotCount] = useState<number>(3);
  const [fastModeForTwo, setFastModeForTwo] = useState<boolean>(false);

  const [gameState, setGameState] = useState<MarrakechState | null>(null);
  useGameGuideOnStart(gameState?.phase === 'playing');
  const [firstCell, setFirstCell] = useState<Coord | null>(null);
  const [secondCell, setSecondCell] = useState<Coord | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);
  const [showMobileInfo, setShowMobileInfo] = useState(false);

  // Jaga layar HP tetap menyala saat berada dalam room aktif
  useWakeLock(Boolean(gameState));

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
    const host = new MarrakechPeerHost({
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
        saveGameSession<MarrakechState>('marrakech', {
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
    const client = new MarrakechPeerClient({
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
        saveGameSession<MarrakechState>('marrakech', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: nextState.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('marrakech');
        }
        setHostClosedInfo({ reason, canRetry });
      },
    });
    clientRef.current = client;
    return client;
  }, []);

  useEffect(() => {
    const handlePageHide = () => {
      suspendForUnload();
    };
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pagehide', handlePageHide);
      suspendForUnload();
    };
  }, [suspendForUnload]);

  // Pulihkan sesi Marrakech terakhir jika browser sempat refresh/terkunci
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<MarrakechState>('marrakech');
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

  // Reset pilihan preview karpet ketika fase giliran berubah
  useEffect(() => {
    if (!gameState || gameState.turnPhase !== 'PLACE_RUG') {
      setFirstCell(null);
      setSecondCell(null);
    }
  }, [gameState?.turnPhase, gameState?.currentTurnIndex, gameState]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startQuickSoloVsBot(playerIdRef.current, cleanName, botCount, fastModeForTwo);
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
    host.startP2P(playerIdRef.current, cleanName, fastModeForTwo);
  };

  const handleSubmitJoin = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    const normalized = normalizeMRKRoomCode(roomCodeInput);
    if (!cleanName) {
      setErrorMessage('Masukkan nama Anda terlebih dahulu.');
      return;
    }
    if (!normalized) {
      setErrorMessage('Masukkan kode room yang valid (misal: MRK-4821).');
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
    clearGameSession('marrakech');
    setRole(null);
    setGameState(null);
    setFirstCell(null);
    setSecondCell(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
    setShowMobileInfo(false);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('marrakech');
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

  const handleChooseDirection = (dir: Direction) => {
    if (role === 'host') {
      hostRef.current?.hostChooseDirection(dir);
    } else {
      clientRef.current?.chooseDirection(dir);
    }
  };

  const handleRollDice = () => {
    if (role === 'host') {
      hostRef.current?.hostRollDice();
    } else {
      clientRef.current?.rollDice();
    }
  };

  const handlePlaceRug = (c1: Coord, c2: Coord) => {
    if (role === 'host') {
      hostRef.current?.hostPlaceRug(c1, c2);
    } else {
      clientRef.current?.placeRug(c1, c2);
    }
    setFirstCell(null);
    setSecondCell(null);
  };

  const handleSelectCell = (coord: Coord) => {
    if (!gameState) return;
    if (!firstCell) {
      setFirstCell(coord);
      setSecondCell(null);
      return;
    }

    if (firstCell.r === coord.r && firstCell.c === coord.c) {
      setFirstCell(null);
      setSecondCell(null);
      return;
    }

    if (
      areCoordsAdjacent(firstCell, coord) &&
      isLegalRugPlacement(gameState.board, gameState.assam, firstCell, coord).ok
    ) {
      setSecondCell(coord);
    } else {
      setFirstCell(coord);
      setSecondCell(null);
    }
  };

  const reconnectBanner =
    gameState && connectionStatus !== 'connected' ? (
      <div className="shrink-0 max-w-6xl w-full mx-auto px-3 pt-2">
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900 font-medium"
        >
          <span>
            {statusDetail ||
              (connectionStatus === 'connecting'
                ? 'Menyambung ulang koneksi...'
                : 'Koneksi terputus.')}
          </span>
          <button
            type="button"
            onClick={handleManualReconnect}
            className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold"
          >
            Sambung Sekarang
          </button>
        </div>
      </div>
    ) : null;

  // 1. Lobby
  if (!gameState) {
    return (
      <MarrakechLobby
        lobbyMode={lobbyMode}
        onLobbyModeChange={(m) => {
          setLobbyMode(m);
          setErrorMessage(null);
        }}
        playerName={playerName}
        onPlayerNameChange={setPlayerName}
        roomCodeInput={roomCodeInput}
        onRoomCodeChange={setRoomCodeInput}
        botCount={botCount}
        onBotCountChange={setBotCount}
        fastModeForTwo={fastModeForTwo}
        onFastModeChange={setFastModeForTwo}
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
    const shareUrl = buildMRKShareUrl(gameState.roomCode);
    const rugsPerPlayer = getStartingRugs(
      Math.max(2, gameState.players.length),
      gameState.fastModeForTwo,
    );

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
                MARRAKECH
              </button>
              <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded">
                {gameState.roomCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20"
            >
              {role === 'host' ? 'Tutup Room' : 'Keluar'}
            </button>
            <GameGuideButton />
          </div>
        </header>

        {reconnectBanner}

        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Kode Room Marrakech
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
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gameState.fastModeForTwo}
                  onChange={(e) =>
                    hostRef.current?.hostUpdateSettings({
                      fastModeForTwo: e.target.checked,
                    })
                  }
                  className="mt-0.5 rounded border-slate-300 text-[#183B56]"
                />
                <span className="text-xs text-slate-700 leading-snug">
                  <strong className="text-[#183B56]">Mode Cepat 2 Pemain (15 Karpet)</strong>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Karpet awal saat ini: {rugsPerPlayer} karpet/pemain, modal 30 Dirham.
                  </span>
                </span>
              </label>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
                  Pemain ({gameState.players.length}/4)
                </h2>
                {role === 'host' && gameState.players.length < 4 && (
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
                  const meta = MARRAKECH_COLOR_META[p.color];
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-3 h-3 rounded-sm shrink-0 ${meta.bg}`} />
                        <span className="text-xs sm:text-sm font-bold text-[#183B56] truncate">
                          {p.name}
                        </span>
                        {p.id === playerIdRef.current && (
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
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${meta.badge}`}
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
                disabled={gameState.players.length < 2}
                onClick={() => hostRef.current?.hostStartGame()}
                className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] disabled:opacity-50 text-white text-sm font-bold py-2.5 transition-colors"
              >
                {gameState.players.length < 2
                  ? 'Minimal 2 Pemain untuk Mulai'
                  : 'Mulai Permainan'}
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

  // 3. Playing / Finished Screen
  const myId = playerIdRef.current;
  const myPlayer = gameState.players.find((p) => p.id === myId) ?? null;
  const activePlayer = gameState.players[gameState.currentTurnIndex] ?? null;
  const isMyTurn =
    gameState.phase === 'playing' && activePlayer?.id === myId;

  const recentLogs = [...gameState.logs].slice(-3).reverse();

  return (
    <div className="h-[100dvh] lg:h-auto lg:min-h-screen flex flex-col overflow-hidden lg:overflow-visible bg-[#F4F6FA]">
      <header className="shrink-0 bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleGoHome}
              title="Kembali ke Beranda"
              className="font-bold tracking-tight text-sm sm:text-base hover:opacity-85 transition-opacity"
            >
              MARRAKECH
            </button>
            <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded shrink-0">
              {gameState.roomCode}
            </span>
            {myPlayer && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-white/10 px-2.5 py-0.5 rounded truncate">
                <span
                  className={`w-2.5 h-2.5 rounded-sm ${MARRAKECH_COLOR_META[myPlayer.color].bg}`}
                />
                {myPlayer.name} — {myPlayer.dirhams} Dirham
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-400'
                    : connectionStatus === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-red-400'
                }`}
              />
              <span className="hidden sm:inline">
                {connectionStatus === 'connected' ? 'Terhubung' : 'Menghubungkan'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => setShowMobileInfo(true)}
              className="lg:hidden text-xs font-semibold px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 transition-colors"
            >
              Info
            </button>
            <GameGuideButton className="hidden lg:inline-flex" />

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors"
            >
              {role === 'host' ? 'Tutup Room' : 'Keluar'}
            </button>
          </div>
        </div>
      </header>

      {reconnectBanner}

      {errorMessage && (
        <div className="shrink-0 max-w-7xl w-full mx-auto px-3 pt-2">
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

      <main className="flex-1 min-h-0 flex flex-col lg:block max-w-7xl w-full mx-auto lg:px-4 lg:py-4">
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-4 lg:items-start">
          <div className="flex-1 min-h-0 flex flex-col lg:space-y-3">
            {/* Strip pemain ringkas (HP) agar koin Dirham & sisa karpet selalu terlihat */}
            <div className="lg:hidden shrink-0 bg-white border-b border-slate-200 px-2 py-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {gameState.players.map((p, idx) => {
                const meta = MARRAKECH_COLOR_META[p.color];
                const isTurn =
                  gameState.phase === 'playing' &&
                  idx === gameState.currentTurnIndex &&
                  !p.eliminated;
                return (
                  <div
                    key={p.id}
                    className={[
                      'flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[11px] min-w-0',
                      p.eliminated
                        ? 'bg-slate-100 border-slate-200 opacity-55 line-through'
                        : isTurn
                          ? 'bg-amber-50 border-amber-400 font-bold text-[#183B56]'
                          : 'bg-slate-50 border-slate-200 text-slate-700',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${meta.bg}`} />
                      <span className="truncate font-semibold">{p.name}</span>
                    </div>
                    <span className="shrink-0 font-bold text-[#183B56] tabular-nums">
                      {p.dirhams}D·{p.rugsLeft}K
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center p-1.5 sm:p-2 lg:p-0">
              <MarrakechBoard
                state={gameState}
                myPlayerId={myId}
                isMyTurn={isMyTurn}
                firstCell={firstCell}
                secondCell={secondCell}
                onSelectCell={handleSelectCell}
              />
            </div>

            {/* Feed aktivitas langsung di layar utama (HP) agar info injak karpet & sewa selalu tampak */}
            <div
              aria-label="Aktivitas Terbaru"
              className="lg:hidden shrink-0 bg-white border-t border-slate-200 px-2.5 py-1.5 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Aktivitas Terbaru
                </span>
                <button
                  type="button"
                  onClick={() => setShowMobileInfo(true)}
                  className="text-[10px] font-bold text-[#183B56] hover:underline"
                >
                  Lihat Semua
                </button>
              </div>
              <div className="space-y-0.5 max-h-[54px] overflow-y-auto">
                {recentLogs.map((line, idx) => {
                  const isBankrupt = line.includes('BANGKRUT');
                  const isRent = line.includes('bayar sewa');
                  return (
                    <p
                      key={idx}
                      className={[
                        'text-[11px] leading-snug rounded px-1.5 py-0.5',
                        idx === 0 ? 'font-bold break-words' : 'opacity-80 truncate',
                        isBankrupt
                          ? 'bg-red-50 text-red-800 border border-red-200'
                          : isRent
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : 'text-slate-700',
                      ].join(' ')}
                      title={line}
                    >
                      {line}
                    </p>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0">
              <MarrakechControls
                state={gameState}
                isMyTurn={isMyTurn}
                firstCell={firstCell}
                secondCell={secondCell}
                onChooseDirection={handleChooseDirection}
                onRollDice={handleRollDice}
                onConfirmRug={() => {
                  if (firstCell && secondCell) {
                    handlePlaceRug(firstCell, secondCell);
                  }
                }}
                onResetRugSelection={() => {
                  setFirstCell(null);
                  setSecondCell(null);
                }}
              />
            </div>
          </div>

          <aside className="hidden lg:block space-y-3">
            <MarrakechPlayerPanel state={gameState} myPlayerId={myId} />
            <MarrakechActivityLog logs={gameState.logs} />
          </aside>
        </div>
      </main>

      {/* Bottom Sheet Info, Pemain & Log (HP) */}
      {showMobileInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info Pemain dan Log Marrakech"
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex items-end"
          onClick={() => setShowMobileInfo(false)}
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-2xl bg-[#F4F6FA] border-t border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#183B56]">Pemain & Log Aktivitas</h2>
              <button
                type="button"
                onClick={() => setShowMobileInfo(false)}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-[#183B56]"
              >
                Tutup
              </button>
            </div>
            <div className="p-3 overflow-y-auto space-y-3">
              <GameGuideButton inInfo className="w-full" />
              <MarrakechPlayerPanel state={gameState} myPlayerId={myId} />
              <MarrakechActivityLog logs={gameState.logs} />
            </div>
          </div>
        </div>
      )}

      {/* Modal Skor Akhir Pertandingan */}
      {gameState.phase === 'finished' && gameState.standings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hasil Akhir Permainan Marrakech"
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="text-center space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Permainan Marrakech Selesai
              </p>
              <h2 className="text-xl font-extrabold text-[#183B56]">
                Pemenang:{' '}
                {gameState.standings[0]?.name ?? 'Pemain'} (
                {gameState.standings[0]?.totalScore ?? 0} Poin)
              </h2>
            </div>

            <div className="space-y-2">
              {gameState.standings.map((row, rank) => {
                const meta = MARRAKECH_COLOR_META[row.color];
                return (
                  <div
                    key={row.playerId}
                    className={[
                      'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs',
                      rank === 0
                        ? 'bg-amber-50 border-amber-300 font-bold'
                        : 'bg-slate-50 border-slate-200',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#183B56] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {rank + 1}
                      </span>
                      <span className={`w-3 h-3 rounded-sm shrink-0 ${meta.bg}`} />
                      <div className="min-w-0">
                        <p className="text-[#183B56] font-bold truncate">{row.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.eliminated
                            ? 'Bangkrut'
                            : `${row.dirhams} Dirham + ${row.visibleTiles} petak`}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-[#183B56] tabular-nums shrink-0">
                      {row.totalScore} poin
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              {role === 'host' ? (
                <button
                  type="button"
                  onClick={() => hostRef.current?.hostPlayAgain()}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4 py-2 transition-colors"
                >
                  Main Lagi
                </button>
              ) : (
                <p className="flex-1 text-center text-xs text-slate-600 py-2">
                  Menunggu Host memulai ulang...
                </p>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#183B56] text-xs font-bold px-4 py-2 transition-colors"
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
