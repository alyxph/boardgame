import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { playGameCues } from '../../audio/gameAudio';
import { getUnoCues } from '../../audio/gameSoundCues';
import { useGameSounds } from '../../audio/useGameSounds';
import { useGameGuideOnStart } from '../../components/GameGuide';
import { GameHeader } from '../../components/GameHeader';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import type { ConnectionStatus } from '../../types/game';
import { UnoCardView } from './components/UnoCardView';
import { UnoLobby } from './components/UnoLobby';
import { UnoScoreModal } from './components/UnoScoreModal';
import { UnoWaitingRoom } from './components/UnoWaitingRoom';
import { WildColorModal } from './components/WildColorModal';
import { UNO_COLOR_META, sortUnoHand } from './deck';
import {
  UnoPeerClient,
  UnoPeerHost,
  buildUnoShareUrl,
  normalizeUnoRoomCode,
} from './p2pManager';
import type {
  UnoCard,
  UnoColor,
  UnoEmoteEvent,
  UnoHostState,
  UnoSanitizedState,
  UnoSettings,
} from './types';

const UNO_EMOTES = ['🔥', '😂', '😱', '😤', '👏', '😎'] as const;

interface UnoAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

export function UnoApp({ onBackToHome, initialRoomCode = '' }: UnoAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<UnoPeerHost | null>(null);
  const clientRef = useRef<UnoPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<UnoSanitizedState | null>(null);
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [sortHandEnabled, setSortHandEnabled] = useState(true);
  const [shakingCardId, setShakingCardId] = useState<string | null>(null);
  const [hintText, setHintText] = useState<string | null>(null);
  const [callout, setCallout] = useState<{
    id: number;
    text: string;
    tone: 'red' | 'amber' | 'sky' | 'emerald';
  } | null>(null);
  const [tableShaking, setTableShaking] = useState(false);
  const [activeEmotes, setActiveEmotes] = useState<UnoEmoteEvent[]>([]);

  const lastSeqRef = useRef<number | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeCardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  useGameSounds(gameState, getUnoCues);

  const teardown = useCallback(() => {
    hostRef.current?.destroy(true);
    hostRef.current = null;
    clientRef.current?.leaveRoom(true);
    clientRef.current = null;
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

  const pushEmote = useCallback((event: UnoEmoteEvent) => {
    setActiveEmotes((prev) => [...prev.slice(-3), event]);
    setTimeout(() => {
      setActiveEmotes((prev) => prev.filter((item) => item.id !== event.id));
    }, 1550);
  }, []);

  const attachHostInstance = useCallback(
    (name: string) => {
      const host = new UnoPeerHost({
        onStatusChange: (status, detail) => {
          setConnectionStatus(status);
          setStatusDetail(detail ?? '');
        },
        onStateChange: (nextState) => {
          setGameState(nextState);
          setErrorMessage(null);
        },
        onEmote: pushEmote,
        onError: (msg) => setErrorMessage(msg),
        onHostStatePersist: (hostState) => {
          saveGameSession<UnoHostState>('uno', {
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
    },
    [pushEmote],
  );

  const attachClientInstance = useCallback(
    (name: string, code: string) => {
      const client = new UnoPeerClient({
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
          saveGameSession<UnoHostState>('uno', {
            role: 'client',
            playerId: playerIdRef.current,
            roomCode: nextState.roomCode || code,
            playerName: name,
          });
        },
        onEmote: pushEmote,
        onActionError: (msg) => setErrorMessage(msg),
        onHostClosed: (reason, canRetry = false) => {
          if (!canRetry) {
            clearGameSession('uno');
            setGameState(null);
            setRole(null);
          }
          setHostClosedInfo({ reason, canRetry });
        },
      });
      clientRef.current = client;
      return client;
    },
    [pushEmote],
  );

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

  // Pulihkan sesi UNO tersimpan bila reload
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<UnoHostState>('uno');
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

  // Tutup modal pilih warna jika bukan lagi giliran kita atau ronde berakhir
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') {
      setPendingWildCard(null);
      return;
    }
    const active = gameState.players[gameState.currentTurnIndex];
    if (!active || active.id !== gameState.myPlayerId) {
      setPendingWildCard(null);
    }
  }, [gameState]);

  // Callout burst & getaran meja saat kartu aksi/UNO dimainkan
  useEffect(() => {
    if (!gameState || gameState.phase === 'waiting') {
      lastSeqRef.current = null;
      setCallout(null);
      setTableShaking(false);
      return;
    }
    if (lastSeqRef.current === null) {
      lastSeqRef.current = gameState.lastActionSeq;
      return;
    }
    if (gameState.lastActionSeq <= lastSeqRef.current || !gameState.lastAction) {
      return;
    }
    lastSeqRef.current = gameState.lastActionSeq;
    const act = gameState.lastAction;

    let burstText: string | null = null;
    let burstTone: 'red' | 'amber' | 'sky' | 'emerald' = 'amber';
    let shouldShake = false;

    if (act.type === 'catch_uno') {
      burstText = 'TERTANGKAP! +2 😱';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.type === 'play_uno' || act.type === 'call_uno') {
      burstText = 'UNO!! 🎉';
      burstTone = 'amber';
    } else if (act.card?.value === 'wild4') {
      burstText = 'WILD +4! 🔥';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.card?.value === 'draw2') {
      burstText = '+2! ⚡';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.card?.value === 'skip') {
      burstText = 'SKIP! ⊘';
      burstTone = 'sky';
    } else if (act.card?.value === 'reverse') {
      burstText = 'REVERSE! ⇄';
      burstTone = 'emerald';
    } else if (act.type === 'draw_penalty') {
      shouldShake = true;
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    if (burstText) {
      setCallout({ id: act.seq, text: burstText, tone: burstTone });
      timers.push(setTimeout(() => setCallout(null), 1250));
    }
    if (shouldShake) {
      setTableShaking(true);
      timers.push(setTimeout(() => setTableShaking(false), 360));
    }
    return () => timers.forEach(clearTimeout);
  }, [gameState]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startSoloBotMatch(playerIdRef.current, cleanName, 2);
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
    const normalized = normalizeUnoRoomCode(roomCodeInput);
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
    clearGameSession('uno');
    setRole(null);
    setGameState(null);
    setPendingWildCard(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('uno');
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

  const copyText = useCallback(async (text: string, field: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // abaikan
    }
  }, []);

  const displayedHand = useMemo(() => {
    if (!gameState) return [];
    return sortHandEnabled ? sortUnoHand(gameState.myHand) : gameState.myHand;
  }, [gameState, sortHandEnabled]);

  const playableSet = useMemo(
    () => new Set(gameState?.playableCardIds ?? []),
    [gameState?.playableCardIds],
  );

  // Aksi permainan
  const showQuickHint = (text: string, cardId: string, soundCue: 'no' | 'pass') => {
    playGameCues([soundCue]);
    setShakingCardId(cardId);
    setHintText(text);
    if (shakeCardTimerRef.current) clearTimeout(shakeCardTimerRef.current);
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    shakeCardTimerRef.current = setTimeout(() => setShakingCardId(null), 320);
    hintTimerRef.current = setTimeout(() => setHintText(null), 1900);
  };

  const handlePlayCard = (card: UnoCard) => {
    if (!gameState || gameState.phase !== 'playing') return;
    const active = gameState.players[gameState.currentTurnIndex];
    const myTurn = active?.id === gameState.myPlayerId;
    if (!myTurn) {
      showQuickHint(`Tunggu giliran ${active?.name ?? 'lawan'} selesai dulu.`, card.id, 'pass');
      return;
    }
    if (!playableSet.has(card.id)) {
      if (gameState.pendingDrawCount > 0 && gameState.pendingDrawType) {
        const needed = gameState.pendingDrawType === 'draw2' ? '+2' : 'Wild +4';
        showQuickHint(
          `Kena penalti +${gameState.pendingDrawCount} — tumpuk ${needed} atau ketuk dek untuk ambil.`,
          card.id,
          'no',
        );
      } else if (gameState.drawnCardId) {
        showQuickHint(
          'Mainkan kartu berlabel Baru atau tekan Lewati Giliran.',
          card.id,
          'no',
        );
      } else {
        const colorLabel = UNO_COLOR_META[gameState.activeColor].label;
        const valLabel = gameState.topCard?.value.toUpperCase() ?? '';
        showQuickHint(
          `Belum cocok — butuh warna ${colorLabel}, angka/simbol ${valLabel}, atau Wild.`,
          card.id,
          'no',
        );
      }
      return;
    }
    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }
    if (role === 'host') {
      hostRef.current?.playCard(card.id);
    } else {
      clientRef.current?.playCard(card.id);
    }
  };

  const handleSendEmote = (emoji: string) => {
    playGameCues(['chip']);
    if (role === 'host') {
      hostRef.current?.sendEmote(emoji);
    } else {
      clientRef.current?.sendEmote(emoji);
    }
  };

  const handleConfirmWildColor = (color: UnoColor) => {
    if (!pendingWildCard) return;
    const cardId = pendingWildCard.id;
    setPendingWildCard(null);
    if (role === 'host') {
      hostRef.current?.playCard(cardId, color);
    } else {
      clientRef.current?.playCard(cardId, color);
    }
  };

  const handleDrawCard = () => {
    if (role === 'host') {
      hostRef.current?.drawCard();
    } else {
      clientRef.current?.drawCard();
    }
  };

  const handlePassTurn = () => {
    if (role === 'host') {
      hostRef.current?.passTurn();
    } else {
      clientRef.current?.passTurn();
    }
  };

  const handleCallUno = () => {
    if (role === 'host') {
      hostRef.current?.callUno();
    } else {
      clientRef.current?.callUno();
    }
  };

  const handleCatchUno = () => {
    if (role === 'host') {
      hostRef.current?.catchUno();
    } else {
      clientRef.current?.catchUno();
    }
  };

  const handleUpdateSettings = (partial: Partial<UnoSettings>) => {
    hostRef.current?.updateSettings(partial);
  };

  // Screen 1: Lobby
  if (!gameState) {
    return (
      <UnoLobby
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
        hostClosedInfo={hostClosedInfo?.reason ?? null}
        onSubmitBot={handleSubmitBot}
        onSubmitCreate={handleSubmitCreate}
        onSubmitJoin={handleSubmitJoin}
        onGoHome={handleGoHome}
      />
    );
  }

  // Screen 2: Ruang Tunggu
  if (gameState.phase === 'waiting') {
    return (
      <UnoWaitingRoom
        gameState={gameState}
        isHost={role === 'host'}
        connectionStatus={connectionStatus}
        copiedField={copiedField}
        errorMessage={errorMessage}
        onCopyCode={() => copyText(gameState.roomCode, 'code')}
        onCopyLink={() => copyText(buildUnoShareUrl(gameState.roomCode), 'link')}
        onAddBot={() => hostRef.current?.addBot()}
        onRemoveBot={(botId) => hostRef.current?.removeBot(botId)}
        onUpdateSettings={handleUpdateSettings}
        onStartGame={() => hostRef.current?.startGame()}
        onLeaveRoom={handleLeaveRoom}
        onGoHome={handleGoHome}
      />
    );
  }

  // Screen 3: Meja Permainan UNO
  const isHost = role === 'host';
  const isBotRoom = gameState.roomCode === 'MODE-BOT';
  const myId = gameState.myPlayerId;
  const myIndex = gameState.players.findIndex((p) => p.id === myId);
  const activePlayer = gameState.players[gameState.currentTurnIndex] ?? null;
  const myPlayer = myIndex >= 0 ? gameState.players[myIndex] : null;
  const isMyTurn =
    gameState.phase === 'playing' && activePlayer?.id === myId;

  // Urutkan lawan sesuai urutan duduk setelah pemain saat ini
  const opponents =
    myIndex >= 0
      ? [
          ...gameState.players.slice(myIndex + 1),
          ...gameState.players.slice(0, myIndex),
        ]
      : gameState.players.filter((p) => p.id !== myId);

  const activeColorMeta = UNO_COLOR_META[gameState.activeColor];
  const canCallUno =
    gameState.phase === 'playing' &&
    ((isMyTurn && gameState.myHand.length === 2 && !gameState.unoArmed) ||
      (gameState.myHand.length === 1 && gameState.unoVulnerablePlayerId === myId));
  const vulnerableOpponent =
    gameState.phase === 'playing' &&
    gameState.unoVulnerablePlayerId &&
    gameState.unoVulnerablePlayerId !== myId
      ? gameState.players.find((p) => p.id === gameState.unoVulnerablePlayerId) ?? null
      : null;

  const canDraw = isMyTurn && !gameState.drawnCardId;
  const canPass = isMyTurn && Boolean(gameState.drawnCardId);
  const modeSummary =
    gameState.settings.matchMode === 'single_round'
      ? '1 Ronde Cepat'
      : `Ronde ${gameState.roundNumber} · Target ${gameState.settings.targetScore} pt`;

  return (
    <div className="game-table min-h-[100dvh] flex flex-col" data-game="uno">
      <GameHeader
        title="UNO"
        room={isBotRoom ? undefined : gameState.roomCode}
        details={modeSummary}
        connection={isBotRoom ? undefined : connectionStatus}
        sticky
        onBack={handleGoHome}
        onCopy={
          isBotRoom ? undefined : () => copyText(buildUnoShareUrl(gameState.roomCode), 'link')
        }
        onLeave={handleLeaveRoom}
        leaveLabel={isHost ? 'Tutup' : 'Keluar'}
      />

      {copiedField === 'link' && (
        <div className="bg-emerald-600 px-3 py-1 text-center text-xs font-bold text-white">
          Link room UNO disalin ke clipboard!
        </div>
      )}

      {!isBotRoom && connectionStatus !== 'connected' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs text-amber-900 font-medium"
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
            className="px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0 cursor-pointer"
          >
            Sambung Sekarang
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 px-4 py-2 text-xs sm:text-sm font-semibold text-red-700 flex items-center justify-between gap-2"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-500 hover:text-red-700 font-bold px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Area Utama Permainan */}
      <main className="w-full max-w-[1520px] mx-auto flex-1 flex flex-col justify-between gap-2.5 sm:gap-3 px-2 sm:px-4 py-2 sm:py-3">
        {/* Daftar Lawan */}
        <section aria-label="Daftar pemain lawan" className="flex gap-2 overflow-x-auto pb-1">
          {opponents.map((opp) => {
            const isOppTurn = activePlayer?.id === opp.id && gameState.phase === 'playing';
            const isVulnerable = gameState.unoVulnerablePlayerId === opp.id;
            const miniCards = Math.min(5, Math.max(0, opp.cardCount));
            return (
              <div
                key={opp.id}
                className={`min-w-[8.75rem] flex-1 max-w-[16rem] rounded-xl border bg-white px-3 py-2 shadow-xs transition-colors ${
                  isOppTurn
                    ? 'border-amber-500 ring-2 ring-amber-400/70'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        opp.connected ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate text-xs sm:text-sm font-extrabold text-slate-800">
                      {opp.name}
                    </span>
                  </div>
                  {opp.hasCalledUno && (
                    <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      UNO!
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                    <span className="inline-flex items-center">
                      {Array.from({ length: miniCards }, (_, i) => (
                        <span
                          key={i}
                          className="inline-block w-2.5 h-4 -ml-1 first:ml-0 rounded-[2px] bg-[#0F172A] border border-white shadow-xs"
                        />
                      ))}
                    </span>
                    {opp.cardCount} kartu
                  </span>
                  {gameState.settings.matchMode === 'target_score' && (
                    <span className="font-semibold text-slate-500">{opp.score} pt</span>
                  )}
                </div>

                {isVulnerable && (
                  <button
                    type="button"
                    onClick={handleCatchUno}
                    className="mt-1.5 w-full rounded-lg bg-red-600 hover:bg-red-700 px-2 py-1 text-[11px] font-extrabold text-white animate-pulse cursor-pointer"
                  >
                    Tangkap UNO! (+2)
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Meja Tengah: Status, Dek Ambil, & Tumpukan Buang */}
        <section
          className="game-playing-surface relative flex-1 min-h-[16rem] rounded-2xl border p-4 sm:p-6 text-white flex flex-col items-center justify-center gap-4 overflow-hidden"
          style={{
            backgroundImage: `radial-gradient(circle at 60% 50%, ${activeColorMeta.bg}33, transparent 58%)`,
          }}
        >
          {/* Gelembung Emote Melayang */}
          {activeEmotes.length > 0 && (
            <div className="pointer-events-none absolute top-3 right-3 z-30 flex flex-col items-end gap-1.5">
              {activeEmotes.map((em) => (
                <div
                  key={em.id}
                  className="float-up-fade rounded-full bg-white/95 px-3 py-1 text-xs sm:text-sm font-extrabold text-slate-900 shadow-lg border border-slate-200 flex items-center gap-1.5"
                >
                  <span className="text-base sm:text-lg leading-none">{em.emoji}</span>
                  <span>{em.playerName}</span>
                </div>
              ))}
            </div>
          )}

          {/* Callout Burst Aksi Dramatis */}
          {callout && (
            <div
              key={callout.id}
              className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
            >
              <div
                className={`banner-burst rounded-2xl px-5 py-2.5 text-xl sm:text-3xl font-black tracking-wide shadow-2xl border-2 border-white ${
                  callout.tone === 'red'
                    ? 'bg-red-600 text-white'
                    : callout.tone === 'sky'
                      ? 'bg-sky-600 text-white'
                      : callout.tone === 'emerald'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-400 text-slate-950'
                }`}
              >
                {callout.text}
              </div>
            </div>
          )}
          {/* Status Strip */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
            <span
              className={`rounded-full px-3 py-1 font-extrabold ${
                isMyTurn
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-white/15 text-white'
              }`}
            >
              {isMyTurn ? 'Giliran Anda!' : `Giliran ${activePlayer?.name ?? '...'}`}
            </span>

            <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
              {gameState.direction === 1 ? '↻ Searah' : '↺ Berlawanan'}
            </span>

            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-extrabold shadow-xs"
              style={{
                backgroundColor: activeColorMeta.pillBg,
                color: activeColorMeta.pillText,
              }}
            >
              <span
                className="h-3 w-3 rounded-full border border-black/20"
                style={{ backgroundColor: activeColorMeta.bg }}
              />
              Warna: {activeColorMeta.label}
            </span>

            {gameState.pendingDrawCount > 0 && (
              <span className="rounded-full bg-red-600 px-3 py-1 font-black text-white shadow animate-pulse">
                Penalti +{gameState.pendingDrawCount}
              </span>
            )}
          </div>

          {/* Tumpukan Dek & Buang */}
          <div className="flex items-center justify-center gap-6 sm:gap-10 py-1">
            {/* Dek Ambil Kartu */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="relative">
                <UnoCardView
                  faceDown
                  size="lg"
                  disabled={!canDraw}
                  onClick={canDraw ? handleDrawCard : undefined}
                />
                {gameState.pendingDrawCount > 0 && canDraw && (
                  <span className="pointer-events-none absolute -top-2 -right-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white shadow">
                    +{gameState.pendingDrawCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-semibold text-white/85">
                {canDraw
                  ? gameState.pendingDrawCount > 0
                    ? `Ketuk ambil +${gameState.pendingDrawCount}`
                    : `Ketuk ambil (${gameState.drawPileCount})`
                  : `Dek (${gameState.drawPileCount})`}
              </span>
            </div>

            {/* Tumpukan Buang */}
            <div className="flex flex-col items-center gap-1.5">
              <div className={`relative ${tableShaking ? 'table-shake' : ''}`}>
                {gameState.discardPreview.slice(0, -1).map((prevCard, idx, arr) => {
                  const offset = (arr.length - idx) * 3;
                  return (
                    <div
                      key={prevCard.id}
                      aria-hidden="true"
                      style={{
                        transform: `translate(${-offset}px, ${offset * 0.5}px) rotate(${
                          idx % 2 === 0 ? -4 : 4
                        }deg)`,
                      }}
                      className="pointer-events-none absolute inset-0 opacity-65"
                    >
                      <UnoCardView card={prevCard} size="lg" />
                    </div>
                  );
                })}
                {gameState.topCard && (
                  <div
                    key={`${gameState.topCard.id}-${gameState.lastActionSeq}`}
                    className="relative z-10 uno-card-drop"
                  >
                    <UnoCardView card={gameState.topCard} size="lg" />
                  </div>
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-semibold text-white/85">
                Kartu Teratas
              </span>
            </div>
          </div>

          {/* Log Aksi Terakhir */}
          {gameState.lastAction && (
            <p className="max-w-xl text-center text-xs sm:text-sm font-medium text-white/90 bg-black/20 rounded-xl px-3.5 py-1.5">
              {gameState.lastAction.text}
            </p>
          )}
        </section>

        {/* Dock Tangan Pemain */}
        <section
          aria-label="Kartu tangan Anda"
          className="game-dock rounded-2xl border p-3 sm:p-4"
        >
          {/* Bar Info & Tombol Aksi */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <span className="font-extrabold text-slate-900">
                {myPlayer?.name ?? 'Anda'}: {gameState.myHand.length} kartu
              </span>
              {gameState.settings.matchMode === 'target_score' && myPlayer && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {myPlayer.score} pt
                </span>
              )}
              {(myPlayer?.hasCalledUno || gameState.unoArmed) && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-slate-950">
                  UNO Siap!
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {vulnerableOpponent && (
                <button
                  type="button"
                  onClick={handleCatchUno}
                  className="min-h-9 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-xs font-extrabold text-white animate-pulse cursor-pointer"
                >
                  Tangkap {vulnerableOpponent.name}! (+2)
                </button>
              )}

              <button
                type="button"
                disabled={!canCallUno}
                onClick={handleCallUno}
                className={`min-h-9 rounded-lg px-3 text-xs font-black transition-all ${
                  canCallUno
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow ring-2 ring-amber-500/60 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                UNO!
              </button>

              {canDraw && (
                <button
                  type="button"
                  onClick={handleDrawCard}
                  className={`min-h-9 rounded-lg px-3 text-xs font-extrabold text-white cursor-pointer ${
                    gameState.pendingDrawCount > 0
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-slate-800 hover:bg-slate-900'
                  }`}
                >
                  {gameState.pendingDrawCount > 0
                    ? `Ambil +${gameState.pendingDrawCount}`
                    : 'Ambil Kartu'}
                </button>
              )}

              {canPass && (
                <button
                  type="button"
                  onClick={handlePassTurn}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  Lewati Giliran
                </button>
              )}

              <button
                type="button"
                onClick={() => setSortHandEnabled((prev) => !prev)}
                className={`min-h-9 rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                  sortHandEnabled
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                {sortHandEnabled ? 'Urut Warna ✓' : 'Urutkan'}
              </button>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 px-1.5 py-1">
                {UNO_EMOTES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendEmote(emoji)}
                    aria-label={`Kirim reaksi ${emoji}`}
                    className="h-7 w-7 rounded-md hover:bg-white active:scale-90 text-sm transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {hintText && (
            <p className="mt-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
              {hintText}
            </p>
          )}

          {isMyTurn && gameState.drawnCardId && (
            <p className="mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              Kartu yang baru Anda ambil bisa langsung dimainkan — ketuk kartu berlabel{' '}
              <strong>Baru</strong> atau tekan <strong>Lewati Giliran</strong>.
            </p>
          )}

          {/* Deretan Kartu Tangan */}
          <div className="mt-2 flex items-end overflow-x-auto pt-6 pb-2 px-2">
            {displayedHand.map((card) => {
              const isPlayable = playableSet.has(card.id);
              return (
                <UnoCardView
                  key={card.id}
                  card={card}
                  size="md"
                  playable={isPlayable}
                  shaking={shakingCardId === card.id}
                  isNew={card.id === gameState.drawnCardId}
                  disabled={gameState.phase !== 'playing'}
                  onClick={() => handlePlayCard(card)}
                  className="-ml-2 sm:-ml-1.5 first:ml-0 hover:z-20"
                />
              );
            })}
          </div>
        </section>
      </main>

      <WildColorModal
        card={pendingWildCard}
        onSelectColor={handleConfirmWildColor}
        onCancel={() => setPendingWildCard(null)}
      />

      <UnoScoreModal
        gameState={gameState}
        isHost={isHost}
        onNextRound={() => hostRef.current?.startNextRound()}
        onPlayAgain={() => hostRef.current?.playAgain()}
        onLeave={handleLeaveRoom}
      />
    </div>
  );
}
