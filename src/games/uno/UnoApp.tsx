import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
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
import { UnoFlightOverlay, type UnoFlyingCard } from './components/UnoFlightOverlay';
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
  UnoHostState,
  UnoSanitizedState,
  UnoSettings,
} from './types';

function getCardRestAngle(cardId: string): number {
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 17) - 8;
}

function getRectCenter(rect: DOMRect): { x: number; y: number } {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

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
  const [flights, setFlights] = useState<UnoFlyingCard[]>([]);
  const [heldDiscard, setHeldDiscard] = useState<{
    topCard: UnoCard | null;
    discardPreview: UnoCard[];
  } | null>(null);
  const [impactRing, setImpactRing] = useState<{ id: number; color: string } | null>(null);
  const [colorWave, setColorWave] = useState<{ id: number; color: string } | null>(null);
  const [bumpedPlayerId, setBumpedPlayerId] = useState<string | null>(null);
  const [hiddenHandIds, setHiddenHandIds] = useState<Set<string>>(() => new Set());
  const [slapSeq, setSlapSeq] = useState(0);
  const [deckRecoilSeq, setDeckRecoilSeq] = useState(0);

  const sortHandRef = useRef(sortHandEnabled);
  sortHandRef.current = sortHandEnabled;

  const lastSeqRef = useRef<number | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeCardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tableRef = useRef<HTMLElement | null>(null);
  const drawPileRef = useRef<HTMLDivElement | null>(null);
  const discardPileRef = useRef<HTMLDivElement | null>(null);
  const handAreaRef = useRef<HTMLDivElement | null>(null);
  const opponentRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const handCardRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastClickedCardRectRef = useRef<{
    cardId: string;
    rect: DOMRect;
    tiltDeg: number;
    ts: number;
  } | null>(null);
  const prevSnapshotRef = useRef<{
    topCard: UnoCard | null;
    discardPreview: UnoCard[];
    activeColor: UnoColor;
    playerCounts: Record<string, number>;
    myHandIds: Set<string>;
  } | null>(null);
  const pendingPlayFlightRef = useRef<{
    flightId: string;
    seq: number;
    colorHex: string;
  } | null>(null);
  const drawFlightTargetRef = useRef<Map<string, string>>(new Map());
  const drawRevealCardRef = useRef<Map<string, string>>(new Map());
  const impactRingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const colorWaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bumpedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calloutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (impactRingTimerRef.current) clearTimeout(impactRingTimerRef.current);
      if (colorWaveTimerRef.current) clearTimeout(colorWaveTimerRef.current);
      if (bumpedTimerRef.current) clearTimeout(bumpedTimerRef.current);
      if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
      if (shakeTableTimerRef.current) clearTimeout(shakeTableTimerRef.current);
    };
  }, []);

  const handleFlightComplete = useCallback((flightId: string) => {
    setFlights((cur) => cur.filter((f) => f.id !== flightId));

    const pending = pendingPlayFlightRef.current;
    if (pending && pending.flightId === flightId) {
      pendingPlayFlightRef.current = null;
      setHeldDiscard(null);
      setSlapSeq((n) => n + 1);
      setImpactRing({ id: pending.seq, color: pending.colorHex });
      if (impactRingTimerRef.current) clearTimeout(impactRingTimerRef.current);
      impactRingTimerRef.current = setTimeout(() => setImpactRing(null), 440);
      return;
    }

    const revealedCardId = drawRevealCardRef.current.get(flightId);
    if (revealedCardId) {
      drawRevealCardRef.current.delete(flightId);
      setHiddenHandIds((cur) => {
        if (!cur.has(revealedCardId)) return cur;
        const next = new Set(cur);
        next.delete(revealedCardId);
        return next;
      });
    }

    const receiverId = drawFlightTargetRef.current.get(flightId);
    if (receiverId) {
      drawFlightTargetRef.current.delete(flightId);
      setBumpedPlayerId(receiverId);
      if (bumpedTimerRef.current) clearTimeout(bumpedTimerRef.current);
      bumpedTimerRef.current = setTimeout(() => setBumpedPlayerId(null), 240);
    }
  }, []);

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
    [],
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
    [],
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

  // Callout burst, lintasan kartu terbang & VFX meja saat aksi terjadi (dijalankan sinkron sebelum paint)
  useLayoutEffect(() => {
    const buildCounts = (s: UnoSanitizedState) => {
      const counts: Record<string, number> = {};
      for (const p of s.players) {
        counts[p.id] = p.cardCount;
      }
      return counts;
    };

    if (!gameState || gameState.phase !== 'playing') {
      lastSeqRef.current = null;
      prevSnapshotRef.current = null;
      pendingPlayFlightRef.current = null;
      drawFlightTargetRef.current.clear();
      drawRevealCardRef.current.clear();
      setCallout(null);
      setTableShaking(false);
      setHeldDiscard(null);
      setImpactRing(null);
      setColorWave(null);
      setBumpedPlayerId(null);
      setHiddenHandIds(new Set());
      setFlights([]);
      return;
    }

    const currSnapshot = {
      topCard: gameState.topCard,
      discardPreview: gameState.discardPreview,
      activeColor: gameState.activeColor,
      playerCounts: buildCounts(gameState),
      myHandIds: new Set(gameState.myHand.map((c) => c.id)),
    };

    if (lastSeqRef.current === null || !prevSnapshotRef.current) {
      lastSeqRef.current = gameState.lastActionSeq;
      prevSnapshotRef.current = currSnapshot;
      return;
    }

    const prevSnap = prevSnapshotRef.current;
    if (gameState.lastActionSeq <= lastSeqRef.current || !gameState.lastAction) {
      prevSnapshotRef.current = currSnapshot;
      return;
    }

    lastSeqRef.current = gameState.lastActionSeq;
    prevSnapshotRef.current = currSnapshot;
    const act = gameState.lastAction;

    // 1. Callout teks & getar meja
    let burstText: string | null = null;
    let burstTone: 'red' | 'amber' | 'sky' | 'emerald' = 'amber';
    let shouldShake = false;

    if (act.type === 'catch_uno') {
      burstText = 'TERTANGKAP +2';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.type === 'play_uno' || act.type === 'call_uno') {
      burstText = 'UNO!';
      burstTone = 'amber';
    } else if (act.card?.value === 'wild4') {
      burstText = 'WILD +4';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.card?.value === 'draw2') {
      burstText = '+2';
      burstTone = 'red';
      shouldShake = true;
    } else if (act.card?.value === 'skip') {
      burstText = 'SKIP';
      burstTone = 'sky';
    } else if (act.card?.value === 'reverse') {
      burstText = 'REVERSE';
      burstTone = 'emerald';
    } else if (act.type === 'draw_penalty') {
      shouldShake = true;
    }

    if (burstText) {
      setCallout({ id: act.seq, text: burstText, tone: burstTone });
      if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
      calloutTimerRef.current = setTimeout(() => setCallout(null), 1250);
    }
    if (shouldShake) {
      setTableShaking(true);
      if (shakeTableTimerRef.current) clearTimeout(shakeTableTimerRef.current);
      shakeTableTimerRef.current = setTimeout(() => setTableShaking(false), 360);
    }

    // 2. Lintasan kartu terbang (lempar ke buang / ambil dari dek)
    const tableRect = tableRef.current?.getBoundingClientRect();
    const fallbackCenter = tableRect
      ? getRectCenter(tableRect)
      : { x: window.innerWidth / 2, y: window.innerHeight * 0.45 };
    const discardRect = discardPileRef.current?.getBoundingClientRect();
    const drawRect = drawPileRef.current?.getBoundingClientRect();
    const handRect = handAreaRef.current?.getBoundingClientRect();

    const discardCenter = discardRect ? getRectCenter(discardRect) : fallbackCenter;
    const drawCenter = drawRect
      ? getRectCenter(drawRect)
      : { x: fallbackCenter.x - 70, y: fallbackCenter.y };
    const handCenter = handRect
      ? getRectCenter(handRect)
      : { x: window.innerWidth / 2, y: window.innerHeight * 0.84 };

    const activeHex = UNO_COLOR_META[gameState.activeColor].bg;

    if (
      (act.type === 'play' || act.type === 'play_uno' || act.type === 'round_win') &&
      act.card
    ) {
      const playedCard = act.card;
      const isMe = act.playerId === gameState.myPlayerId;
      let startPt: { x: number; y: number };
      let startRot = isMe ? -4 : -12;
      if (isMe) {
        const clicked = lastClickedCardRectRef.current;
        if (clicked && clicked.cardId === playedCard.id && Date.now() - clicked.ts < 15000) {
          startPt = getRectCenter(clicked.rect);
          startRot = clicked.tiltDeg;
          lastClickedCardRectRef.current = null;
        } else {
          startPt = handCenter;
        }
      } else {
        const oppEl = opponentRefsMap.current.get(act.playerId);
        startPt = oppEl
          ? getRectCenter(oppEl.getBoundingClientRect())
          : { x: fallbackCenter.x, y: Math.max(48, fallbackCenter.y - 160) };
      }

      const restRot = getCardRestAngle(playedCard.id);
      const flightId = `play-${act.seq}-${playedCard.id}`;
      const newFlight: UnoFlyingCard = {
        id: flightId,
        kind: 'play',
        card: playedCard,
        size: 'lg',
        fromX: startPt.x,
        fromY: startPt.y,
        toX: discardCenter.x,
        toY: discardCenter.y,
        arcLift: isMe ? 54 : 38,
        curveX: isMe
          ? startPt.x < discardCenter.x
            ? -24
            : 24
          : startPt.x < discardCenter.x
            ? -20
            : 20,
        fromScale: isMe ? 0.84 : 0.48,
        toScale: 1,
        fromRot: startRot,
        toRot: restRot,
        flipIn: !isMe,
        durationMs: 410,
        delayMs: 0,
      };

      // Sinkronkan pergantian tumpukan buang tepat saat kartu terbang mendarat di onFlightComplete
      pendingPlayFlightRef.current = {
        flightId,
        seq: act.seq,
        colorHex: activeHex,
      };
      setHeldDiscard({
        topCard: prevSnap.topCard,
        discardPreview: prevSnap.discardPreview,
      });
      setFlights((cur) => [...cur.slice(-8), newFlight]);

      if (gameState.activeColor !== prevSnap.activeColor || playedCard.color === 'wild') {
        setColorWave({ id: act.seq, color: activeHex });
        if (colorWaveTimerRef.current) clearTimeout(colorWaveTimerRef.current);
        colorWaveTimerRef.current = setTimeout(() => setColorWave(null), 650);
      }

      if (!isMe) {
        setBumpedPlayerId(act.playerId);
        if (bumpedTimerRef.current) clearTimeout(bumpedTimerRef.current);
        bumpedTimerRef.current = setTimeout(() => setBumpedPlayerId(null), 260);
      }
    } else if (
      act.type === 'draw' ||
      act.type === 'draw_penalty' ||
      act.type === 'catch_uno'
    ) {
      let drawTargetId = act.playerId;
      if (act.type === 'catch_uno') {
        const caughtPlayer = gameState.players.find(
          (p) => (currSnapshot.playerCounts[p.id] ?? 0) > (prevSnap.playerCounts[p.id] ?? 0),
        );
        if (caughtPlayer) drawTargetId = caughtPlayer.id;
      }

      const prevCount = prevSnap.playerCounts[drawTargetId] ?? 0;
      const nextCount = currSnapshot.playerCounts[drawTargetId] ?? prevCount + 1;
      const drawnCount = Math.max(1, Math.min(6, nextCount - prevCount || 1));

      const isTargetMe = drawTargetId === gameState.myPlayerId;
      if (isTargetMe) {
        const addedCards = gameState.myHand
          .filter((c) => !prevSnap.myHandIds.has(c.id))
          .slice(0, 6);

        if (addedCards.length > 0) {
          const addedIds = addedCards.map((c) => c.id);
          setHiddenHandIds((cur) => new Set([...cur, ...addedIds]));
          setDeckRecoilSeq((n) => n + 1);

          const renderedHand = sortHandRef.current
            ? sortUnoHand(gameState.myHand)
            : gameState.myHand;
          const handEl = handAreaRef.current;

          if (handEl && handEl.scrollWidth > handEl.clientWidth) {
            const firstSlot = handCardRefsMap.current.get(addedCards[0].id);
            if (firstSlot) {
              const vp = handEl.getBoundingClientRect();
              const fr = firstSlot.getBoundingClientRect();
              if (fr.left < vp.left || fr.right > vp.right) {
                const offsetInScroll = fr.left - vp.left + handEl.scrollLeft;
                handEl.scrollLeft = Math.max(
                  0,
                  offsetInScroll - handEl.clientWidth / 2 + fr.width / 2,
                );
              }
            }
          }

          const freshHandRect = handEl?.getBoundingClientRect() ?? handRect;
          const fallbackX = freshHandRect
            ? freshHandRect.left + freshHandRect.width / 2
            : window.innerWidth / 2;
          const fallbackY = freshHandRect
            ? freshHandRect.top + freshHandRect.height / 2 + 6
            : window.innerHeight * 0.84;

          const indexById = new Map(renderedHand.map((c, idx) => [c.id, idx]));
          const spawned: UnoFlyingCard[] = [];

          addedCards.forEach((card, i) => {
            const fid = `draw-${act.seq}-${card.id}`;
            const slotEl = handCardRefsMap.current.get(card.id);
            const cardTargetEl =
              (slotEl?.firstElementChild as HTMLElement | null) ?? slotEl;
            const slotRect = cardTargetEl?.getBoundingClientRect();
            const targetX = slotRect ? slotRect.left + slotRect.width / 2 : fallbackX;
            const targetY = slotRect ? slotRect.top + slotRect.height / 2 : fallbackY;
            const handIdx = indexById.get(card.id) ?? renderedHand.length - 1;
            const centerOffset = handIdx - (renderedHand.length - 1) / 2;
            const targetRot = Math.max(-5.5, Math.min(5.5, centerOffset * 0.95));

            drawRevealCardRef.current.set(fid, card.id);
            spawned.push({
              id: fid,
              kind: 'draw',
              faceDown: true,
              flipRevealCard: card,
              size: 'md',
              fromX: drawCenter.x,
              fromY: drawCenter.y,
              toX: targetX,
              toY: targetY,
              arcLift: 40,
              curveX: targetX >= drawCenter.x ? 22 : -22,
              fromScale: 0.96,
              toScale: 1,
              fromRot: -6,
              toRot: targetRot,
              durationMs: addedCards.length === 1 ? 620 : 520,
              delayMs: i * 90,
            });
          });

          setFlights((cur) => [...cur.slice(-8), ...spawned]);
        }
      } else {
        const oppEl = opponentRefsMap.current.get(drawTargetId);
        const targetCenter = oppEl
          ? getRectCenter(oppEl.getBoundingClientRect())
          : { x: fallbackCenter.x, y: Math.max(48, fallbackCenter.y - 160) };

        const spawned: UnoFlyingCard[] = [];
        for (let i = 0; i < drawnCount; i++) {
          const spread = (i - (drawnCount - 1) / 2) * 8;
          const fid = `draw-${act.seq}-${i}`;
          if (i === drawnCount - 1) {
            drawFlightTargetRef.current.set(fid, drawTargetId);
          }
          spawned.push({
            id: fid,
            kind: 'draw',
            faceDown: true,
            size: 'sm',
            fromX: drawCenter.x,
            fromY: drawCenter.y,
            toX: targetCenter.x + spread,
            toY: targetCenter.y,
            arcLift: 26,
            curveX: (i - (drawnCount - 1) / 2) * 14 + 16,
            fromScale: 0.92,
            toScale: 0.48,
            fromRot: -4,
            toRot: (i - (drawnCount - 1) / 2) * 7,
            durationMs: 360,
            delayMs: i * 70,
          });
        }

        setDeckRecoilSeq((n) => n + 1);
        setFlights((cur) => [...cur.slice(-8), ...spawned]);
      }
    }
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
    const cardEl = handCardRefsMap.current.get(card.id);
    if (cardEl) {
      const idx = displayedHand.findIndex((c) => c.id === card.id);
      const centerOffset = idx >= 0 ? idx - (displayedHand.length - 1) / 2 : 0;
      const tiltDeg = Math.max(-5.5, Math.min(5.5, centerOffset * 0.95));
      const visualEl = (cardEl.firstElementChild as HTMLElement | null) ?? cardEl;
      lastClickedCardRectRef.current = {
        cardId: card.id,
        rect: visualEl.getBoundingClientRect(),
        tiltDeg,
        ts: Date.now(),
      };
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
  const effectiveDiscardPreview = heldDiscard
    ? heldDiscard.discardPreview
    : gameState.discardPreview;
  const effectiveTopCard = heldDiscard ? heldDiscard.topCard : gameState.topCard;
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
                ref={(el) => {
                  if (el) opponentRefsMap.current.set(opp.id, el);
                  else opponentRefsMap.current.delete(opp.id);
                }}
                className={`min-w-[8.75rem] flex-1 max-w-[16rem] rounded-xl border bg-white px-3 py-2 shadow-xs transition-colors ${
                  isOppTurn
                    ? 'border-amber-500 ring-2 ring-amber-400/70'
                    : 'border-slate-200'
                } ${bumpedPlayerId === opp.id ? 'uno-badge-bump' : ''}`}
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
          ref={tableRef}
          className="game-playing-surface relative flex-1 min-h-[16rem] rounded-2xl border p-4 sm:p-6 text-white flex flex-col items-center justify-center gap-4 overflow-hidden"
          style={{
            background: `radial-gradient(circle at 60% 48%, ${activeColorMeta.bg}38 0%, transparent 56%), radial-gradient(ellipse at 55% 20%, #2d5a4b 0%, #16372e 74%)`,
          }}
        >
          {/* Gelombang percikan warna saat warna aktif berubah */}
          {colorWave && (
            <span
              key={colorWave.id}
              aria-hidden="true"
              style={{ backgroundColor: colorWave.color }}
              className="pointer-events-none absolute top-1/2 left-1/2 z-0 w-72 h-72 rounded-full blur-xl uno-color-wave"
            />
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
          <div className="relative z-10 flex items-center justify-center gap-6 sm:gap-12 py-2">
            {/* Dek Ambil Kartu (dengan ketebalan tumpukan 3D fisik) */}
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div
                key={`draw-${deckRecoilSeq}`}
                ref={drawPileRef}
                className={`relative rounded-2xl ${canDraw ? 'uno-deck-glow' : ''} ${
                  deckRecoilSeq > 0 ? 'uno-deck-recoil' : ''
                }`}
              >
                {/* Lapisan tumpukan dek bawah */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 translate-x-[-4px] translate-y-[5px] rounded-2xl bg-[#0F172A] border border-slate-500/80 opacity-85"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 translate-x-[-2px] translate-y-[2.5px] rounded-2xl bg-[#0F172A] border border-slate-400/90 opacity-95"
                />
                <UnoCardView
                  faceDown
                  size="lg"
                  disabled={!canDraw}
                  onClick={canDraw ? handleDrawCard : undefined}
                  className="relative z-10"
                />
                {gameState.pendingDrawCount > 0 && canDraw && (
                  <span className="pointer-events-none absolute -top-2 -right-2 z-20 rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white shadow">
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
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div
                ref={discardPileRef}
                className={`relative ${tableShaking ? 'table-shake' : ''}`}
              >
                {impactRing && (
                  <span
                    key={impactRing.id}
                    aria-hidden="true"
                    style={{
                      borderColor: impactRing.color,
                      boxShadow: `0 0 24px ${impactRing.color}`,
                    }}
                    className="pointer-events-none absolute -inset-2 z-0 rounded-3xl border-[4px] uno-impact-ring"
                  />
                )}
                {effectiveDiscardPreview.slice(0, -1).map((prevCard, idx) => {
                  const offset = (effectiveDiscardPreview.length - 1 - idx) * 2.5;
                  const angle = getCardRestAngle(prevCard.id);
                  return (
                    <div
                      key={prevCard.id}
                      aria-hidden="true"
                      style={{
                        transform: `translate(${-offset}px, ${offset * 0.5}px) rotate(${angle}deg)`,
                      }}
                      className="pointer-events-none absolute inset-0 opacity-75"
                    >
                      <UnoCardView card={prevCard} size="lg" />
                    </div>
                  );
                })}
                {effectiveTopCard && (
                  <div
                    key={`${effectiveTopCard.id}-${slapSeq}`}
                    style={{
                      transform: `rotate(${getCardRestAngle(effectiveTopCard.id)}deg)`,
                    }}
                    className="relative z-10"
                  >
                    <div className={slapSeq > 0 ? 'uno-card-slap' : 'uno-card-drop'}>
                      <UnoCardView card={effectiveTopCard} size="lg" />
                    </div>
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
          <div
            ref={handAreaRef}
            className="mt-2 flex items-end overflow-x-auto pt-7 pb-2 px-2"
          >
            {displayedHand.map((card, idx) => {
              const isPlayable = playableSet.has(card.id);
              const centerOffset = idx - (displayedHand.length - 1) / 2;
              const fanTiltDeg = Math.max(-5.5, Math.min(5.5, centerOffset * 0.95));
              return (
                <div
                  key={card.id}
                  ref={(el) => {
                    if (el) handCardRefsMap.current.set(card.id, el);
                    else handCardRefsMap.current.delete(card.id);
                  }}
                  style={{ transform: `rotate(${fanTiltDeg}deg)` }}
                  className={`-ml-2 sm:-ml-1.5 first:ml-0 hover:z-20 hover:!rotate-0 transition-transform duration-150 shrink-0 ${
                    hiddenHandIds.has(card.id) ? 'opacity-0 pointer-events-none' : ''
                  }`}
                >
                  <UnoCardView
                    card={card}
                    size="md"
                    playable={isPlayable}
                    shaking={shakingCardId === card.id}
                    isNew={card.id === gameState.drawnCardId}
                    disabled={gameState.phase !== 'playing'}
                    onClick={() => handlePlayCard(card)}
                  />
                </div>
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

      <UnoFlightOverlay flights={flights} onFlightComplete={handleFlightComplete} />
    </div>
  );
}
