import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHeader } from '../../components/GameHeader';
import { GameGuideButton, useGameGuideOnStart } from '../../components/GameGuide';
import { getSequenceCues } from '../../audio/gameSoundCues';
import { useGameSounds } from '../../audio/useGameSounds';
import type {
  ConnectionStatus,
  HostGameState,
  SanitizedGameState,
  SequenceWinMode,
  TeamColor,
} from '../../types/game';
import { TEAM_LABELS } from '../../types/game';
import { getTeamsForCount, getValidTargets } from '../../game/rules';
import { isOneEyedJack } from '../../game/deck';
import { SequencePeerHost } from '../../network/peerHost';
import { SequencePeerClient } from '../../network/peerClient';
import {
  getOrCreatePlayerId,
  getRoomCodeFromUrl,
  normalizeRoomCode,
  setSessionPlayerId,
} from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import { LobbyScreen } from '../../components/LobbyScreen';
import { WaitingRoom } from '../../components/WaitingRoom';
import { GameBoard } from '../../components/GameBoard';
import { PlayerHand } from '../../components/PlayerHand';
import { GameSidebar } from '../../components/GameSidebar';
import { GameOverModal } from '../../components/GameOverModal';

const VICTORY_BANNER_STYLE: Record<TeamColor, string> = {
  blue: 'bg-[#1E40AF] border-[#1E3A8A] text-white',
  green: 'bg-[#16A34A] border-[#15803D] text-white',
  red: 'bg-[#DC2626] border-[#991B1B] text-white',
};

interface SequenceAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

