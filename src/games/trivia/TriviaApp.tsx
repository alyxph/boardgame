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
import { PlayWaitingRoom } from '../../components/PlaySetup';
import { useGameGuideOnStart } from '../../components/GameGuide';
import {
  TriviaPeerClient,
  TriviaPeerHost,
  buildTriviaShareUrl,
  normalizeTriviaRoomCode,
} from '../../network/p2pManager';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import type { ConnectionStatus } from '../../types/game';
import { AnswerGrid } from './components/AnswerGrid';
import { LeaderboardModal } from './components/LeaderboardModal';
import { Lobby } from './components/Lobby';
import { QuestionCard } from './components/QuestionCard';
import { QuizSettingsFields } from './components/QuizSettingsFields';
import { RevealBanner } from './components/RevealBanner';
import { TimerBar } from './components/TimerBar';
import {
  TRIVIA_CATEGORIES,
  TRIVIA_CATEGORY_META,
} from './questions';
import { MAX_TRIVIA_PLAYERS, MIN_TRIVIA_PLAYERS } from './triviaEngine';
import type {
  TriviaHostState,
  TriviaSanitizedState,
} from './types';

interface TriviaAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

function getTriviaCues(
  previous: TriviaSanitizedState | null,
  next: TriviaSanitizedState,
  viewerId: string,
): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (!previous || previous.roomCode !== next.roomCode || previous.phase === 'waiting') {
    return next.phase === 'countdown' || next.phase === 'question' ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (previous.phase !== 'question' && next.phase === 'question') {
    cues.push('question');
  }
  if (previous.phase !== 'reveal' && next.phase === 'reveal' && next.reveal) {
    const mine = next.reveal.results.find((r) => r.playerId === viewerId);
    if (mine) {
      cues.push(mine.isCorrect ? 'yes' : 'no');
    }
  }
  if (previous.phase !== 'finished' && next.phase === 'finished') {
    const top = [...next.players].sort((a, b) => b.score - a.score)[0];
    cues.push(top?.id === viewerId ? 'win' : 'end');
  }
  return cues;
}

