import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ConnectionStatus } from '../../types/game';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import { DominoBoard } from './DominoBoard';
import { DominoHand } from './DominoHand';
import { DominoTileView } from './DominoTileView';
import {
  DominoPeerHost,
  buildDominoShareUrl,
  normalizeDominoRoomCode,
} from './peerHost';
import { DominoPeerClient } from './peerClient';
import { canStartDominoGame } from './rules';
import {
  DOMINO_TEAM_LABELS,
  type DominoHostState,
  type DominoMode,
  type DominoSanitizedState,
  type DominoSide,
} from './types';

interface DominoAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

const TARGET_SCORE_OPTIONS = [50, 100, 150, 1] as const;

export function DominoApp({ onBackToHome, initialRoomCode = '' }: DominoAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<DominoPeerHost | null>(null);
  const clientRef = useRef<DominoPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [selectedMode, setSelectedMode] = useState<DominoMode>('team2v2');
  const [soloPlayerCount, setSoloPlayerCount] = useState<number>(4);
  const [targetScore, setTargetScore] = useState<number>(100);

  const [gameState, setGameState] = useState<DominoSanitizedState | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);
  const [showMobileInfo, setShowMobileInfo] = useState(false);

  // Jaga layar tetap menyala saat berada dalam room aktif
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
    const host = new DominoPeerHost({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onStateChange: (sanitized) => {
        setGameState(sanitized);
        setErrorMessage(null);
      },
      onError: (msg) => setErrorMessage(msg),
      onHostStatePersist: (hostState) => {
        saveGameSession<DominoHostState>('domino', {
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
    const client = new DominoPeerClient({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onAssignedPlayerId: (assignedId) => {
        playerIdRef.current = assignedId;
        setSessionPlayerId(assignedId);
      },
      onStateChange: (sanitized) => {
        setGameState(sanitized);
        setHostClosedInfo(null);
        setErrorMessage(null);
        saveGameSession<DominoHostState>('domino', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: sanitized.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('domino');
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

  // Pulihkan sesi Domino yang tersimpan jika HP sempat refresh/kunci layar
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<DominoHostState>('domino');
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

  // Bersihkan pilihan kartu jika tidak lagi di tangan atau bukan giliran kita
  useEffect(() => {
    if (!gameState) {
      setSelectedTileId(null);
      return;
    }
    if (selectedTileId && !gameState.myHand.some((t) => t.id === selectedTileId)) {
      setSelectedTileId(null);
    }
  }, [gameState, selectedTileId]);

  const handleStartBotMatch = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startQuickBotMatch(
      playerIdRef.current,
      cleanName,
      selectedMode,
      selectedMode === 'team2v2' ? 4 : soloPlayerCount,
      targetScore,
    );
  };

  const handleCreateRoom = (e: FormEvent) => {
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
    host.startP2P(playerIdRef.current, cleanName, selectedMode, targetScore);
  };

  const handleJoinRoom = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    const normalizedCode = normalizeDominoRoomCode(roomCodeInput);
    if (!cleanName) {
      setErrorMessage('Masukkan nama Anda terlebih dahulu.');
      return;
    }
    if (!normalizedCode) {
      setErrorMessage('Masukkan kode room Domino yang valid (misal: DOM-4821).');
      return;
    }

    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('client');

    const client = attachClientInstance(cleanName, normalizedCode);
    client.connect(normalizedCode, playerIdRef.current, cleanName);
  };

  const handleLeaveRoom = () => {
    teardown();
    clearGameSession('domino');
    setRole(null);
    setGameState(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
    setShowMobileInfo(false);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('domino');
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

  const handlePlayTile = (tileId: string, side: DominoSide) => {
    if (role === 'host') {
      hostRef.current?.hostPlayTile(tileId, side);
    } else {
      clientRef.current?.playTile(tileId, side);
    }
    setSelectedTileId(null);
  };

  const handleDrawTile = () => {
    if (role === 'host') {
      hostRef.current?.hostDrawTile();
    } else {
      clientRef.current?.drawTile();
    }
  };

  const handlePassTurn = () => {
    if (role === 'host') {
      hostRef.current?.hostPassTurn();
    } else {
      clientRef.current?.passTurn();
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
                : 'Koneksi sedang terputus.')}
          </span>
          <button
            type="button"
            onClick={handleManualReconnect}
            className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold transition-colors"
          >
            Sambung Sekarang
          </button>
        </div>
      </div>
    ) : null;

  // 1. Layar Lobby Domino
  if (!gameState) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
        <header className="bg-[#183B56] text-white border-b border-[#122D42]">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleGoHome}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors"
              >
                ← Beranda
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight">DOMINO</h1>
                <p className="text-[11px] text-slate-300">
                  Double-Six • Solo (2–4 Pemain) & Tim 2 vs 2
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-lg w-full mx-auto px-4 py-6 sm:py-8 space-y-5">
          {hostClosedInfo && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-800 space-y-2">
              <p className="font-semibold">{hostClosedInfo.reason}</p>
              {hostClosedInfo.canRetry && (
                <button
                  type="button"
                  onClick={handleManualReconnect}
                  className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
                >
                  Coba Sambung Ulang
                </button>
              )}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">
              {(
                [
                  { id: 'bot', label: 'Main vs Bot' },
                  { id: 'create', label: 'Buat Room' },
                  { id: 'join', label: 'Gabung Room' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLobbyMode(tab.id);
                    setErrorMessage(null);
                  }}
                  className={[
                    'py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors',
                    lobbyMode === tab.id
                      ? 'border-[#183B56] text-[#183B56] bg-white'
                      : 'border-transparent text-slate-500 hover:text-[#183B56]',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={
                lobbyMode === 'bot'
                  ? handleStartBotMatch
                  : lobbyMode === 'create'
                    ? handleCreateRoom
                    : handleJoinRoom
              }
              className="p-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="domino-player-name"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Nama Pemain
                </label>
                <input
                  id="domino-player-name"
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={20}
                  placeholder={lobbyMode === 'bot' ? 'Misal: Andi (opsional)' : 'Masukkan nama Anda'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#183B56] focus:outline-none focus:ring-2 focus:ring-[#183B56]"
                />
              </div>

              {lobbyMode === 'join' ? (
                <div>
                  <label
                    htmlFor="domino-room-code"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Kode Room Domino
                  </label>
                  <input
                    id="domino-room-code"
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="Contoh: DOM-4821"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase text-[#183B56] focus:outline-none focus:ring-2 focus:ring-[#183B56]"
                  />
                </div>
              ) : (
                <>
                  {/* Pilih Mode Solo atau Tim 2 vs 2 */}
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                      Mode Permainan
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMode('solo')}
                        className={[
                          'rounded-xl border p-3 text-left transition-colors',
                          selectedMode === 'solo'
                            ? 'border-[#183B56] bg-[#183B56] text-white'
                            : 'border-slate-200 bg-slate-50 text-[#183B56] hover:bg-slate-100',
                        ].join(' ')}
                      >
                        <p className="text-xs sm:text-sm font-extrabold">Solo (Individu)</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            selectedMode === 'solo' ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          2–4 pemain bebas
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedMode('team2v2')}
                        className={[
                          'rounded-xl border p-3 text-left transition-colors',
                          selectedMode === 'team2v2'
                            ? 'border-[#183B56] bg-[#183B56] text-white'
                            : 'border-slate-200 bg-slate-50 text-[#183B56] hover:bg-slate-100',
                        ].join(' ')}
                      >
                        <p className="text-xs sm:text-sm font-extrabold">Tim 2 vs 2</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            selectedMode === 'team2v2' ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          Tim Biru vs Tim Hijau
                        </p>
                      </button>
                    </div>
                  </div>

                  {lobbyMode === 'bot' && selectedMode === 'solo' && (
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                        Jumlah Pemain (Anda + Bot)
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {[2, 3, 4].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSoloPlayerCount(cnt)}
                            className={[
                              'py-2 rounded-xl border text-xs font-bold transition-colors',
                              soloPlayerCount === cnt
                                ? 'bg-[#183B56] border-[#183B56] text-white'
                                : 'bg-white border-slate-300 text-[#183B56] hover:bg-slate-50',
                            ].join(' ')}
                          >
                            {cnt} Pemain
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                      Target Poin Menang
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {TARGET_SCORE_OPTIONS.map((scoreOpt) => (
                        <button
                          key={scoreOpt}
                          type="button"
                          onClick={() => setTargetScore(scoreOpt)}
                          className={[
                            'py-2 rounded-xl border text-xs font-bold transition-colors',
                            targetScore === scoreOpt
                              ? 'bg-[#183B56] border-[#183B56] text-white'
                              : 'bg-white border-slate-300 text-[#183B56] hover:bg-slate-50',
                          ].join(' ')}
                        >
                          {scoreOpt === 1 ? '1 Ronde' : `${scoreOpt} Poin`}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
                >
                  {errorMessage}
                </p>
              )}

              {connectionStatus === 'connecting' && (
                <p className="text-xs text-slate-600 font-medium text-center">
                  {statusDetail || 'Menghubungkan...'}
                </p>
              )}

              <button
                type="submit"
                disabled={connectionStatus === 'connecting'}
                className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] disabled:opacity-60 text-white text-sm font-bold py-2.5 px-4 transition-colors"
              >
                {lobbyMode === 'bot'
                  ? selectedMode === 'team2v2'
                    ? 'Mulai Tim 2 vs 2 (vs Bot)'
                    : `Mulai Solo (${soloPlayerCount} Pemain)`
                  : lobbyMode === 'create'
                    ? 'Buat Room Domino'
                    : 'Gabung ke Room'}
              </button>
            </form>
          </div>

          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
              Ringkasan Aturan Domino
            </h2>
            <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
              <li>
                Menggunakan <strong>28 kartu Double-Six</strong> (<code>[0|0]</code> sampai{' '}
                <code>[6|6]</code>). Setiap pemain mendapat 7 kartu di awal ronde.
              </li>
              <li>
                <strong>Solo (2–4 Pemain):</strong> Pemain pertama yang kartunya habis (atau punya
                sisa bulatan terkecil saat Deadlock) mendapat poin sebesar total bulatan lawan.
              </li>
              <li>
                <strong>Tim 2 vs 2:</strong> Tim Biru vs Tim Hijau duduk berselang-seling. Poin
                kemenangan ronde dihitung untuk skor tim dari sisa bulatan kedua pemain tim lawan.
              </li>
            </ul>
          </section>
        </main>
      </div>
    );
  }

  // 2. Layar Ruang Tunggu (Waiting Room)
  if (gameState.phase === 'waiting') {
    const startCheck = canStartDominoGame({
      ...gameState,
      boneyard: [],
      players: gameState.players.map((p) => ({ ...p, hand: [] })),
    });
    const shareUrl = buildDominoShareUrl(gameState.roomCode);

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
                DOMINO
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
          </div>
        </header>

        {reconnectBanner}

        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Kode Room Domino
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
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <div>
                  <span className="block text-[11px] font-bold text-slate-500 mb-1">
                    Mode Permainan
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {(['solo', 'team2v2'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => hostRef.current?.hostUpdateSettings({ mode: m })}
                        className={[
                          'py-1.5 rounded-lg text-xs font-bold border',
                          gameState.mode === m
                            ? 'bg-[#183B56] border-[#183B56] text-white'
                            : 'bg-slate-50 border-slate-200 text-[#183B56]',
                        ].join(' ')}
                      >
                        {m === 'solo' ? 'Solo' : 'Tim 2v2'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-500 mb-1">
                    Target Skor
                  </span>
                  <select
                    aria-label="Target Skor"
                    value={gameState.targetScore}
                    onChange={(e) =>
                      hostRef.current?.hostUpdateSettings({
                        targetScore: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold text-[#183B56] bg-white"
                  >
                    {TARGET_SCORE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 1 ? '1 Ronde Langsung' : `${opt} Poin`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
                  Pemain ({gameState.players.length}/4)
                </h2>
                {role === 'host' && gameState.players.length < 4 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => hostRef.current?.hostAddBot()}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#183B56] text-[11px] font-bold"
                    >
                      + Tambah Bot
                    </button>
                    <button
                      type="button"
                      onClick={() => hostRef.current?.hostFillBots(4)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#183B56] text-[11px] font-bold"
                    >
                      Isi 4 Kursi
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                {gameState.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {p.team && (
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            p.team === 'blue' ? 'bg-[#1D63DC]' : 'bg-[#15803D]'
                          }`}
                        />
                      )}
                      <span className="text-xs sm:text-sm font-bold text-[#183B56] truncate">
                        {p.name}
                      </span>
                      {p.id === gameState.myPlayerId && (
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

                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.team && (
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                            p.team === 'blue'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {DOMINO_TEAM_LABELS[p.team]}
                        </span>
                      )}
                      {role === 'host' && gameState.mode === 'team2v2' && (
                        <button
                          type="button"
                          onClick={() => hostRef.current?.hostToggleTeam(p.id)}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[#183B56]"
                        >
                          Tukar Tim
                        </button>
                      )}
                      {role === 'host' && p.isBot && (
                        <button
                          type="button"
                          onClick={() => hostRef.current?.hostRemoveBot(p.id)}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded text-red-600 hover:bg-red-50"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ))}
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
              <div className="space-y-2 pt-2">
                {!startCheck.ok && (
                  <p className="text-xs text-amber-700 font-medium text-center">
                    {startCheck.reason}
                  </p>
                )}
                <button
                  type="button"
                  disabled={!startCheck.ok}
                  onClick={() => hostRef.current?.hostStartMatch()}
                  className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] disabled:opacity-50 text-white text-sm font-bold py-2.5 transition-colors"
                >
                  Mulai Permainan
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-600 text-center pt-2">
                Menunggu Host memulai permainan...
              </p>
            )}
          </div>
        </main>
      </div>
    );
  }

  // 3. Layar Permainan Aktif + Modal Akhir Ronde / Pertandingan
  const myPlayer = gameState.players.find((p) => p.id === gameState.myPlayerId) ?? null;
  const isMyTurn =
    gameState.phase === 'playing' && gameState.currentTurnPlayerId === gameState.myPlayerId;
  const selectedTile = gameState.myHand.find((t) => t.id === selectedTileId) ?? null;

  const summary = gameState.lastRoundSummary;

  const scoreboardPanel = (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
            Papan Skor ({gameState.mode === 'team2v2' ? 'Tim 2 vs 2' : 'Solo'})
          </h2>
          <span className="text-[11px] font-semibold text-slate-500">
            Target: {gameState.targetScore === 1 ? '1 Ronde' : `${gameState.targetScore} poin`}
          </span>
        </div>

        {gameState.mode === 'team2v2' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2">
              <p className="text-[11px] font-bold text-blue-800">Tim Biru</p>
              <p className="text-lg font-extrabold text-[#183B56] tabular-nums">
                {gameState.teamScores.blue}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2">
              <p className="text-[11px] font-bold text-emerald-800">Tim Hijau</p>
              <p className="text-lg font-extrabold text-[#183B56] tabular-nums">
                {gameState.teamScores.green}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {gameState.players.map((p) => {
            const isActive = gameState.currentTurnPlayerId === p.id;
            return (
              <div
                key={p.id}
                className={[
                  'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border',
                  isActive
                    ? 'bg-amber-50 border-amber-300 font-bold text-[#183B56]'
                    : 'bg-slate-50 border-slate-200 text-slate-700',
                ].join(' ')}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {p.team && (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.team === 'blue' ? 'bg-[#1D63DC]' : 'bg-[#15803D]'
                      }`}
                    />
                  )}
                  <span className="truncate">{p.name}</span>
                  {p.id === gameState.myPlayerId && (
                    <span className="text-[10px] text-slate-500">(Anda)</span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="text-[11px] text-slate-500">{p.handCount} kartu</span>
                  {gameState.mode === 'solo' && (
                    <span className="font-extrabold text-[#183B56]">{p.score}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
          Log Aktivitas
        </h2>
        <div className="max-h-48 overflow-y-auto space-y-1 text-[11px] text-slate-600">
          {[...gameState.logs].reverse().map((line, i) => (
            <p key={i} className="leading-snug border-b border-slate-100 pb-1 last:border-0">
              {line}
            </p>
          ))}
        </div>
      </div>
    </div>
  );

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
              DOMINO
            </button>
            <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded shrink-0">
              {gameState.roomCode}
            </span>
            {myPlayer && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-white/10 px-2.5 py-0.5 rounded truncate">
                {myPlayer.team && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      myPlayer.team === 'blue' ? 'bg-blue-400' : 'bg-emerald-400'
                    }`}
                  />
                )}
                {myPlayer.name}
                {myPlayer.team ? ` — ${DOMINO_TEAM_LABELS[myPlayer.team]}` : ''}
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
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-4 lg:items-start">
          <div className="flex-1 min-h-0 flex flex-col lg:space-y-3">
            <div className="flex-1 min-h-0 p-1.5 sm:p-2 lg:p-0 lg:min-h-[420px]">
              <DominoBoard
                state={gameState}
                selectedTile={selectedTile}
                isMyTurn={isMyTurn}
                onPlayOnSide={(side) => {
                  if (selectedTile) {
                    handlePlayTile(selectedTile.id, side);
                  }
                }}
              />
            </div>

            {myPlayer && (
              <DominoHand
                state={gameState}
                isMyTurn={isMyTurn}
                selectedTileId={selectedTileId}
                onSelectTile={setSelectedTileId}
                onPlayTile={handlePlayTile}
                onDrawTile={handleDrawTile}
                onPassTurn={handlePassTurn}
              />
            )}
          </div>

          <aside className="hidden lg:block">{scoreboardPanel}</aside>
        </div>
      </main>

      {/* Bottom Sheet Info & Skor (HP) */}
      {showMobileInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info dan Skor Domino"
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex items-end"
          onClick={() => setShowMobileInfo(false)}
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-2xl bg-[#F4F6FA] border-t border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#183B56]">Skor & Log Domino</h2>
              <button
                type="button"
                onClick={() => setShowMobileInfo(false)}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-[#183B56]"
              >
                Tutup
              </button>
            </div>
            <div className="p-3 overflow-y-auto">{scoreboardPanel}</div>
          </div>
        </div>
      )}

      {/* Modal Hasil Ronde / Pertandingan Selesai */}
      {(gameState.phase === 'round_over' || gameState.phase === 'finished') && summary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ringkasan Ronde Domino"
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="text-center space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {gameState.phase === 'finished'
                  ? 'Pertandingan Selesai'
                  : `Ronde ${summary.roundNumber} Selesai (${
                      summary.reason === 'domino' ? 'Kartu Habis' : 'Deadlock / Buntu'
                    })`}
              </p>

              {gameState.phase === 'finished' ? (
                <h2 className="text-xl font-extrabold text-[#183B56]">
                  {gameState.mode === 'team2v2' && gameState.winnerTeam
                    ? `${DOMINO_TEAM_LABELS[gameState.winnerTeam]} Juara!`
                    : `${
                        gameState.players.find((p) => p.id === gameState.winnerPlayerId)
                          ?.name ?? 'Pemain'
                      } Juara!`}
                </h2>
              ) : summary.isDraw ? (
                <h2 className="text-lg font-extrabold text-[#183B56]">Ronde Seri!</h2>
              ) : (
                <h2 className="text-lg font-extrabold text-[#183B56]">
                  {gameState.mode === 'team2v2' && summary.winnerTeam
                    ? `${DOMINO_TEAM_LABELS[summary.winnerTeam]} Menang (+${summary.pointsAwarded} poin)`
                    : `${
                        gameState.players.find((p) => p.id === summary.winnerPlayerId)
                          ?.name ?? 'Pemain'
                      } Menang (+${summary.pointsAwarded} poin)`}
                </h2>
              )}
            </div>

            {gameState.mode === 'team2v2' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-2.5 text-center">
                  <p className="text-xs font-bold text-blue-800">Tim Biru</p>
                  <p className="text-xl font-extrabold text-[#183B56]">
                    {gameState.teamScores.blue}
                  </p>
                  {summary.teamPips && (
                    <p className="text-[11px] text-slate-600">
                      Sisa bulatan: {summary.teamPips.blue}
                    </p>
                  )}
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-center">
                  <p className="text-xs font-bold text-emerald-800">Tim Hijau</p>
                  <p className="text-xl font-extrabold text-[#183B56]">
                    {gameState.teamScores.green}
                  </p>
                  {summary.teamPips && (
                    <p className="text-[11px] text-slate-600">
                      Sisa bulatan: {summary.teamPips.green}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Buka sisa kartu seluruh pemain di akhir ronde */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Sisa Kartu Pemain
              </p>
              {gameState.players.map((p) => {
                const leftover = summary.revealedHands[p.id] ?? [];
                const pips = summary.playerPips[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#183B56]">
                      <span>
                        {p.name}
                        {p.team ? ` (${DOMINO_TEAM_LABELS[p.team]})` : ''}
                      </span>
                      <span className="tabular-nums">
                        {pips} bulatan{gameState.mode === 'solo' ? ` • Skor ${p.score}` : ''}
                      </span>
                    </div>
                    {leftover.length === 0 ? (
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Habis (DOMINO!)
                      </p>
                    ) : (
                      <div className="flex items-center flex-wrap gap-1">
                        {leftover.map((t) => (
                          <DominoTileView key={t.id} tile={t} orientation="vertical" size="xs" />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              {role === 'host' ? (
                gameState.phase === 'round_over' ? (
                  <button
                    type="button"
                    onClick={() => hostRef.current?.hostNextRound()}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4 py-2 transition-colors"
                  >
                    Lanjut Ronde {gameState.roundNumber + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => hostRef.current?.hostPlayAgain()}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4 py-2 transition-colors"
                  >
                    Main Lagi
                  </button>
                )
              ) : (
                <p className="flex-1 text-center text-xs font-medium text-slate-600 py-2">
                  Menunggu Host melanjutkan...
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
