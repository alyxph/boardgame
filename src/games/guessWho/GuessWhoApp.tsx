import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModePicker, PlaySetup } from '../../components/PlaySetup';
import { GameGuideButton, useGameGuideOnStart } from '../../components/GameGuide';
import { GameSoundButton } from '../../components/GameSoundButton';
import { getGuessCues } from '../../audio/gameSoundCues';
import { useGameSounds } from '../../audio/useGameSounds';
import type { ConnectionStatus } from '../../types/game';
import {
  getOrCreatePlayerId,
  setSessionPlayerId,
} from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import { CardArt } from './CardArt';
import { CharacterDetailModal } from './CharacterDetailModal';
import { GuessWhoBoard } from './GuessWhoBoard';
import {
  GuessWhoPeerHost,
  buildGWShareUrl,
  normalizeGWRoomCode,
} from './peerHost';
import { GuessWhoPeerClient } from './peerClient';
import {
  GW_THEME_META,
  evaluateThemeQuestion,
  getThemeItemMap,
  getThemeItems,
  getThemeQuestions,
} from './themes';
import type { GWHostState, GWSanitizedState, GWTheme } from './types';

interface GuessWhoAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

export function GuessWhoApp({ onBackToHome, initialRoomCode = '' }: GuessWhoAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<GuessWhoPeerHost | null>(null);
  const clientRef = useRef<GuessWhoPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'solo' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'solo',
  );
  const [selectedTheme, setSelectedTheme] = useState<GWTheme>('people');
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<GWSanitizedState | null>(null);
  useGameSounds(gameState, getGuessCues);
  useGameGuideOnStart(gameState?.phase === 'selecting' || gameState?.phase === 'playing');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  const [showQuestionSheet, setShowQuestionSheet] = useState(false);
  const [customQuestion, setCustomQuestion] = useState('');
  const [guessMode, setGuessMode] = useState(false);
  const [pendingGuessId, setPendingGuessId] = useState<string | null>(null);
  const [pendingUnflipId, setPendingUnflipId] = useState<string | null>(null);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [showGameOverModal, setShowGameOverModal] = useState(false);
  const [inspectedChar, setInspectedChar] = useState<{
    id: string;
    context: 'select' | 'secret' | 'board';
  } | null>(null);

  // Jaga layar HP tetap menyala selama berada di dalam room aktif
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
    const host = new GuessWhoPeerHost({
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
        saveGameSession<GWHostState>('guesswho', {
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
    const client = new GuessWhoPeerClient({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setStatusDetail(detail ?? '');
      },
      onStateChange: (sanitized) => {
        setGameState(sanitized);
        setHostClosedInfo(null);
        setErrorMessage(null);
        saveGameSession<GWHostState>('guesswho', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: sanitized.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('guesswho');
        }
        setHostClosedInfo({ reason, canRetry });
      },
    });
    clientRef.current = client;
    return client;
  }, []);

  useEffect(() => {
    if (!initialRoomCode) {
      const saved = loadGameSession<GWHostState>('guesswho');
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

    const onBeforeUnload = () => suspendForUnload();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      suspendForUnload();
    };
  }, [initialRoomCode, attachHostInstance, attachClientInstance, suspendForUnload]);

  // Tampilkan banner hasil tebakan di papan selama 2,2 detik sebelum modal akhir terbuka
  useEffect(() => {
    if (gameState?.phase !== 'finished') {
      setShowGameOverModal(false);
      return;
    }
    setGuessMode(false);
    setPendingGuessId(null);
    setShowQuestionSheet(false);
    const timer = setTimeout(() => setShowGameOverModal(true), 2200);
    return () => clearTimeout(timer);
  }, [gameState?.phase]);

  const startHostSession = useCallback(
    (mode: 'solo' | 'create', name: string, theme: GWTheme) => {
      teardown();
      setErrorMessage(null);
      setHostClosedInfo(null);
      setRole('host');

      const host = attachHostInstance(name);
      if (mode === 'solo') {
        host.startSoloVsBot(playerIdRef.current, name, theme);
      } else {
        host.startP2P(playerIdRef.current, name, theme);
      }
    },
    [teardown, attachHostInstance],
  );

  const startClientSession = useCallback(
    (name: string, code: string) => {
      teardown();
      setErrorMessage(null);
      setHostClosedInfo(null);
      setRole('client');

      const client = attachClientInstance(name, code);
      client.connect(code, playerIdRef.current, name);
    },
    [teardown, attachClientInstance],
  );

  const handleLobbySubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const name = playerName.trim() || 'Pemain 1';
    if (lobbyMode === 'solo') {
      startHostSession('solo', name, selectedTheme);
    } else if (lobbyMode === 'create') {
      startHostSession('create', name, selectedTheme);
    } else {
      const normalized = normalizeGWRoomCode(roomCodeInput);
      if (!normalized) return;
      startClientSession(name, normalized);
    }
  };

  const handleLeaveRoom = useCallback(() => {
    clearGameSession('guesswho');
    teardown();
    setRole(null);
    setGameState(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
    setGuessMode(false);
    setPendingGuessId(null);
    setPendingUnflipId(null);
    setShowQuestionSheet(false);
    setShowHistorySheet(false);
    setInspectedChar(null);
  }, [teardown]);

  const handleGoHome = useCallback(() => {
    clearGameSession('guesswho');
    teardown();
    onBackToHome();
  }, [teardown, onBackToHome]);

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!gameState) return;
    const text = kind === 'code' ? gameState.roomCode : buildGWShareUrl(gameState.roomCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // abaikan jika clipboard tidak tersedia
    }
  };

  // Dispatch aksi ke Host atau Client
  const sendSelectSecret = (characterId: string) => {
    setErrorMessage(null);
    setInspectedChar(null);
    if (role === 'host') hostRef.current?.hostSelectSecret(characterId);
    else clientRef.current?.selectSecret(characterId);
  };

  const activeTheme: GWTheme = gameState?.theme ?? selectedTheme;
  const themeMeta = GW_THEME_META[activeTheme];
  const themeItems = useMemo(() => getThemeItems(activeTheme), [activeTheme]);
  const themeItemMap = useMemo(() => getThemeItemMap(activeTheme), [activeTheme]);
  const themeQuestions = useMemo(() => getThemeQuestions(activeTheme), [activeTheme]);

  const handleSelectRandomSecret = () => {
    const randomItem = themeItems[Math.floor(Math.random() * themeItems.length)];
    if (randomItem) {
      sendSelectSecret(randomItem.id);
    }
  };
  const sendAskQuestion = (text: string, presetId?: string) => {
    setErrorMessage(null);
    setShowQuestionSheet(false);
    setCustomQuestion('');
    if (role === 'host') hostRef.current?.hostAskQuestion(text, presetId);
    else clientRef.current?.askQuestion(text, presetId);
  };

  const sendAnswerQuestion = (answer: 'yes' | 'no') => {
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostAnswerQuestion(answer);
    else clientRef.current?.answerQuestion(answer);
  };

  const executeToggleFlip = (characterId: string) => {
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostToggleFlip(characterId);
    else clientRef.current?.toggleFlip(characterId);
  };

  const sendToggleFlip = (characterId: string) => {
    if (guessMode) {
      setPendingGuessId(characterId);
      return;
    }
    if (gameState?.myFlippedIds.includes(characterId)) {
      setPendingUnflipId(characterId);
      return;
    }
    executeToggleFlip(characterId);
  };

  const sendAutoFlip = () => {
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostAutoFlip();
    else clientRef.current?.autoFlip();
  };

  const sendEndTurn = () => {
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostEndTurn();
    else clientRef.current?.endTurn();
  };

  const confirmMakeGuess = () => {
    if (!pendingGuessId) return;
    setErrorMessage(null);
    if (role === 'host') hostRef.current?.hostMakeGuess(pendingGuessId);
    else clientRef.current?.makeGuess(pendingGuessId);
    setGuessMode(false);
    setPendingGuessId(null);
  };

  const myPlayer = gameState?.players.find((p) => p.id === gameState.myPlayerId) ?? null;
  const opponent = gameState?.players.find((p) => p.id !== gameState.myPlayerId) ?? null;
  const mySecretChar = gameState?.mySecretCharacterId
    ? themeItemMap.get(gameState.mySecretCharacterId) ?? null
    : null;
  const pendingGuessChar = pendingGuessId
    ? themeItemMap.get(pendingGuessId) ?? null
    : null;
  const pendingUnflipChar = pendingUnflipId
    ? themeItemMap.get(pendingUnflipId) ?? null
    : null;

  const isMyTurn =
    Boolean(gameState) &&
    gameState?.phase === 'playing' &&
    gameState.currentTurnPlayerId === gameState.myPlayerId;

  const isDefenderAnswering =
    Boolean(gameState) &&
    gameState?.phase === 'playing' &&
    gameState.turnStage === 'answering' &&
    gameState.activeQuestion?.askedByPlayerId !== gameState.myPlayerId;

  // Hint jawaban akurat untuk preset question saat bertahan
  const suggestedAnswer = useMemo(() => {
    if (!isDefenderAnswering || !mySecretChar || !gameState?.activeQuestion?.presetId) {
      return null;
    }
    return evaluateThemeQuestion(
      activeTheme,
      mySecretChar.id,
      gameState.activeQuestion.presetId,
    )
      ? 'yes'
      : 'no';
  }, [activeTheme, isDefenderAnswering, mySecretChar, gameState?.activeQuestion]);

  // --- 1. LOBBY GUESS WHAT? ---
  if (!gameState) {
    const isConnecting = connectionStatus === 'connecting';

    return (
      <PlaySetup game="guesswho" onBack={handleGoHome}>
        <ModePicker
          value={lobbyMode === 'solo' ? 'bot' : lobbyMode}
          disabled={isConnecting}
          onChange={(mode) => {
            setLobbyMode(mode === 'bot' ? 'solo' : mode);
            setErrorMessage(null);
          }}
        />
        <form onSubmit={handleLobbySubmit} className="setup-form">
          <div>
            <label
              htmlFor="gw-player-name"
              className="setup-field-label"
            >
              Nama Pemain
            </label>
            <input
              id="gw-player-name"
              type="text"
              maxLength={20}
              required={lobbyMode !== 'solo'}
              disabled={isConnecting}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder={lobbyMode === 'solo' ? 'Contoh: Andi (opsional)' : 'Masukkan nama Anda'}
              className="setup-field"
            />
          </div>

          {lobbyMode !== 'join' && (
            <div>
              <span className="setup-field-label">
                Pilih Kategori Tebakan
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['people', 'food'] as const).map((themeId) => {
                  const info = GW_THEME_META[themeId];
                  const active = selectedTheme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      disabled={isConnecting}
                      data-choice
                      aria-pressed={active}
                      onClick={() => setSelectedTheme(themeId)}
                      className={[
                        'rounded-xl border p-3 text-left transition-colors',
                        active
                          ? 'border-[#183B56] bg-[#183B56] text-white'
                          : 'border-slate-200 bg-slate-50 text-[#183B56] hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <p className="text-xs sm:text-sm font-extrabold">{info.label}</p>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {info.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {lobbyMode === 'join' && (
            <div>
              <label
                htmlFor="gw-room-code"
                className="setup-field-label"
              >
                Kode Room
              </label>
              <input
                id="gw-room-code"
                type="text"
                required
                disabled={isConnecting}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Contoh: GW-4821"
                className="setup-field font-mono uppercase"
              />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium"
            >
              {errorMessage}
            </div>
          )}

          {isConnecting && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 font-medium">
              {statusDetail || 'Menghubungkan...'}
            </div>
          )}

          <button
            type="submit"
            disabled={
              isConnecting ||
              (lobbyMode !== 'solo' && !playerName.trim()) ||
              (lobbyMode === 'join' && !roomCodeInput.trim())
            }
            className="play-action"
          >
            {isConnecting
              ? 'Menghubungkan...'
              : lobbyMode === 'solo'
                ? 'Mulai Main Lawan Bot AI'
                : lobbyMode === 'create'
                  ? 'Buat Room P2P (2 Pemain)'
                  : 'Gabung ke Room'}
          </button>
        </form>
      </PlaySetup>
    );
  }

  // Overlay jika Host menutup room atau gagal reconnect
  const hostDisconnectedOverlay = hostClosedInfo && (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 shadow-lg p-6 space-y-4">
        <div className="space-y-1.5">
          <span className="inline-block text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-red-100 text-red-800">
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
              className="w-full min-h-[44px] rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white text-sm font-semibold py-2.5 px-4"
            >
              Coba Sambung Lagi
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className={`w-full min-h-[44px] rounded-lg text-sm font-semibold py-2.5 px-4 ${
              hostClosedInfo.canRetry
                ? 'border border-slate-300 text-[#183B56] hover:bg-slate-50'
                : 'bg-[#183B56] text-white'
            }`}
          >
            Keluar Room
          </button>
        </div>
      </div>
    </div>
  );

  // --- 2. RUANG TUNGGU P2P ---
  if (gameState.phase === 'waiting') {
    return (
      <div className="play-page room-page flex flex-col">
        <header className="bg-[#183B56] text-white border-b border-[#122D42]">
          <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleGoHome}
                title="Kembali ke Beranda"
                className="font-bold tracking-tight hover:opacity-85 transition-opacity"
              >
                GUESS WHAT?
              </button>
              <span className="text-xs font-mono bg-white/15 px-2.5 py-1 rounded">
                {gameState.roomCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="text-xs font-semibold px-3 py-1.5 rounded bg-white/10 hover:bg-white/20"
            >
              {role === 'host' ? 'Tutup Room' : 'Keluar'}
            </button>
            <GameGuideButton />
          </div>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-4">
          <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Kode Room Guess What? · {themeMeta.label}
              </p>
              <p className="text-2xl font-bold font-mono tracking-wider text-[#183B56]">
                {gameState.roomCode}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleCopy('code')}
                className="min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#183B56] hover:bg-slate-50"
              >
                {copiedField === 'code' ? 'Kode Disalin' : 'Salin Kode'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('link')}
                className="min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#183B56] text-white hover:bg-[#122D42]"
              >
                {copiedField === 'link' ? 'Link Disalin' : 'Salin Link'}
              </button>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Tema Tebakan: <strong className="text-[#183B56]">{themeMeta.label}</strong>
              </span>
              {role === 'host' && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(['people', 'food'] as const).map((tId) => (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => hostRef.current?.hostSetTheme(tId)}
                      className={[
                        'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                        activeTheme === tId
                          ? 'bg-[#183B56] border-[#183B56] text-white'
                          : 'bg-slate-50 border-slate-200 text-[#183B56] hover:bg-slate-100',
                      ].join(' ')}
                    >
                      {GW_THEME_META[tId].label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <h2 className="text-sm font-bold text-[#183B56]">
              Pemain ({gameState.players.length}/2)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1].map((slot) => {
                const p = gameState.players[slot];
                const isBlue = slot === 0;
                return (
                  <div
                    key={slot}
                    className={`rounded-xl border-2 p-3.5 ${
                      isBlue
                        ? 'border-[#1D74F5] bg-blue-50/50'
                        : 'border-red-500 bg-red-50/40'
                    }`}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Papan {isBlue ? 'Biru' : 'Merah'}
                    </p>
                    {p ? (
                      <p className="text-sm font-bold text-[#183B56] mt-1">
                        {p.name}
                        {p.id === gameState.myPlayerId ? ' (Anda)' : ''}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 italic mt-1">
                        Menunggu pemain ke-2 bergabung...
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {!hostClosedInfo &&
        !gameState.vsBot &&
        ((role === 'client' &&
          (connectionStatus === 'connecting' || connectionStatus === 'disconnected')) ||
          (role === 'host' &&
            (connectionStatus === 'connecting' ||
              connectionStatus === 'disconnected' ||
              connectionStatus === 'error'))) && (
          <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 pt-2">
            <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-950 font-medium">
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
        )}

      {errorMessage && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                {errorMessage}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-200">
              {role === 'host' ? (
                <button
                  type="button"
                  disabled={gameState.players.length !== 2}
                  onClick={() => hostRef.current?.hostStartGame()}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] disabled:bg-slate-300 text-white text-sm font-semibold"
                >
                  Mulai Permainan
                </button>
              ) : (
                <p className="text-xs text-slate-500">Menunggu Host memulai permainan...</p>
              )}
            </div>
          </section>
        </main>
        {hostDisconnectedOverlay}
      </div>
    );
  }

  // --- 2B. FASE MEMILIH KARTU RAHASIA ---
  if (gameState.phase === 'selecting') {
    const inspectedDetailChar = inspectedChar
      ? themeItemMap.get(inspectedChar.id) ?? null
      : null;

    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
        <header className="sticky top-0 z-30 bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoHome}
                title="Kembali ke Beranda"
                className="font-bold tracking-tight text-sm sm:text-base hover:opacity-85 transition-opacity"
              >
                GUESS WHAT?
              </button>
              <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded">
                {gameState.vsBot ? 'VS BOT' : gameState.roomCode}
              </span>
              <span className="hidden sm:inline text-[11px] font-semibold bg-white/10 px-2 py-0.5 rounded">
                {themeMeta.label}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <GameGuideButton />
              <GameSoundButton />
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20"
              >
                Keluar
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-2.5 sm:px-4 py-4 space-y-3">
          {mySecretChar ? (
            <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wide text-[#1D74F5]">
                Kartu Rahasia Anda Sudah Dipilih
              </p>
              <button
                type="button"
                onClick={() => setInspectedChar({ id: mySecretChar.id, context: 'secret' })}
                className="block w-36 h-40 mx-auto rounded-xl border-2 border-amber-400 bg-slate-50 overflow-hidden p-1 shadow-sm hover:brightness-98"
              >
                <CardArt item={mySecretChar} />
              </button>
              <div>
                <h2 className="text-xl font-extrabold text-[#183B56]">{mySecretChar.name}</h2>
                <p className="text-xs text-slate-600 mt-1">
                  Menunggu {opponent?.name ?? 'lawan'} selesai memilih {themeMeta.noun} rahasianya...
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#183B56]">
                    Pilih {activeTheme === 'food' ? 'Makanan' : 'Karakter'} Rahasia Anda ({themeMeta.label})
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pilih bebas 1 dari 24 {themeMeta.noun} yang harus ditebak{' '}
                    {opponent?.name ?? 'lawan'}. Ketuk kartu untuk melihat detail &amp; ciri-cirinya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSelectRandomSecret}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs sm:text-sm font-semibold shrink-0"
                >
                  Pilih Acak
                </button>
              </div>

              <GuessWhoBoard
                theme={activeTheme}
                boardColor={myPlayer?.boardColor ?? 'blue'}
                flippedIds={[]}
                guessMode={false}
                onWindowClick={(id) => setInspectedChar({ id, context: 'select' })}
                onInspectCharacter={(id) => setInspectedChar({ id, context: 'select' })}
              />
            </>
          )}
        </main>

        {inspectedDetailChar && inspectedChar && (
          <CharacterDetailModal
            item={inspectedDetailChar}
            subtitle={
              inspectedChar.context === 'secret'
                ? 'Kartu Rahasia Anda'
                : 'Pilih Sebagai Kartu Rahasia?'
            }
            actionLabel={
              inspectedChar.context === 'select' ? 'Pilih Jadi Kartu Rahasia' : undefined
            }
            onAction={
              inspectedChar.context === 'select'
                ? () => sendSelectSecret(inspectedDetailChar.id)
                : undefined
            }
            onClose={() => setInspectedChar(null)}
          />
        )}

        {hostDisconnectedOverlay}
      </div>
    );
  }

  // --- 3. LAYAR PERMAINAN UTAMA ---
  const myOpenCount = themeItems.length - gameState.myFlippedIds.length;
  const winner = gameState.players.find((p) => p.id === gameState.winnerPlayerId);
  const didIWin = gameState.winnerPlayerId === gameState.myPlayerId;
  const opponentSecretChar =
    gameState.revealedSecrets && opponent
      ? themeItemMap.get(gameState.revealedSecrets[opponent.id]) ?? null
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
      <header className="sticky top-0 z-30 bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleGoHome}
              title="Kembali ke Beranda"
              className="font-bold tracking-tight text-sm sm:text-base hover:opacity-85 transition-opacity"
            >
              GUESS WHAT?
            </button>
            <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded shrink-0">
              {gameState.vsBot ? 'VS BOT' : gameState.roomCode}
            </span>
            <span className="hidden sm:inline text-[11px] font-semibold bg-white/10 px-2 py-0.5 rounded shrink-0">
              {themeMeta.shortLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-semibold bg-white/10 px-2 py-1 rounded">
              Lawan: {gameState.opponentRemainingCount}/24
            </span>
            <button
              type="button"
              onClick={() => setShowHistorySheet(true)}
              className="text-xs font-semibold px-2.5 py-1 rounded bg-white/15 hover:bg-white/25"
            >
              Riwayat ({gameState.history.length})
            </button>
            <GameGuideButton />
            <GameSoundButton />
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Strip Kartu Rahasia Anda + Status Giliran */}
      <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 pt-2.5">
        <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-3 shadow-xs">
          <button
            type="button"
            disabled={!mySecretChar}
            onClick={() =>
              mySecretChar && setInspectedChar({ id: mySecretChar.id, context: 'secret' })
            }
            className="flex items-center gap-2.5 min-w-0 text-left rounded-lg pr-2 py-0.5 hover:bg-slate-50 transition-colors"
            title="Ketuk untuk memperbesar & melihat ciri kartu rahasia Anda"
          >
            {mySecretChar && (
              <div className="relative w-11 h-12 rounded-lg border-2 border-amber-400 overflow-hidden bg-white shrink-0">
                <CardArt item={mySecretChar} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Kartu Rahasia Anda
              </p>
              <div className="flex items-center gap-1.5">
                <p className="text-sm sm:text-base font-extrabold text-[#183B56] truncate">
                  {mySecretChar?.name ?? '-'}
                </p>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-[#183B56] shrink-0">
                  Detail
                </span>
              </div>
            </div>
          </button>

          <div className="text-right shrink-0">
            <span
              className={[
                'inline-block text-[11px] font-bold px-2.5 py-1 rounded-md',
                isMyTurn
                  ? 'bg-[#1D74F5] text-white'
                  : isDefenderAnswering
                    ? 'bg-amber-500 text-white'
                    : 'bg-slate-100 text-slate-700',
              ].join(' ')}
            >
              {gameState.phase === 'finished'
                ? 'Selesai'
                : isDefenderAnswering
                  ? 'Jawab Lawan'
                  : isMyTurn
                    ? 'Giliran Anda'
                    : `Giliran ${opponent?.name ?? 'Lawan'}`}
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Papan Anda: {myOpenCount}/24 terbuka
            </p>
          </div>
        </div>
      </div>

      {/* Banner pemenang sebelum modal ringkasan */}
      {gameState.phase === 'finished' && winner && !showGameOverModal && (
        <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 pt-2">
          <div
            role="status"
            className={`rounded-xl border-2 px-4 py-2.5 shadow-md flex items-center justify-between gap-3 text-white ${
              didIWin ? 'bg-[#15803D] border-[#0B5226]' : 'bg-[#DC2626] border-[#991B1B]'
            }`}
          >
            <div>
              <p className="text-sm sm:text-base font-extrabold uppercase">
                {winner.name} Menang!
              </p>
              <p className="text-xs opacity-90">{gameState.winReason}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowGameOverModal(true)}
              className="px-3 py-1.5 rounded-lg bg-white/20 text-xs font-semibold shrink-0"
            >
              Lanjut
            </button>
          </div>
        </div>
      )}

      {!hostClosedInfo &&
        !gameState.vsBot &&
        ((role === 'client' &&
          (connectionStatus === 'connecting' || connectionStatus === 'disconnected')) ||
          (role === 'host' &&
            (connectionStatus === 'connecting' ||
              connectionStatus === 'disconnected' ||
              connectionStatus === 'error'))) && (
          <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 pt-2">
            <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-950 font-medium">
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
        )}

      {errorMessage && (
        <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 pt-2">
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="font-bold hover:underline"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Papan Plastik 24 Kartu */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-2 sm:px-4 py-2.5 pb-32 sm:pb-36">
        {guessMode && (
          <div className="mb-2 rounded-lg bg-amber-100 border border-amber-400 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-950 font-semibold">
            <span>Mode Tebakan: ketuk kartu {themeMeta.noun} terbuka yang Anda yakini!</span>
            <button
              type="button"
              onClick={() => {
                setGuessMode(false);
                setPendingGuessId(null);
              }}
              className="px-2.5 py-1 rounded bg-white border border-amber-400 text-amber-900"
            >
              Batal
            </button>
          </div>
        )}

        <GuessWhoBoard
          theme={activeTheme}
          boardColor={myPlayer?.boardColor ?? 'blue'}
          flippedIds={gameState.myFlippedIds}
          guessMode={guessMode}
          onWindowClick={sendToggleFlip}
          onInspectCharacter={(id) => setInspectedChar({ id, context: 'board' })}
        />
      </main>

      {/* Dock Aksi Bawah (Sticky di HP & Desktop) */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-white border-t border-slate-200 px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(15,23,42,0.08)]">
        <div className="max-w-3xl mx-auto">
          {gameState.phase === 'finished' ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#183B56] truncate">
                {gameState.winReason}
              </p>
              <button
                type="button"
                onClick={() => setShowGameOverModal(true)}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#183B56] text-white text-xs font-semibold shrink-0"
              >
                Lihat Hasil
              </button>
            </div>
          ) : isDefenderAnswering && gameState.activeQuestion ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-bold text-[#183B56]">
                  {opponent?.name} bertanya: “{gameState.activeQuestion.text}”
                </p>
                {suggestedAnswer && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                    Kartu Anda: {suggestedAnswer === 'yes' ? 'YA' : 'TIDAK'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => sendAnswerQuestion('yes')}
                  className="min-h-[44px] rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold"
                >
                  YA
                </button>
                <button
                  type="button"
                  onClick={() => sendAnswerQuestion('no')}
                  className="min-h-[44px] rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold"
                >
                  TIDAK
                </button>
              </div>
            </div>
          ) : isMyTurn && gameState.turnStage === 'eliminating' && gameState.activeQuestion ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-700 truncate">
                  “{gameState.activeQuestion.text}”
                </p>
                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded shrink-0 text-white ${
                    gameState.activeQuestion.answer === 'yes'
                      ? 'bg-[#15803D]'
                      : 'bg-[#DC2626]'
                  }`}
                >
                  Jawaban: {gameState.activeQuestion.answer === 'yes' ? 'YA' : 'TIDAK'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {gameState.activeQuestion.presetId && (
                  <button
                    type="button"
                    onClick={sendAutoFlip}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-[#1D74F5] text-[#1D74F5] hover:bg-blue-50 text-xs sm:text-sm font-semibold"
                  >
                    Tutup Otomatis
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGuessMode(true)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-amber-500 text-amber-800 hover:bg-amber-50 text-xs sm:text-sm font-semibold"
                >
                  Tebak
                </button>
                <button
                  type="button"
                  onClick={sendEndTurn}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs sm:text-sm font-semibold"
                >
                  Akhiri Giliran
                </button>
              </div>
            </div>
          ) : isMyTurn && gameState.turnStage === 'asking' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setGuessMode(false);
                  setShowQuestionSheet(true);
                }}
                className="min-h-[44px] rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white text-xs sm:text-sm font-bold px-3"
              >
                Pilih Pertanyaan
              </button>
              <button
                type="button"
                onClick={() => setGuessMode((g) => !g)}
                className={[
                  'min-h-[44px] rounded-lg text-xs sm:text-sm font-bold px-3 border',
                  guessMode
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-amber-50 text-amber-900 border-amber-400 hover:bg-amber-100',
                ].join(' ')}
              >
                {guessMode ? 'Batal Menebak' : activeTheme === 'food' ? 'Tebak Makanan!' : 'Tebak Karakter!'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 min-h-[40px]">
              <p className="text-xs text-slate-600">
                {gameState.turnStage === 'answering'
                  ? `Menunggu ${opponent?.name ?? 'lawan'} menjawab pertanyaan Anda...`
                  : `${opponent?.name ?? 'Lawan'} sedang berpikir & menutup papan...`}
              </p>
              <span className="text-[11px] text-slate-400 shrink-0">
                Ketuk jendela papan untuk tandai
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Modal Konfirmasi Buka Kembali Jendela Tertutup */}
      {pendingUnflipChar && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          onClick={() => setPendingUnflipId(null)}
        >
          <div
            className="w-full max-w-xs rounded-xl bg-white border border-slate-200 shadow-xl p-5 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-20 h-24 mx-auto rounded-lg border-2 border-slate-300 overflow-hidden bg-slate-50">
              <CardArt item={pendingUnflipChar} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#183B56]">
                Buka Kembali {pendingUnflipChar.name}?
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Kartu {themeMeta.noun} ini sudah ditutup. Yakin ingin membukanya kembali?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPendingUnflipId(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 text-xs font-semibold text-[#183B56] hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  executeToggleFlip(pendingUnflipChar.id);
                  setPendingUnflipId(null);
                }}
                className="min-h-[42px] rounded-lg bg-[#183B56] hover:bg-[#122D42] text-white text-xs font-bold"
              >
                Ya, Buka
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Tebak Karakter */}
      {pendingGuessChar && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-xs rounded-xl bg-white border border-slate-200 shadow-xl p-5 space-y-4 text-center">
            <div className="w-20 h-24 mx-auto rounded-lg border-2 border-amber-400 overflow-hidden">
              <CardArt item={pendingGuessChar} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#183B56]">
                Tebak {pendingGuessChar.name}?
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Jika tebakan salah, lawan langsung memenangkan permainan.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPendingGuessId(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 text-xs font-semibold text-[#183B56]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmMakeGuess}
                className="min-h-[42px] rounded-lg bg-[#1D74F5] text-white text-xs font-bold"
              >
                Ya, Tebak!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet Pilihan Pertanyaan */}
      {showQuestionSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilih Pertanyaan"
          className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowQuestionSheet(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[82dvh] flex flex-col rounded-t-2xl sm:rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#183B56]">Ajukan Pertanyaan Ya / Tidak</h2>
              <button
                type="button"
                onClick={() => setShowQuestionSheet(false)}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!gameState.vsBot && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customQuestion.trim()) sendAskQuestion(customQuestion);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    maxLength={120}
                    value={customQuestion}
                    onChange={(e) => setCustomQuestion(e.target.value)}
                    placeholder="Tulis pertanyaan sendiri (opsional)..."
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs text-[#183B56]"
                  />
                  <button
                    type="submit"
                    disabled={!customQuestion.trim()}
                    className="px-3 py-2 rounded-lg bg-[#183B56] disabled:bg-slate-300 text-white text-xs font-semibold"
                  >
                    Tanya
                  </button>
                </form>
              )}

              {themeMeta.categories.map((category) => (
                <div key={category} className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {category}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {themeQuestions.filter((q) => q.category === category).map((q) => {
                      const alreadyAsked = gameState.usedPresetQuestionIds.includes(q.id);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => sendAskQuestion(q.text, q.id)}
                          className={[
                            'text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors flex items-center justify-between gap-2',
                            alreadyAsked
                              ? 'border-slate-200 bg-slate-50 text-slate-400'
                              : 'border-slate-200 bg-white hover:border-[#1D74F5] hover:bg-blue-50/40 text-[#183B56]',
                          ].join(' ')}
                        >
                          <span>{q.text}</span>
                          {alreadyAsked && (
                            <span className="text-[10px] uppercase font-bold text-slate-400">
                              Sudah
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Drawer Riwayat Pertanyaan */}
      {showHistorySheet && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 bg-slate-900/45 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowHistorySheet(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[75dvh] flex flex-col rounded-t-2xl sm:rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#183B56]">Riwayat Tanya-Jawab</h2>
              <button
                type="button"
                onClick={() => setShowHistorySheet(false)}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {gameState.history.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Belum ada pertanyaan yang diajukan.
                </p>
              ) : (
                <ul className="space-y-2">
                  {[...gameState.history].reverse().map((item, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#183B56]">
                          Giliran {item.turnNumber} · {item.playerName}
                        </p>
                        <p className="text-slate-600">{item.text}</p>
                      </div>
                      {item.answer && (
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold text-white shrink-0 ${
                            item.answer === 'yes' ? 'bg-[#15803D]' : 'bg-[#DC2626]'
                          }`}
                        >
                          {item.answer === 'yes' ? 'YA' : 'TIDAK'}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Permainan Selesai (ungkap kedua kartu rahasia) */}
      {gameState.phase === 'finished' && showGameOverModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <div>
              <span
                className={`inline-block text-xs font-bold uppercase px-2.5 py-1 rounded text-white ${
                  didIWin ? 'bg-[#15803D]' : 'bg-[#DC2626]'
                }`}
              >
                {didIWin ? 'Anda Menang!' : `${winner?.name ?? 'Lawan'} Menang`}
              </span>
              <h2 className="text-xl font-bold text-[#183B56] mt-2">Permainan Selesai</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">{gameState.winReason}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Kartu Anda
                </p>
                {mySecretChar && (
                  <>
                    <div className="w-16 h-20 mx-auto rounded border border-amber-400 overflow-hidden bg-white">
                      <CardArt item={mySecretChar} />
                    </div>
                    <p className="text-xs font-bold text-[#183B56] mt-1.5">
                      {mySecretChar.name}
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Kartu {opponent?.name ?? 'Lawan'}
                </p>
                {opponentSecretChar && (
                  <>
                    <div className="w-16 h-20 mx-auto rounded border border-amber-400 overflow-hidden bg-white">
                      <CardArt item={opponentSecretChar} />
                    </div>
                    <p className="text-xs font-bold text-[#183B56] mt-1.5">
                      {opponentSecretChar.name}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {role === 'host' ? (
                <button
                  type="button"
                  onClick={() => hostRef.current?.hostPlayAgain()}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white text-sm font-semibold px-4"
                >
                  Main Lagi
                </button>
              ) : (
                <p className="flex-1 text-xs text-slate-500 self-center">
                  Menunggu Host memulai ulang...
                </p>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="min-h-[44px] rounded-lg border border-slate-300 text-[#183B56] text-sm font-semibold px-4 hover:bg-slate-50"
              >
                Keluar Room
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail / Zoom Kartu (Kartu Rahasia maupun Kartu di Papan) */}
      {inspectedChar && themeItemMap.get(inspectedChar.id) && (() => {
        const item = themeItemMap.get(inspectedChar.id)!;
        const isFlippedOnBoard = gameState.myFlippedIds.includes(item.id);
        const isBoardContext = inspectedChar.context === 'board';

        return (
          <CharacterDetailModal
            item={item}
            subtitle={
              inspectedChar.context === 'secret'
                ? 'Kartu Rahasia Anda'
                : `Detail ${themeMeta.label}`
            }
            actionLabel={
              !isBoardContext
                ? undefined
                : guessMode
                  ? `Tebak ${item.name}!`
                  : isFlippedOnBoard
                    ? 'Buka Kembali Jendela'
                    : 'Tutup Jendela Ini'
            }
            actionVariant={guessMode ? 'amber' : 'primary'}
            onAction={
              isBoardContext
                ? () => {
                    if (guessMode) {
                      setPendingGuessId(item.id);
                    } else {
                      sendToggleFlip(item.id);
                    }
                    setInspectedChar(null);
                  }
                : undefined
            }
            onClose={() => setInspectedChar(null)}
          />
        );
      })()}

      {hostDisconnectedOverlay}
    </div>
  );
}
