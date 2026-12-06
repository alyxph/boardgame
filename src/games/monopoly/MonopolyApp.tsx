import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { playGameCues } from '../../audio/gameAudio';
import { getMonopolyCues } from '../../audio/gameSoundCues';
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
import { BOARD_TILES, MONOPOLY_TOKENS } from './boardData';
import { AuctionModal } from './components/AuctionModal';
import { LandingEventCardModal } from './components/LandingEventCardModal';
import { MonopolyBoard } from './components/MonopolyBoard';
import { MonopolyEndModal } from './components/MonopolyEndModal';
import { MonopolyLobby } from './components/MonopolyLobby';
import { MonopolyWaitingRoom } from './components/MonopolyWaitingRoom';
import { PropertyManagerModal } from './components/PropertyManagerModal';
import { TileDetailModal } from './components/TileDetailModal';
import { TradeModal } from './components/TradeModal';
import {
  MonopolyPeerClient,
  MonopolyPeerHost,
  buildMonopolyShareUrl,
  normalizeMonopolyRoomCode,
} from './p2pManager';
import { calculatePlayerNetWorth } from './rules';
import type {
  MonopolyEmoteEvent,
  MonopolyHostState,
  MonopolySanitizedState,
  MonopolySettings,
  TradeOffer,
} from './types';

const MONOPOLY_EMOTES = ['💸', '😎', '😱', '😂', '🔥', '🙏'] as const;

interface MonopolyAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