export function TriviaApp({ onBackToHome, initialRoomCode = '' }: TriviaAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<TriviaPeerHost | null>(null);
  const clientRef = useRef<TriviaPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<TriviaSanitizedState | null>(null);
  const [countdownNum, setCountdownNum] = useState(3);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostClosedInfo, setHostClosedInfo] = useState<{
    reason: string;
    canRetry: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  useWakeLock(Boolean(gameState));
  const isMatchActive = Boolean(
    gameState && gameState.phase !== 'waiting' && gameState.phase !== 'finished',
  );
  useGameGuideOnStart(isMatchActive);

  const getCues = useCallback(
    (previous: TriviaSanitizedState | null, next: TriviaSanitizedState) =>
      getTriviaCues(previous, next, playerIdRef.current),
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
    const host = new TriviaPeerHost({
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
        saveGameSession<TriviaHostState>('trivia', {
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
    const client = new TriviaPeerClient({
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
        saveGameSession<TriviaHostState>('trivia', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: nextState.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('trivia');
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

  // Pulihkan sesi Trivia tersimpan
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<TriviaHostState>('trivia');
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

  // Timer tampilan countdown 3-2-1
  useEffect(() => {
    if (!gameState || gameState.phase !== 'countdown') return;
    const update = () => {
      const rem = Math.max(0, gameState.phaseEndsAt - Date.now());
      setCountdownNum(Math.max(1, Math.ceil(rem / 1000)));
    };
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, [gameState]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startSoloBotMatch(playerIdRef.current, cleanName);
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
    const normalized = normalizeTriviaRoomCode(roomCodeInput);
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
    clearGameSession('trivia');
    setRole(null);
    setGameState(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('trivia');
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

  const handleSubmitAnswer = useCallback(
    (selectedIndex: 0 | 1 | 2 | 3) => {
      if (!gameState?.activeQuestion || gameState.phase !== 'question') return;
      if (gameState.mySelectedIndex !== null) return;
      const qId = gameState.activeQuestion.questionId;
      if (role === 'host') {
        hostRef.current?.hostSubmitAnswer(qId, selectedIndex);
      } else {
        clientRef.current?.submitAnswer(qId, selectedIndex);
      }
    },
    [gameState, role],
  );

  const myId = playerIdRef.current;

  const rankedPlayers = useMemo(() => {
    if (!gameState) return [];
    return [...gameState.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.correctCount - a.correctCount;
    });
  }, [gameState]);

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
        hostClosedInfo={hostClosedInfo?.reason ?? null}
        onSubmitBot={handleSubmitBot}
        onSubmitCreate={handleSubmitCreate}
        onSubmitJoin={handleSubmitJoin}
        onGoHome={handleGoHome}
      />
    );
  }

  const reconnectBanner =
    connectionStatus !== 'connected' ? (
      <div className="max-w-5xl w-full mx-auto px-3 pt-2">
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900 font-medium"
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
            className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold"
          >
            Sambung Sekarang
          </button>
        </div>
      </div>
    ) : null;

  // 2. Ruang Tunggu
  if (gameState.phase === 'waiting') {
    const isBotRoom = gameState.roomCode === 'MODE-BOT';
    const shareUrl = buildTriviaShareUrl(gameState.roomCode);
    const canStart = gameState.players.length >= MIN_TRIVIA_PLAYERS;
    const isRandomCats =
      gameState.settings.categories.length === 0 ||
      gameState.settings.categories.length === TRIVIA_CATEGORIES.length;

    return (
      <PlayWaitingRoom
        game="trivia"
        isBotRoom={isBotRoom}
        roomCode={gameState.roomCode}
        connectionStatus={connectionStatus}
        copiedField={copiedField}
        onCopyCode={() => copyToClipboard(gameState.roomCode, 'code')}
        onCopyLink={() => copyToClipboard(shareUrl, 'link')}
        onLeaveRoom={handleLeaveRoom}
        leaveLabel={isBotRoom ? 'Ganti Mode' : role === 'host' ? 'Tutup Room' : 'Keluar Room'}
        onBack={handleGoHome}
        banner={reconnectBanner}
      >
        <div className="room-stack">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="room-label m-0">Pengaturan Kuis</span>
              <span className="text-xs font-semibold text-[#53635a]">
                {gameState.settings.totalRounds} Soal • {gameState.settings.durationSec} dtk/soal
                {gameState.settings.customQuestions.length > 0
                  ? ` • +${gameState.settings.customQuestions.length} kustom`
                  : ''}
              </span>
            </div>

            {role === 'host' ? (
              <QuizSettingsFields
                selectedCategories={gameState.settings.categories}
                durationSec={gameState.settings.durationSec}
                totalRounds={gameState.settings.totalRounds}
                columnsClass="grid-cols-2 sm:grid-cols-3"
                onSelectAllCategories={() =>
                  hostRef.current?.hostUpdateSettings({ categories: [] })
                }
                onSelectCategory={(cat) =>
                  hostRef.current?.hostUpdateSettings({ categories: [cat] })
                }
                onDurationSecChange={(sec) =>
                  hostRef.current?.hostUpdateSettings({ durationSec: sec })
                }
                onTotalRoundsChange={(cnt) =>
                  hostRef.current?.hostUpdateSettings({ totalRounds: cnt })
                }
              />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {isRandomCats ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#214a3f] text-white">
                    Acak Semua Kategori
                  </span>
                ) : (
                  gameState.settings.categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: TRIVIA_CATEGORY_META[cat].color }}
                    >
                      {TRIVIA_CATEGORY_META[cat].label}
                    </span>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="room-section space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="room-label m-0">
                Peserta ({gameState.players.length}/{MAX_TRIVIA_PLAYERS})
              </h3>
              {role === 'host' && gameState.players.length < MAX_TRIVIA_PLAYERS && (
                <button
                  type="button"
                  onClick={() => hostRef.current?.hostAddBot()}
                  className="room-pill-btn"
                >
                  + Tambah Bot
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {gameState.players.map((p) => (
                <div key={p.id} className="room-player-row">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.connected || p.isBot ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-bold text-[#182621] truncate">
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

                  {role === 'host' && p.isBot && (
                    <button
                      type="button"
                      onClick={() => hostRef.current?.hostRemoveBot(p.id)}
                      className="text-xs font-semibold text-red-700 hover:underline shrink-0"
                    >
                      Hapus
                    </button>
                  )}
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
            <button
              type="button"
              disabled={!canStart}
              onClick={() => hostRef.current?.hostStartGame()}
              className="play-action"
            >
              {canStart
                ? 'Mulai Kuis'
                : `Minimal ${MIN_TRIVIA_PLAYERS} Peserta untuk Mulai`}
            </button>
          ) : (
            <p className="text-sm text-[#53635a] text-center font-medium">
              Menunggu Host memulai kuis...
            </p>
          )}
        </div>
      </PlayWaitingRoom>
    );
  }

  // 3. Countdown / Question / Reveal / Leaderboard / Finished
  const activeQ = gameState.activeQuestion;
  const activePlayerCount = gameState.players.filter(
    (p) => p.connected || p.isBot,
  ).length;
  const isReveal = gameState.phase === 'reveal';
  const isBotRoom = gameState.roomCode === 'MODE-BOT';

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#EEF2F6]">
      <GameHeader
        title="Trivia Cepat"
        room={isBotRoom ? 'Lawan Bot' : gameState.roomCode}
        details={`Soal ${Math.min(gameState.roundIndex + 1, gameState.totalRounds)}/${gameState.totalRounds}`}
        connection={connectionStatus}
        onBack={handleGoHome}
        onCopy={
          !isBotRoom
            ? () => copyToClipboard(buildTriviaShareUrl(gameState.roomCode), 'link')
            : undefined
        }
        onLeave={handleLeaveRoom}
        leaveLabel={isBotRoom ? 'Keluar' : role === 'host' ? 'Tutup Room' : 'Keluar'}
      />

      {reconnectBanner}

      {errorMessage && (
        <div className="max-w-5xl w-full mx-auto px-3 pt-2">
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-1.5 text-xs text-red-800 font-medium"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="font-bold text-red-700 hover:underline shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-5 py-4 sm:py-6 flex flex-col lg:flex-row gap-5 items-start">
        {/* Area Soal & Pilihan Utama */}
        <section className="flex-1 w-full max-w-3xl mx-auto space-y-4">
          {/* Strip skor ringkas di mobile */}
          <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1">
            {rankedPlayers.map((p, idx) => (
              <div
                key={p.id}
                className={[
                  'shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]',
                  p.id === myId
                    ? 'bg-[#183B56] border-[#183B56] text-white font-bold'
                    : 'bg-white border-slate-200 text-[#183B56] font-semibold',
                ].join(' ')}
              >
                <span className="opacity-75">#{idx + 1}</span>
                <span className="max-w-[82px] truncate">{p.name}</span>
                <span className="font-extrabold tabular-nums">
                  {p.score.toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>

          {gameState.phase === 'countdown' ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center shadow-sm space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
                Bersiap...
              </p>
              <p className="text-6xl font-black text-[#183B56] tabular-nums">
                {countdownNum}
              </p>
              <p className="text-sm font-semibold text-slate-600">
                Jawab secepat dan setepat mungkin untuk bonus skor maksimal!
              </p>
            </div>
          ) : activeQ ? (
            <>
              <TimerBar
                roundIndex={activeQ.roundIndex}
                totalRounds={activeQ.totalRounds}
                durationSec={activeQ.durationSec}
                endsAt={activeQ.endsAt}
                isQuestionActive={gameState.phase === 'question'}
                answeredCount={gameState.answeredPlayerIds.length}
                totalPlayers={activePlayerCount}
              />

              <QuestionCard category={activeQ.category} prompt={activeQ.prompt} />

              <AnswerGrid
                options={activeQ.options}
                lockedIndex={gameState.mySelectedIndex}
                correctIndex={gameState.reveal?.correctIndex ?? null}
                isReveal={isReveal}
                disabled={gameState.phase !== 'question'}
                onSelect={handleSubmitAnswer}
              />

              {isReveal && gameState.reveal && (
                <RevealBanner
                  reveal={gameState.reveal}
                  myPlayerId={myId}
                  options={activeQ.options}
                />
              )}

              {!isReveal && (
                <p className="hidden sm:block text-[11px] text-slate-500 text-center">
                  Shortcut keyboard: tekan <strong>1–4</strong> atau <strong>A–D</strong> untuk
                  mengunci jawaban lebih cepat.
                </p>
              )}
            </>
          ) : null}
        </section>

        {/* Panel Peringkat Langsung di Desktop */}
        <aside className="hidden lg:block w-72 shrink-0 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#183B56]">
              Peringkat Langsung
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {rankedPlayers.length} pemain
            </span>
          </div>

          <div className="space-y-1.5">
            {rankedPlayers.map((p, idx) => {
              const hasAnswered = gameState.answeredPlayerIds.includes(p.id);
              const isMe = p.id === myId;
              return (
                <div
                  key={p.id}
                  className={[
                    'flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs',
                    isMe
                      ? 'bg-slate-100 border-[#183B56] font-bold text-[#183B56]'
                      : 'bg-white border-slate-200 text-slate-700',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-4 text-center font-extrabold tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="truncate font-bold text-[#183B56]">
                      {p.name}
                    </span>
                    {gameState.phase === 'question' && hasAnswered && (
                      <span
                        title="Sudah mengunci jawaban"
                        className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    {p.streak >= 3 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                        x{p.streak}
                      </span>
                    )}
                    <span className="font-extrabold text-[#183B56]">
                      {p.score.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </main>

      {(gameState.phase === 'leaderboard' || gameState.phase === 'finished') && (
        <LeaderboardModal
          mode={gameState.phase === 'finished' ? 'finished' : 'interim'}
          players={gameState.players}
          myPlayerId={myId}
          roundIndex={gameState.roundIndex}
          totalRounds={gameState.totalRounds}
          isHost={role === 'host'}
          onPlayAgain={() => hostRef.current?.hostPlayAgain()}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