export function SequenceApp({ onBackToHome, initialRoomCode: propRoomCode }: SequenceAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<SequencePeerHost | null>(null);
  const clientRef = useRef<SequencePeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [gameState, setGameState] = useState<SanitizedGameState | null>(null);
  useGameSounds(gameState, getSequenceCues);
  useGameGuideOnStart(gameState?.phase === 'playing');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [boardZoomed, setBoardZoomed] = useState(false);
  const [showMobileInfo, setShowMobileInfo] = useState(false);
  const [showGameOverModal, setShowGameOverModal] = useState(false);

  // Jaga layar HP tetap menyala selama berada di dalam room aktif
  useWakeLock(Boolean(gameState));

  const initialRoomCode = useMemo(
    () => propRoomCode ?? getRoomCodeFromUrl(),
    [propRoomCode],
  );

  const teardownNetwork = useCallback(() => {
    if (hostRef.current) {
      hostRef.current.destroy();
      hostRef.current = null;
    }
    if (clientRef.current) {
      clientRef.current.leaveRoom();
      clientRef.current = null;
    }
  }, []);

  const suspendNetworkForUnload = useCallback(() => {
    if (hostRef.current) {
      hostRef.current.suspendForUnload();
      hostRef.current = null;
    }
    if (clientRef.current) {
      clientRef.current.suspendForUnload();
      clientRef.current = null;
    }
  }, []);

  const attachHostInstance = useCallback((hostName: string) => {
    const host = new SequencePeerHost({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onStateChange: (sanitized) => {
        setGameState(sanitized);
        setErrorMessage(null);
      },
      onError: (msg) => {
        setErrorMessage(msg);
      },
      onHostStatePersist: (hostState) => {
        saveGameSession<HostGameState>('sequence', {
          role: 'host',
          playerId: playerIdRef.current,
          roomCode: hostState.roomCode,
          playerName: hostName,
          hostState,
        });
      },
    });
    hostRef.current = host;
    return host;
  }, []);

  const attachClientInstance = useCallback((playerName: string, roomCode: string) => {
    const client = new SequencePeerClient({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onStateChange: (sanitized) => {
        setGameState(sanitized);
        setHostClosedInfo(null);
        setErrorMessage(null);
        saveGameSession<HostGameState>('sequence', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: sanitized.roomCode || roomCode,
          playerName,
        });
      },
      onActionError: (msg) => {
        setErrorMessage(msg);
      },
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('sequence');
        }
        setHostClosedInfo({ reason, canRetry });
      },
    });
    clientRef.current = client;
    return client;
  }, []);

  // Pulihkan sesi tersimpan (jika tab tidak sengaja tertutup/refresh dan tidak ada ?room= di URL)
  useEffect(() => {
    if (!initialRoomCode) {
      const saved = loadGameSession<HostGameState>('sequence');
      if (saved) {
        setErrorMessage(null);
        setHostClosedInfo(null);
        if (saved.playerId) {
          playerIdRef.current = saved.playerId;
          setSessionPlayerId(saved.playerId);
        }
        if (saved.role === 'host') {
          setRole('host');
          const host = attachHostInstance(saved.playerName);
          host.resumeFromSavedState(playerIdRef.current, saved.hostState);
        } else {
          setRole('client');
          const client = attachClientInstance(saved.playerName, saved.roomCode);
          client.connect(saved.roomCode, playerIdRef.current, saved.playerName, {
            autoReconnect: true,
          });
        }
      }
    }

    const onBeforeUnload = () => {
      suspendNetworkForUnload();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      suspendNetworkForUnload();
    };
  }, [initialRoomCode, attachHostInstance, attachClientInstance, suspendNetworkForUnload]);

  // Bersihkan kartu terpilih jika kartu sudah tidak ada di tangan
  useEffect(() => {
    if (!gameState || !selectedCardId) return;
    const stillInHand = gameState.myHand.some((c) => c.id === selectedCardId);
    if (!stillInHand) {
      setSelectedCardId(null);
    }
  }, [gameState, selectedCardId]);

  // Tampilkan banner pemenang terlebih dahulu di atas papan selama 2,5 detik sebelum modal selesai muncul
  useEffect(() => {
    if (gameState?.phase !== 'finished') {
      setShowGameOverModal(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowGameOverModal(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, [gameState?.phase]);

  const handleCreateRoom = useCallback(
    (playerName: string, botCount: 0 | 1 | 2) => {
      teardownNetwork();
      setErrorMessage(null);
      setHostClosedInfo(null);
      setRole('host');

      const host = attachHostInstance(playerName);
      host.start(playerIdRef.current, playerName, botCount);
    },
    [teardownNetwork, attachHostInstance],
  );

  const handleJoinRoom = useCallback(
    (playerName: string, roomCode: string) => {
      const normalized = normalizeRoomCode(roomCode);
      if (!normalized) {
        setErrorMessage('Masukkan kode room 4 angka yang valid (misal: 4821).');
        return;
      }

      teardownNetwork();
      setErrorMessage(null);
      setHostClosedInfo(null);
      setRole('client');

      const client = attachClientInstance(playerName, normalized);
      client.connect(normalized, playerIdRef.current, playerName);
    },
    [teardownNetwork, attachClientInstance],
  );

  const handleLeaveRoom = useCallback(() => {
    clearGameSession('sequence');
    teardownNetwork();
    setRole(null);
    setGameState(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
    setSelectedCardId(null);
    setBoardZoomed(false);
    setShowMobileInfo(false);
  }, [teardownNetwork]);

  const handleGoHome = useCallback(() => {
    clearGameSession('sequence');
    teardownNetwork();
    onBackToHome();
  }, [teardownNetwork, onBackToHome]);

  const handleSelectTeam = useCallback(
    (team: TeamColor) => {
      setErrorMessage(null);
      if (role === 'host') hostRef.current?.hostSelectTeam(team);
      else if (role === 'client') clientRef.current?.selectTeam(team);
    },
    [role],
  );

  const handleSetTeamCount = useCallback((teamCount: 2 | 3) => {
    setErrorMessage(null);
    hostRef.current?.hostSetTeamCount(teamCount);
  }, []);

  const handleSetWinMode = useCallback((mode: SequenceWinMode) => {
    setErrorMessage(null);
    hostRef.current?.hostSetWinMode(mode);
  }, []);

  const handleAutoBalance = useCallback(() => {
    setErrorMessage(null);
    hostRef.current?.hostAutoBalanceTeams();
  }, []);

  const handleAddBot = useCallback(() => {
    setErrorMessage(null);
    hostRef.current?.hostAddBot();
  }, []);

  const handleRemoveBot = useCallback((botId: string) => {
    setErrorMessage(null);
    hostRef.current?.hostRemoveBot(botId);
  }, []);

  const handleStartGame = useCallback(() => {
    setErrorMessage(null);
    hostRef.current?.hostStartGame();
  }, []);

  const handlePlayCard = useCallback(
    (row: number, col: number) => {
      if (!selectedCardId) return;
      setErrorMessage(null);
      if (role === 'host') {
        hostRef.current?.hostPlayCard(selectedCardId, row, col);
      } else if (role === 'client') {
        clientRef.current?.playCard(selectedCardId, row, col);
      }
      setSelectedCardId(null);
    },
    [role, selectedCardId],
  );

  const handleExchangeDeadCard = useCallback(
    (cardId: string) => {
      setErrorMessage(null);
      if (role === 'host') hostRef.current?.hostExchangeDeadCard(cardId);
      else if (role === 'client') clientRef.current?.exchangeDeadCard(cardId);
      if (selectedCardId === cardId) {
        setSelectedCardId(null);
      }
    },
    [role, selectedCardId],
  );

  const handlePassTurn = useCallback(() => {
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostPassTurn();
    else if (role === 'client') clientRef.current?.passTurn();
  }, [role]);

  const handleReturnToWaitingRoom = useCallback(() => {
    setErrorMessage(null);
    hostRef.current?.hostReturnToWaitingRoom();
  }, []);

  // Hitung kotak valid yang disorot berdasarkan kartu yang dipilih di tangan
  const myPlayer = gameState?.players.find((p) => p.id === gameState.myPlayerId) ?? null;
  const isMyTurn =
    Boolean(gameState) &&
    gameState?.phase === 'playing' &&
    gameState.currentTurnPlayerId === gameState.myPlayerId;

  const selectedCard = useMemo(
    () => gameState?.myHand.find((c) => c.id === selectedCardId) ?? null,
    [gameState, selectedCardId],
  );

  const validTargets = useMemo(() => {
    if (!gameState || !selectedCard || !myPlayer) return [];
    return getValidTargets(gameState.board, selectedCard, myPlayer.team);
  }, [gameState, selectedCard, myPlayer]);

  const highlightMode = useMemo<'place' | 'remove' | null>(() => {
    if (!selectedCard || validTargets.length === 0) return null;
    return isOneEyedJack(selectedCard) ? 'remove' : 'place';
  }, [selectedCard, validTargets.length]);

  // Layar Lobby awal
  if (!gameState) {
    return (
      <LobbyScreen
        initialRoomCode={initialRoomCode}
        connectionStatus={connectionStatus}
        statusDetail={statusDetail}
        errorMessage={errorMessage}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onClearError={() => setErrorMessage(null)}
        onBackToHome={handleGoHome}
      />
    );
  }

  // Modal pemberitahuan jika Host keluar atau gagal reconnect
  const hostDisconnectedOverlay = hostClosedInfo && (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 shadow-lg p-6 space-y-4">
        <div className="space-y-1.5">
          <span className="inline-block text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-red-100 text-red-800">
            Koneksi Terputus
          </span>
          <h2 className="text-lg font-bold text-[#183B56]">
            {hostClosedInfo.canRetry ? 'Koneksi ke Host Terputus' : 'Host Keluar dari Room'}
          </h2>
          <p className="text-sm text-slate-600">{hostClosedInfo.reason}</p>
        </div>
        <div className="flex flex-col gap-2">
          {hostClosedInfo.canRetry && (
            <button
              type="button"
              onClick={() => {
                setHostClosedInfo(null);
                clientRef.current?.reconnectNow();
              }}
              className="w-full min-h-[44px] rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white text-sm font-semibold py-2.5 px-4 transition-colors"
            >
              Coba Sambung Lagi
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className={`w-full min-h-[44px] rounded-lg text-sm font-semibold py-2.5 px-4 transition-colors ${
              hostClosedInfo.canRetry
                ? 'border border-slate-300 text-[#183B56] hover:bg-slate-50'
                : 'bg-[#183B56] hover:bg-[#122D42] text-white'
            }`}
          >
            Keluar Room
          </button>
        </div>
      </div>
    </div>
  );

  // Banner reconnecting otomatis untuk Host maupun Client
  const reconnectBanner =
    !hostClosedInfo &&
    ((role === 'client' &&
      (connectionStatus === 'connecting' || connectionStatus === 'disconnected')) ||
      (role === 'host' &&
        (connectionStatus === 'connecting' ||
          connectionStatus === 'disconnected' ||
          connectionStatus === 'error'))) ? (
      <div className="shrink-0 max-w-7xl w-full mx-auto px-2.5 sm:px-4 pt-2">
        <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-amber-950 font-medium">
          <span>
            {statusDetail ||
              (role === 'host'
                ? 'Menyambung ulang server room...'
                : 'Menyambung ulang ke Host secara otomatis...')}
          </span>
          <button
            type="button"
            onClick={() => {
              if (role === 'host') hostRef.current?.reconnectHostNow();
              else clientRef.current?.reconnectNow();
            }}
            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
          >
            Sambung Sekarang
          </button>
        </div>
      </div>
    ) : null;

  // Layar Ruang Tunggu
  if (gameState.phase === 'waiting') {
    return (
      <>
        {reconnectBanner}
        <WaitingRoom
          state={gameState}
          isHost={role === 'host'}
          connectionStatus={connectionStatus}
          errorMessage={errorMessage}
          onSelectTeam={handleSelectTeam}
          onSetTeamCount={handleSetTeamCount}
          onSetWinMode={handleSetWinMode}
          onAutoBalance={handleAutoBalance}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onBackToHome={handleGoHome}
        />
        {hostDisconnectedOverlay}
      </>
    );
  }

  // Layar Permainan Utama (single-viewport di HP, 2 kolom di desktop)
  const disconnectedPlayers = gameState.players.filter((p) => !p.connected);
  const currentTurnPlayer = gameState.players.find(
    (p) => p.id === gameState.currentTurnPlayerId,
  );
  const teams = getTeamsForCount(gameState.teamCount);

  return (
    <div className="game-table h-[100dvh] lg:h-auto lg:min-h-screen flex flex-col overflow-hidden lg:overflow-visible" data-game="sequence">
      <GameHeader
        title="Sequence"
        room={gameState.roomCode}
        details={myPlayer ? `${myPlayer.name} · ${TEAM_LABELS[myPlayer.team]}` : undefined}
        connection={connectionStatus}
        onBack={handleGoHome}
        onInfo={() => setShowMobileInfo(true)}
        onLeave={handleLeaveRoom}
        leaveLabel={role === 'host' ? 'Tutup Room' : 'Keluar'}
      />

      {/* Banner reconnecting otomatis untuk Host maupun Client */}
      {reconnectBanner}

      {/* Banner peringatan jika ada pemain terputus atau error validasi */}
      {(errorMessage || disconnectedPlayers.length > 0) && (
        <div className="shrink-0 max-w-7xl w-full mx-auto px-2.5 sm:px-4 pt-2 space-y-1.5">
          {disconnectedPlayers.length > 0 && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] sm:text-xs text-amber-900 font-medium">
              Pemain terputus:{' '}
              {disconnectedPlayers.map((p) => p.name).join(', ')}. Gabung kembali dengan
              kode {gameState.roomCode}.
            </div>
          )}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] sm:text-xs text-red-800 font-medium"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-700 font-bold px-1 hover:underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}
        </div>
      )}

      {/* Banner pengumuman pemenang / seri sebelum modal ringkasan muncul */}
      {gameState.phase === 'finished' && !showGameOverModal && (
        <div className="shrink-0 max-w-7xl w-full mx-auto px-2.5 sm:px-4 pt-2">
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border-2 px-4 py-2.5 shadow-md flex items-center justify-between gap-3 ${
              gameState.winnerTeam
                ? VICTORY_BANNER_STYLE[gameState.winnerTeam]
                : 'bg-slate-700 border-slate-900 text-white'
            }`}
          >
            <div>
              <p className="text-sm sm:text-base font-extrabold tracking-wide uppercase">
                {gameState.winnerTeam
                  ? `${TEAM_LABELS[gameState.winnerTeam]} Menang!`
                  : 'Pertandingan Seri!'}
              </p>
              <p className="text-xs opacity-90">
                {gameState.winMode === 'exhaust'
                  ? gameState.finishReason === 'board_full'
                    ? 'Papan penuh — pemenang ditentukan dari skor Sequence terbanyak.'
                    : gameState.finishReason === 'cards_exhausted'
                      ? 'Seluruh kartu habis — pemenang ditentukan dari skor Sequence terbanyak.'
                      : 'Tidak ada langkah tersisa — pemenang ditentukan dari skor Sequence terbanyak.'
                  : `Berhasil menyelesaikan ${gameState.targetSequences} Sequence.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGameOverModal(true)}
              className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              Lanjut
            </button>
          </div>
        </div>
      )}

      {/* Konten Utama: di HP papan fleksibel di tengah + kartu menempel di bawah; di desktop grid 2 kolom */}
      <main className="flex-1 min-h-0 flex flex-col overflow-visible lg:block max-w-7xl w-full mx-auto lg:px-4 lg:py-4">
        <div className="flex-1 min-h-0 flex flex-col overflow-visible lg:grid lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-4 lg:items-start">
          {/* Kolom Utama: Papan 10x10 + Kartu Tangan */}
          <div className="flex-1 min-h-0 flex flex-col overflow-visible lg:space-y-3">
            <div
              className={
                boardZoomed
                  ? 'flex-1 min-h-0 flex overflow-auto items-start justify-start px-1 py-1 lg:block lg:p-0'
                  : 'sequence-board-fit flex-1 min-h-0 flex items-center justify-center px-1.5 py-1.5 lg:block lg:p-0'
              }
            >
              <GameBoard
                board={gameState.board}
                sequences={gameState.sequences}
                validTargets={validTargets}
                highlightMode={highlightMode}
                lastMove={gameState.lastMove}
                disabled={!isMyTurn}
                zoomed={boardZoomed}
                onCellClick={handlePlayCard}
              />
            </div>

            {myPlayer && (
              <PlayerHand
                board={gameState.board}
                hand={gameState.myHand}
                myTeam={myPlayer.team}
                isMyTurn={isMyTurn}
                currentTurnPlayer={
                  currentTurnPlayer
                    ? { name: currentTurnPlayer.name, team: currentTurnPlayer.team }
                    : null
                }
                isFinished={gameState.phase === 'finished'}
                teamScores={teams.map((team) => ({
                  team,
                  count: gameState.sequences.filter((s) => s.team === team).length,
                }))}
                targetSequences={gameState.targetSequences}
                winMode={gameState.winMode}
                deckCount={gameState.deckCount}
                boardZoomed={boardZoomed}
                onToggleBoardZoom={() => setBoardZoomed((z) => !z)}
                selectedCardId={selectedCardId}
                hasExchangedDeadCardThisTurn={gameState.hasExchangedDeadCardThisTurn}
                validTargetCount={validTargets.length}
                onSelectCard={setSelectedCardId}
                onExchangeDeadCard={handleExchangeDeadCard}
                onPassTurn={handlePassTurn}
              />
            )}
          </div>

          {/* Sidebar Informasi Permainan (Desktop) */}
          <div className="hidden lg:block">
            <GameSidebar state={gameState} />
          </div>
        </div>
      </main>

      {/* Bottom Sheet Info & Log Permainan (HP) */}
      {showMobileInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info dan Log Permainan"
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex items-end"
          onClick={() => setShowMobileInfo(false)}
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-2xl bg-[#F4F6FA] border-t border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#183B56]">Info & Log Permainan</h2>
                {myPlayer && (
                  <p className="text-[11px] text-slate-500">
                    Anda bermain sebagai <strong>{myPlayer.name}</strong> (
                    {TEAM_LABELS[myPlayer.team]})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowMobileInfo(false)}
                className="px-3 py-1.5 rounded-lg bg-[#183B56] text-white text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <GameGuideButton inInfo className="w-full" />
              <GameSidebar state={gameState} />
            </div>
          </div>
        </div>
      )}

      {gameState.phase === 'finished' && showGameOverModal && (
        <GameOverModal
          state={gameState}
          isHost={role === 'host'}
          onReturnToWaitingRoom={handleReturnToWaitingRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {hostDisconnectedOverlay}
    </div>
  );
}