export function MonopolyApp({ onBackToHome, initialRoomCode = '' }: MonopolyAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<MonopolyPeerHost | null>(null);
  const clientRef = useRef<MonopolyPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<MonopolySanitizedState | null>(null);
  const [selectedTileIndex, setSelectedTileIndex] = useState<number | null>(null);
  const [showPropertiesModal, setShowPropertiesModal] = useState(false);
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showLandingCard, setShowLandingCard] = useState(false);

  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [movingPlayerId, setMovingPlayerId] = useState<string | null>(null);
  const [dicePhase, setDicePhase] = useState<'idle' | 'rolling' | 'reveal' | 'moving'>('idle');
  const [visualDice, setVisualDice] = useState<[number, number] | null>(null);
  const [boardCallout, setBoardCallout] = useState<{
    id: number;
    text: string;
    tone: 'emerald' | 'red' | 'amber';
  } | null>(null);
  const [boardShake, setBoardShake] = useState(false);
  const [activeEmotes, setActiveEmotes] = useState<MonopolyEmoteEvent[]>([]);
  const [cashDeltas, setCashDeltas] = useState<
    Array<{ id: string; playerId: string; delta: number }>
  >([]);
  const [cashNotices, setCashNotices] = useState<
    Array<{ id: string; delta: number; reason: string; newCash: number }>
  >([]);

  const prevPositionsRef = useRef<Record<string, number> | null>(null);
  const prevCashRef = useRef<Record<string, number> | null>(null);
  const lastCashNoticeSeqRef = useRef<number>(0);
  const lastEventSeqRef = useRef<number>(0);
  const lastLandingModalSeqRef = useRef<number | null>(null);
  const lastJailTurnKeyRef = useRef<string | null>(null);
  const lastAnimatedRollSeqRef = useRef<number>(0);
  const animTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isAnimatingRef = useRef(false);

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
  useGameSounds(gameState, getMonopolyCues);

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

  const pushEmote = useCallback((event: MonopolyEmoteEvent) => {
    setActiveEmotes((prev) => [...prev.slice(-3), event]);
    setTimeout(() => {
      setActiveEmotes((prev) => prev.filter((item) => item.id !== event.id));
    }, 1550);
  }, []);

  const attachHostInstance = useCallback(
    (name: string) => {
      const host = new MonopolyPeerHost({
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
          saveGameSession<MonopolyHostState>('monopoly', {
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
      const client = new MonopolyPeerClient({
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
          saveGameSession<MonopolyHostState>('monopoly', {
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
            clearGameSession('monopoly');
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
      animTimersRef.current.forEach(clearTimeout);
      animTimersRef.current = [];
      suspendForUnload();
    };
  }, [suspendForUnload]);

  // Animasi 3 tahap: lempar dadu -> berhenti & pamer angka -> bidak jalan satu per satu
  useEffect(() => {
    if (!gameState || gameState.phase === 'waiting') {
      animTimersRef.current.forEach(clearTimeout);
      animTimersRef.current = [];
      isAnimatingRef.current = false;
      prevPositionsRef.current = null;
      lastAnimatedRollSeqRef.current = 0;
      setDisplayPositions({});
      setMovingPlayerId(null);
      setDicePhase('idle');
      setVisualDice(null);
      return;
    }

    const actualMap: Record<string, number> = {};
    for (const p of gameState.players) {
      actualMap[p.id] = p.position;
    }

    if (prevPositionsRef.current === null) {
      prevPositionsRef.current = actualMap;
      lastAnimatedRollSeqRef.current = gameState.lastActionSeq;
      isAnimatingRef.current = false;
      setDisplayPositions(actualMap);
      setVisualDice(gameState.lastDice);
      setDicePhase('idle');
      return;
    }

    const prevMap = prevPositionsRef.current;
    const latestRoll = [...gameState.logs].reverse().find((l) => l.type === 'roll');
    const hasNewRoll = Boolean(latestRoll && latestRoll.seq > lastAnimatedRollSeqRef.current);
    if (hasNewRoll && latestRoll) {
      lastAnimatedRollSeqRef.current = latestRoll.seq;
    }

    const movedPlayer =
      gameState.players.find(
        (p) => !p.bankrupt && prevMap[p.id] !== undefined && prevMap[p.id] !== p.position,
      ) ?? null;

    if (!hasNewRoll && !movedPlayer) {
      prevPositionsRef.current = actualMap;
      if (!isAnimatingRef.current) {
        setDisplayPositions(actualMap);
        setVisualDice(gameState.lastDice);
      }
      return;
    }

    animTimersRef.current.forEach(clearTimeout);
    animTimersRef.current = [];
    prevPositionsRef.current = actualMap;
    isAnimatingRef.current = true;
    setShowLandingCard(false);

    const scheduled: ReturnType<typeof setTimeout>[] = [];

    if (hasNewRoll && gameState.lastDice) {
      const finalDice = gameState.lastDice;
      setDicePhase('rolling');
      setMovingPlayerId(null);

      // Tahap 1 (0ms-480ms): dadu jatuh dari atas lalu berguling
      for (const t of [0, 140, 270, 380]) {
        scheduled.push(
          setTimeout(() => {
            setVisualDice([
              Math.floor(Math.random() * 6) + 1,
              Math.floor(Math.random() * 6) + 1,
            ]);
          }, t),
        );
      }

      // Tahap 2 (480ms-900ms): dadu mendarat & tampilkan angka hasil sebelum jalan
      scheduled.push(
        setTimeout(() => {
          setDicePhase('reveal');
          setVisualDice(finalDice);
          playGameCues([finalDice[0] === finalDice[1] ? 'cash' : 'chip']);
        }, 480),
      );
    } else {
      setVisualDice(gameState.lastDice);
    }

    if (movedPlayer) {
      const startPos = prevMap[movedPlayer.id];
      const endPos = movedPlayer.position;
      const path: number[] = [];

      if (movedPlayer.inJail && endPos === 10) {
        path.push(10);
      } else if (
        gameState.lastDrawnCard?.effect.kind === 'move_rel' &&
        (startPos - endPos + 40) % 40 === 3
      ) {
        for (let step = 1; step <= 3; step++) {
          path.push((startPos - step + 40) % 40);
        }
      } else {
        let cur = startPos;
        let guard = 0;
        while (cur !== endPos && guard < 40) {
          cur = (cur + 1) % 40;
          path.push(cur);
          guard += 1;
        }
      }

      const startDelay = hasNewRoll ? 900 : 50;
      const stepMs = path.length > 12 ? 95 : 140;

      // Pertahankan bidak di titik awal selama dadu berputar & pamer hasil
      setDisplayPositions({ ...actualMap, [movedPlayer.id]: startPos });

      // Tahap 3: bidak meluncur satu per satu
      path.forEach((tilePos, idx) => {
        scheduled.push(
          setTimeout(() => {
            if (idx === 0) {
              setDicePhase('moving');
              setMovingPlayerId(movedPlayer.id);
            }
            setDisplayPositions({ ...actualMap, [movedPlayer.id]: tilePos });
            if (idx % 2 === 0 || idx === path.length - 1) {
              playGameCues(['pawn']);
            }
          }, startDelay + idx * stepMs),
        );
      });

      scheduled.push(
        setTimeout(() => {
          isAnimatingRef.current = false;
          setDicePhase('idle');
          setMovingPlayerId(null);
          setDisplayPositions(actualMap);
        }, startDelay + path.length * stepMs + 110),
      );
    } else {
      const endDelay = hasNewRoll ? 900 : 0;
      scheduled.push(
        setTimeout(() => {
          isAnimatingRef.current = false;
          setDicePhase('idle');
          setMovingPlayerId(null);
          setDisplayPositions(actualMap);
        }, endDelay),
      );
    }

    animTimersRef.current = scheduled;
  }, [gameState]);

  // Pantau perubahan kas pemain untuk menampilkan angka delta uang melayang & banner alasan
  useEffect(() => {
    if (!gameState || gameState.phase === 'waiting') {
      prevCashRef.current = null;
      lastCashNoticeSeqRef.current = 0;
      setCashDeltas([]);
      setCashNotices([]);
      return;
    }
    if (dicePhase !== 'idle' || isAnimatingRef.current) return;
    const nextCash: Record<string, number> = {};
    for (const p of gameState.players) {
      nextCash[p.id] = p.cash;
    }
    if (prevCashRef.current === null) {
      prevCashRef.current = nextCash;
      lastCashNoticeSeqRef.current = gameState.lastActionSeq;
      return;
    }
    const prev = prevCashRef.current;
    prevCashRef.current = nextCash;
    const recentLogs = gameState.logs.filter((l) => l.seq > lastCashNoticeSeqRef.current);
    lastCashNoticeSeqRef.current = gameState.lastActionSeq;

    const newlyAdded: Array<{ id: string; playerId: string; delta: number }> = [];
    for (const p of gameState.players) {
      const oldVal = prev[p.id];
      if (oldVal !== undefined && p.cash !== oldVal) {
        newlyAdded.push({
          id: `cd-${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          playerId: p.id,
          delta: p.cash - oldVal,
        });
      }
    }
    if (newlyAdded.length === 0) return;

    setCashDeltas((cur) => [...cur.slice(-6), ...newlyAdded]);
    const ids = new Set(newlyAdded.map((d) => d.id));
    setTimeout(() => {
      setCashDeltas((cur) => cur.filter((d) => !ids.has(d.id)));
    }, 1550);

    const myDelta = newlyAdded.find((d) => d.playerId === gameState.myPlayerId);
    if (myDelta) {
      const myPlayerNow = gameState.players.find((p) => p.id === gameState.myPlayerId);
      const moneyLogs = recentLogs.filter((l) => {
        if (l.type === 'roll') {
          return l.text.includes('$');
        }
        return [
          'rent',
          'buy',
          'build',
          'sell',
          'mortgage',
          'unmortgage',
          'tax',
          'card',
          'free_jail',
          'auction',
          'trade',
        ].includes(l.type);
      });
      const reason =
        moneyLogs.length > 0
          ? moneyLogs
              .slice(-2)
              .map((l) => l.text)
              .join(' · ')
          : (recentLogs[recentLogs.length - 1]?.text ??
              gameState.logs[gameState.logs.length - 1]?.text ??
              (myDelta.delta > 0 ? 'Pemasukan kas' : 'Pengeluaran kas'));
      const notice = {
        id: `cn-${myDelta.id}`,
        delta: myDelta.delta,
        reason,
        newCash: myPlayerNow?.cash ?? 0,
      };
      setCashNotices((cur) => [...cur.slice(-1), notice]);
      setTimeout(() => {
        setCashNotices((cur) => cur.filter((n) => n.id !== notice.id));
      }, 4600);
    }
  }, [gameState, dicePhase]);

  // Callout burst & getaran papan saat peristiwa penting terjadi (setelah bidak berhenti)
  useEffect(() => {
    if (!gameState || gameState.phase === 'waiting') {
      lastEventSeqRef.current = 0;
      setBoardCallout(null);
      setBoardShake(false);
      return;
    }
    if (dicePhase !== 'idle' || isAnimatingRef.current) return;
    if (lastEventSeqRef.current === 0) {
      lastEventSeqRef.current = gameState.lastActionSeq;
      return;
    }
    if (gameState.lastActionSeq <= lastEventSeqRef.current) return;

    const newLogs = gameState.logs.filter((l) => l.seq > lastEventSeqRef.current);
    lastEventSeqRef.current = gameState.lastActionSeq;
    if (newLogs.length === 0) return;

    const myName =
      gameState.players.find((p) => p.id === gameState.myPlayerId)?.name ?? null;
    let text: string | null = null;
    let tone: 'emerald' | 'red' | 'amber' = 'amber';
    let shake = false;

    for (const log of newLogs) {
      if (log.type === 'jail' || log.type === 'bankrupt') {
        text = log.type === 'bankrupt' ? 'BANGKRUT! 💥' : 'PULAU TERPENCIL! 🌴';
        tone = 'red';
        shake = true;
      } else if (log.type === 'rent') {
        if (
          log.playerId !== gameState.myPlayerId &&
          myName &&
          log.text.includes(`ke ${myName}`)
        ) {
          text = 'TERIMA SEWA! 💰';
          tone = 'emerald';
        } else {
          text = 'BAYAR SEWA! 💸';
          tone = 'red';
          shake = true;
        }
      } else if (log.type === 'tax') {
        shake = true;
      } else if (log.text.includes('LANDMARK')) {
        text = 'LANDMARK! 🏛️';
        tone = 'amber';
      } else if (log.text.includes('mengambil alih')) {
        text =
          myName && log.text.includes(`milik ${myName}`)
            ? 'KOTAMU DIAMBIL ALIH! ⚡'
            : 'AMBIL ALIH! ⚡';
        tone = 'amber';
      } else if (log.text.includes('Festival Dunia') && log.text.includes('Sewa ×')) {
        text = 'FESTIVAL! 🏆';
        tone = 'amber';
      } else if (log.text.includes('jackpot')) {
        text = 'JACKPOT FESTIVAL! 🎉';
        tone = 'emerald';
      } else if (log.text.includes('+$200 START')) {
        text = '+$200 START! 💰';
        tone = 'emerald';
      }
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    if (text) {
      setBoardCallout({ id: gameState.lastActionSeq, text, tone });
      timers.push(setTimeout(() => setBoardCallout(null), 1850));
    }
    if (shake) {
      setBoardShake(true);
      timers.push(setTimeout(() => setBoardShake(false), 360));
    }
    return () => timers.forEach(clearTimeout);
  }, [gameState, dicePhase]);

  // Munculkan kartu peristiwa bergambar saat bidak mendarat atau saat giliran dimulai di Penjara
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') {
      lastLandingModalSeqRef.current = null;
      lastJailTurnKeyRef.current = null;
      setShowLandingCard(false);
      return;
    }

    const active = gameState.players[gameState.currentTurnIndex];
    if (!active || active.id !== gameState.myPlayerId || gameState.turnStage === 'auction') {
      setShowLandingCard(false);
      lastLandingModalSeqRef.current = gameState.lastActionSeq;
      return;
    }

    if (dicePhase !== 'idle' || isAnimatingRef.current) return;
    if ((displayPositions[active.id] ?? active.position) !== active.position) return;

    if (gameState.turnStage === 'draw_card') {
      setShowLandingCard(false);
      return;
    }

    // 1. Jika giliran lokal baru dimulai dan pemain sedang ditahan di Penjara
    if (active.inJail && gameState.turnStage === 'await_roll') {
      const turnKey = `${gameState.roundNumber}-${gameState.currentTurnIndex}`;
      if (lastJailTurnKeyRef.current !== turnKey) {
        lastJailTurnKeyRef.current = turnKey;
        lastLandingModalSeqRef.current = gameState.lastActionSeq;
        setShowLandingCard(true);
        return;
      }
    }

    // 2. Saat baru selesai mendarat (dari roll / kartu / masuk penjara)
    if (lastLandingModalSeqRef.current === null) {
      lastLandingModalSeqRef.current = gameState.lastActionSeq;
      return;
    }
    if (gameState.lastActionSeq <= lastLandingModalSeqRef.current) return;

    const newLogs = gameState.logs.filter((l) => l.seq > lastLandingModalSeqRef.current!);
    lastLandingModalSeqRef.current = gameState.lastActionSeq;

    const hasLandingEvent =
      newLogs.some(
        (l) =>
          l.type === 'roll' ||
          l.type === 'card' ||
          l.type === 'jail' ||
          l.type === 'rent' ||
          l.type === 'tax',
      ) ||
      gameState.turnStage === 'upgrade_property' ||
      gameState.turnStage === 'takeover_or_pass' ||
      gameState.turnStage === 'select_festival';
    if (hasLandingEvent) {
      setShowLandingCard(true);
    }
  }, [gameState, dicePhase, displayPositions]);

  // Otomatis akhiri giliran setelah aksi selesai & modal sudah ditutup
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;
    const active = gameState.players[gameState.currentTurnIndex];
    if (!active || active.id !== gameState.myPlayerId) return;
    if (gameState.turnStage !== 'turn_end') return;
    if (
      dicePhase !== 'idle' ||
      isAnimatingRef.current ||
      showLandingCard ||
      showPropertiesModal ||
      showTradeModal ||
      selectedTileIndex !== null
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (role === 'host') hostRef.current?.endTurn();
      else clientRef.current?.endTurn();
    }, 420);
    return () => clearTimeout(timer);
  }, [
    gameState,
    dicePhase,
    showLandingCard,
    showPropertiesModal,
    showTradeModal,
    selectedTileIndex,
    role,
  ]);

  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<MonopolyHostState>('monopoly');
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
    const normalized = normalizeMonopolyRoomCode(roomCodeInput);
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
    clearGameSession('monopoly');
    setRole(null);
    setGameState(null);
    setSelectedTileIndex(null);
    setShowPropertiesModal(false);
    setShowTradeModal(false);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('monopoly');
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

  const ownedCountByPlayer = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!gameState) return counts;
    for (const own of Object.values(gameState.properties)) {
      counts[own.ownerId] = (counts[own.ownerId] ?? 0) + 1;
    }
    return counts;
  }, [gameState]);

  // Dispatchers
  const dispatchRoll = () =>
    role === 'host' ? hostRef.current?.rollDice() : clientRef.current?.rollDice();
  const dispatchDrawCard = () =>
    role === 'host' ? hostRef.current?.drawCard() : clientRef.current?.drawCard();
  const dispatchBuy = (buildLevel = 0) =>
    role === 'host'
      ? hostRef.current?.buyProperty(buildLevel)
      : clientRef.current?.buyProperty(buildLevel);
  const dispatchDecline = () =>
    role === 'host'
      ? hostRef.current?.declineProperty()
      : clientRef.current?.declineProperty();
  const dispatchUpgrade = (targetLevel: number) =>
    role === 'host'
      ? hostRef.current?.upgradeProperty(targetLevel)
      : clientRef.current?.upgradeProperty(targetLevel);
  const dispatchSkipUpgrade = () =>
    role === 'host' ? hostRef.current?.skipUpgrade() : clientRef.current?.skipUpgrade();
  const dispatchTakeover = () =>
    role === 'host'
      ? hostRef.current?.takeoverProperty()
      : clientRef.current?.takeoverProperty();
  const dispatchDeclineTakeover = () =>
    role === 'host'
      ? hostRef.current?.declineTakeover()
      : clientRef.current?.declineTakeover();
  const dispatchSelectFestival = (tileIndex: number) =>
    role === 'host'
      ? hostRef.current?.selectFestival(tileIndex)
      : clientRef.current?.selectFestival(tileIndex);
  const dispatchSkipFestival = () =>
    role === 'host' ? hostRef.current?.skipFestival() : clientRef.current?.skipFestival();
  const dispatchPayJail = () =>
    role === 'host' ? hostRef.current?.payJailFine() : clientRef.current?.payJailFine();
  const dispatchUseJailCard = () =>
    role === 'host' ? hostRef.current?.useJailCard() : clientRef.current?.useJailCard();
  const dispatchBuildHouse = (tileIndex: number) =>
    role === 'host'
      ? hostRef.current?.buildHouse(tileIndex)
      : clientRef.current?.buildHouse(tileIndex);
  const dispatchSellHouse = (tileIndex: number) =>
    role === 'host'
      ? hostRef.current?.sellHouse(tileIndex)
      : clientRef.current?.sellHouse(tileIndex);
  const dispatchMortgage = (tileIndex: number) =>
    role === 'host'
      ? hostRef.current?.mortgageProperty(tileIndex)
      : clientRef.current?.mortgageProperty(tileIndex);
  const dispatchUnmortgage = (tileIndex: number) =>
    role === 'host'
      ? hostRef.current?.unmortgageProperty(tileIndex)
      : clientRef.current?.unmortgageProperty(tileIndex);
  const dispatchPayDebt = () =>
    role === 'host' ? hostRef.current?.payDebt() : clientRef.current?.payDebt();
  const dispatchBankrupt = () =>
    role === 'host'
      ? hostRef.current?.declareBankruptcy()
      : clientRef.current?.declareBankruptcy();
  const dispatchEndTurn = () =>
    role === 'host' ? hostRef.current?.endTurn() : clientRef.current?.endTurn();
  const dispatchAuctionBid = (amount: number) =>
    role === 'host'
      ? hostRef.current?.auctionBid(amount)
      : clientRef.current?.auctionBid(amount);
  const dispatchAuctionPass = () =>
    role === 'host' ? hostRef.current?.auctionPass() : clientRef.current?.auctionPass();
  const dispatchProposeTrade = (offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>) =>
    role === 'host'
      ? hostRef.current?.proposeTrade(offer)
      : clientRef.current?.proposeTrade(offer);
  const dispatchRespondTrade = (accept: boolean) =>
    role === 'host'
      ? hostRef.current?.respondTrade(accept)
      : clientRef.current?.respondTrade(accept);
  const dispatchCancelTrade = () =>
    role === 'host' ? hostRef.current?.cancelTrade() : clientRef.current?.cancelTrade();
  const dispatchEmote = (emoji: string) => {
    playGameCues(['chip']);
    if (role === 'host') hostRef.current?.sendEmote(emoji);
    else clientRef.current?.sendEmote(emoji);
  };

  // Shortcut Spasi untuk melempar dadu atau mengambil kartu saat giliran tiba
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;
    const active = gameState.players[gameState.currentTurnIndex];
    const canSpaceAction =
      active?.id === gameState.myPlayerId &&
      (gameState.turnStage === 'await_roll' || gameState.turnStage === 'draw_card') &&
      dicePhase === 'idle' &&
      selectedTileIndex === null &&
      !showPropertiesModal &&
      !showTradeModal &&
      !showLandingCard;
    if (!canSpaceAction) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      e.preventDefault();
      if (gameState.turnStage === 'draw_card') {
        if (role === 'host') hostRef.current?.drawCard();
        else clientRef.current?.drawCard();
      } else {
        if (role === 'host') hostRef.current?.rollDice();
        else clientRef.current?.rollDice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    dicePhase,
    selectedTileIndex,
    showPropertiesModal,
    showTradeModal,
    showLandingCard,
    role,
  ]);

  if (!gameState) {
    return (
      <MonopolyLobby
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

  if (gameState.phase === 'waiting') {
    return (
      <MonopolyWaitingRoom
        gameState={gameState}
        isHost={role === 'host'}
        connectionStatus={connectionStatus}
        copiedField={copiedField}
        errorMessage={errorMessage}
        onCopyCode={() => copyText(gameState.roomCode, 'code')}
        onCopyLink={() => copyText(buildMonopolyShareUrl(gameState.roomCode), 'link')}
        onAddBot={() => hostRef.current?.addBot()}
        onRemoveBot={(botId) => hostRef.current?.removeBot(botId)}
        onUpdateSettings={(partial: Partial<MonopolySettings>) =>
          hostRef.current?.updateSettings(partial)
        }
        onStartGame={() => hostRef.current?.startGame()}
        onLeaveRoom={handleLeaveRoom}
        onGoHome={handleGoHome}
      />
    );
  }

  const isHost = role === 'host';
  const isBotRoom = gameState.roomCode === 'MODE-BOT';
  const myId = gameState.myPlayerId;
  const activePlayer = gameState.players[gameState.currentTurnIndex] ?? null;
  const myPlayer = gameState.players.find((p) => p.id === myId) ?? null;
  const isMyTurn = gameState.phase === 'playing' && activePlayer?.id === myId;
  const isAnimatingMove = dicePhase !== 'idle';
  const showRollCta = isMyTurn && gameState.turnStage === 'await_roll' && !isAnimatingMove;
  const handleSelectTile = (tileIndex: number) => {
    if (
      isMyTurn &&
      !isAnimatingMove &&
      gameState.turnStage === 'select_festival'
    ) {
      const t = BOARD_TILES[tileIndex];
      const own = gameState.properties[tileIndex];
      if (t?.kind === 'property' && own?.ownerId === myId && !own.mortgaged) {
        dispatchSelectFestival(tileIndex);
        return;
      }
    }
    setSelectedTileIndex(tileIndex);
  };
  const hasPendingDebtForMe = Boolean(
    isMyTurn &&
      gameState.turnStage === 'resolve_debt' &&
      gameState.pendingDebt?.playerId === myId,
  );

  return (
    <div className="game-table min-h-[100dvh] flex flex-col" data-game="monopoly">
      <GameHeader
        title="Monopoli"
        room={isBotRoom ? undefined : gameState.roomCode}
        details={`Ronde ${gameState.roundNumber}${
          gameState.settings.maxRounds > 0 ? `/${gameState.settings.maxRounds}` : ''
        }`}
        connection={isBotRoom ? undefined : connectionStatus}
        sticky
        onBack={handleGoHome}
        onCopy={
          isBotRoom ? undefined : () => copyText(buildMonopolyShareUrl(gameState.roomCode), 'link')
        }
        onLeave={handleLeaveRoom}
        leaveLabel={isHost ? 'Tutup' : 'Keluar'}
      />

      {copiedField === 'link' && (
        <div className="bg-emerald-600 px-3 py-1 text-center text-xs font-bold text-white">
          Link room Monopoli disalin!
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

      <main className="flex-1 w-full max-w-[1040px] mx-auto px-1 sm:px-3 py-1 sm:py-1.5 flex flex-col gap-1.5">
        {/* Papan Monopoli & Skor Kas Ringkas */}
        <div className="min-w-0 flex flex-1 flex-col gap-1.5">
          {/* Bar Skor Kas Semua Pemain (Selalu Terlihat di Atas Papan) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
            {gameState.players.map((p) => {
              const tok = MONOPOLY_TOKENS[p.tokenIndex % MONOPOLY_TOKENS.length];
              const isActive = activePlayer?.id === p.id && gameState.phase === 'playing';
              const isMe = p.id === myId;
              const netWorth = calculatePlayerNetWorth(gameState, p.id);
              const tileName = BOARD_TILES[p.position]?.shortName ?? 'START';
              const latestDelta = cashDeltas.filter((d) => d.playerId === p.id).slice(-1)[0];
              return (
                <div
                  key={p.id}
                  className={`relative rounded-xl border px-2 py-1 text-xs shadow-xs ${
                    isActive
                      ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400'
                      : isMe
                        ? 'border-sky-300 bg-white'
                        : 'border-slate-200 bg-white/95'
                  } ${p.bankrupt ? 'opacity-50' : ''}`}
                >
                  {latestDelta && (
                    <span
                      key={latestDelta.id}
                      className={`pointer-events-none float-up-fade absolute -top-2 right-2 z-20 rounded-full px-1.5 py-0.5 text-[10px] font-black shadow border ${
                        latestDelta.delta >= 0
                          ? 'bg-emerald-500 text-white border-emerald-700'
                          : 'bg-red-600 text-white border-red-800'
                      }`}
                    >
                      {latestDelta.delta >= 0
                        ? `+$${latestDelta.delta}`
                        : `-$${Math.abs(latestDelta.delta)}`}
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={{ backgroundColor: tok.bg }}
                        className="h-4 w-4 rounded-full flex items-center justify-center text-[9px] font-black text-white shrink-0"
                      >
                        {tok.symbol}
                      </span>
                      <span className="font-extrabold text-slate-900 truncate">
                        {isMe ? 'Anda' : p.name}
                        {p.inJail && !p.bankrupt ? ' 🌴' : ''}
                      </span>
                    </div>
                    <span className="font-black text-emerald-700 text-xs sm:text-sm shrink-0">
                      {p.bankrupt ? 'BANGKRUT' : `$${p.cash}`}
                    </span>
                  </div>
                  {!p.bankrupt && (
                    <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span className="truncate">{tileName}</span>
                      <span className="shrink-0">
                        {ownedCountByPlayer[p.id] ?? 0} kota · Total ${netWorth}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {cashNotices.length > 0 && (
            <div className="space-y-1.5">
              {cashNotices.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() =>
                    setCashNotices((cur) => cur.filter((item) => item.id !== n.id))
                  }
                  className={`w-full rounded-xl border-2 px-3 py-2 text-left text-xs sm:text-sm font-bold shadow-sm flex items-center justify-between gap-2 cursor-pointer ${
                    n.delta >= 0
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-red-300 bg-red-50 text-red-950'
                  }`}
                >
                  <span className="min-w-0 leading-snug">
                    <strong
                      className={
                        n.delta >= 0 ? 'text-emerald-700 mr-1.5' : 'text-red-700 mr-1.5'
                      }
                    >
                      {n.delta >= 0 ? `+$${n.delta}` : `-$${Math.abs(n.delta)}`}
                    </strong>
                    <span>{n.reason}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-black text-slate-800">
                    Kas: ${n.newCash}
                  </span>
                </button>
              ))}
            </div>
          )}

          <MonopolyBoard
            gameState={gameState}
            isMyTurn={isMyTurn}
            displayPositions={displayPositions}
            movingPlayerId={movingPlayerId}
            visualDice={visualDice}
            dicePhase={dicePhase}
            isAnimatingMove={isAnimatingMove}
            boardCallout={boardCallout}
            boardShake={boardShake}
            activeEmotes={activeEmotes}
            onSelectTile={handleSelectTile}
            showRollCta={showRollCta}
            onDrawCard={dispatchDrawCard}
            onBuyProperty={dispatchBuy}
            onDeclineProperty={dispatchDecline}
            onUpgradeProperty={dispatchUpgrade}
            onSkipUpgrade={dispatchSkipUpgrade}
            onTakeoverProperty={dispatchTakeover}
            onDeclineTakeover={dispatchDeclineTakeover}
            onSkipFestival={dispatchSkipFestival}
            onPayJailFine={dispatchPayJail}
            onUseJailCard={dispatchUseJailCard}
            onPayDebt={dispatchPayDebt}
            onEndTurn={dispatchEndTurn}
          />

          {/* Banner tagihan utang jika kas kurang */}
          {hasPendingDebtForMe && gameState.pendingDebt && (
            <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3 text-xs sm:text-sm text-red-900 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>Tagihan Tertunda ${gameState.pendingDebt.amount}</strong> (
                {gameState.pendingDebt.reason}). Jual bangunan atau gadai properti agar kas
                mencukupi.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPropertiesModal(true)}
                  className="rounded-lg bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  Kelola Properti
                </button>
                <button
                  type="button"
                  disabled={(myPlayer?.cash ?? 0) < gameState.pendingDebt.amount}
                  onClick={dispatchPayDebt}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                >
                  Bayar ${gameState.pendingDebt.amount}
                </button>
                <button
                  type="button"
                  onClick={dispatchBankrupt}
                  className="rounded-lg bg-red-700 hover:bg-red-800 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                >
                  Nyatakan Bangkrut
                </button>
              </div>
            </div>
          )}
          {/* Tombol Utama Lempar Dadu */}
          {showRollCta && (
            <button
              type="button"
              onClick={dispatchRoll}
              className="mnp-roll self-center mb-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:translate-y-0.5 text-slate-950 font-black text-sm sm:text-base border-2 border-yellow-100 shadow-[0_5px_0_#b45309,0_12px_24px_rgba(15,23,42,0.45)] transition cursor-pointer"
            >
              <span>🎲</span>
              <span>LEMPAR DADU<span className="mnp-key-hint"> (Spasi)</span></span>
            </button>
          )}

          {/* Bar Aksi Ringkas 1 Baris di Bawah Papan */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setShowPropertiesModal(true)}
              className="min-h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2 text-xs font-bold text-slate-800 shadow-xs cursor-pointer"
            >
              Properti ({ownedCountByPlayer[myId] ?? 0})
            </button>
            <button
              type="button"
              disabled={Boolean(myPlayer?.bankrupt)}
              onClick={() => setShowTradeModal(true)}
              className="min-h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-2 text-xs font-bold text-slate-800 shadow-xs cursor-pointer"
            >
              Tukar Aset
            </button>
            <button
              type="button"
              onClick={() => setShowDetailModal(true)}
              className="min-h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2 text-xs font-bold text-slate-800 shadow-xs cursor-pointer"
            >
              📋 Detail &amp; Log
            </button>
          </div>
        </div>
      </main>

      <TileDetailModal
        tileIndex={selectedTileIndex}
        gameState={gameState}
        isMyTurn={isMyTurn}
        onClose={() => setSelectedTileIndex(null)}
        onBuildHouse={dispatchBuildHouse}
        onSellHouse={dispatchSellHouse}
        onMortgage={dispatchMortgage}
        onUnmortgage={dispatchUnmortgage}
      />

      <PropertyManagerModal
        open={showPropertiesModal}
        gameState={gameState}
        isMyTurn={isMyTurn}
        onClose={() => setShowPropertiesModal(false)}
        onBuildHouse={dispatchBuildHouse}
        onSellHouse={dispatchSellHouse}
        onMortgage={dispatchMortgage}
        onUnmortgage={dispatchUnmortgage}
      />

      <TradeModal
        open={showTradeModal}
        gameState={gameState}
        onClose={() => setShowTradeModal(false)}
        onProposeTrade={dispatchProposeTrade}
        onRespondTrade={dispatchRespondTrade}
        onCancelTrade={dispatchCancelTrade}
      />

      <AuctionModal
        gameState={gameState}
        onBid={dispatchAuctionBid}
        onPass={dispatchAuctionPass}
      />

      <MonopolyEndModal
        gameState={gameState}
        isHost={isHost}
        onPlayAgain={() => hostRef.current?.playAgain()}
        onLeave={handleLeaveRoom}
      />

      <LandingEventCardModal
        open={showLandingCard && !isAnimatingMove}
        gameState={gameState}
        onClose={() => setShowLandingCard(false)}
        onRollDice={dispatchRoll}
        onBuyProperty={dispatchBuy}
        onDeclineProperty={dispatchDecline}
        onUpgradeProperty={dispatchUpgrade}
        onSkipUpgrade={dispatchSkipUpgrade}
        onTakeoverProperty={dispatchTakeover}
        onDeclineTakeover={dispatchDeclineTakeover}
        onSelectFestival={dispatchSelectFestival}
        onSkipFestival={dispatchSkipFestival}
        onPayJailFine={dispatchPayJail}
        onUseJailCard={dispatchUseJailCard}
        onPayDebt={dispatchPayDebt}
        onOpenProperties={() => setShowPropertiesModal(true)}
        onEndTurn={dispatchEndTurn}
      />

      {showDetailModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-end sm:items-center justify-center p-2 sm:p-4"
          onClick={() => setShowDetailModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <h2 className="text-sm font-black text-slate-900">
                Detail &amp; Catatan Permainan
              </h2>
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                aria-label="Tutup"
                className="h-7 w-7 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-xs font-black flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Reaksi Cepat
                </p>
                <div className="flex items-center justify-between gap-1.5 rounded-xl bg-slate-100 px-2.5 py-2">
                  {MONOPOLY_EMOTES.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        dispatchEmote(emoji);
                        setShowDetailModal(false);
                      }}
                      aria-label={`Kirim reaksi ${emoji}`}
                      className="h-9 w-9 rounded-lg bg-white hover:bg-amber-50 active:scale-90 text-lg shadow-xs transition-transform cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Catatan Permainan
                </p>
                <ul className="max-h-72 overflow-y-auto space-y-1.5 text-xs text-slate-700 pr-1">
                  {[...gameState.logs].reverse().slice(0, 30).map((entry) => (
                    <li key={entry.seq} className="leading-snug border-b border-slate-100 pb-1.5">
                      {entry.text}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
