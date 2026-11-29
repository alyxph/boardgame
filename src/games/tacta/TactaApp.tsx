import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { GameCue } from '../../audio/gameAudio';
import { useGameSounds } from '../../audio/useGameSounds';
import { useGameGuideOnStart } from '../../components/GameGuide';
import { GameHeader } from '../../components/GameHeader';
import { PlayWaitingRoom } from '../../components/PlaySetup';
import { getOrCreatePlayerId, setSessionPlayerId } from '../../network/roomCode';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
} from '../../network/sessionPersistence';
import { useWakeLock } from '../../network/wakeLock';
import type { ConnectionStatus } from '../../types/game';
import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from './cardTemplates';
import { MAX_TACTA_PLAYERS, MIN_TACTA_PLAYERS } from './gameEngine';
import {
  computeAllSnapCandidatesForCard,
  findBestSnapCandidate,
  normalizeAngleDeg,
  validateFreeAreaPlacement,
  type IndexedSnapCandidate,
  type PlacementValidationOptions,
} from './geometry';
import {
  TactaPeerClient,
  TactaPeerHost,
  buildTactaShareUrl,
  normalizeTactaRoomCode,
} from './p2pManager';
import {
  TACTA_COLOR_META,
  type DeckCard,
  type PlaceCardAction,
  type PlaceFreeAreaAction,
  type TactaHostState,
  type TactaPlayStyle,
  type TactaSanitizedState,
  type TactaSuitCount,
} from './types';
import { CardSvgContent } from './components/CardSvgContent';
import {
  GameBoardCanvas,
  type BoardApi,
  type BoardOverlayCard,
} from './components/GameBoardCanvas';
import { HandControls } from './components/HandControls';
import { Lobby } from './components/Lobby';
import { PlayerPanel } from './components/PlayerPanel';
import { ScoreModal } from './components/ScoreModal';

interface TactaAppProps {
  onBackToHome: () => void;
  initialRoomCode?: string;
}

function getTactaCues(
  previous: TactaSanitizedState | null,
  next: TactaSanitizedState,
  viewerId: string,
): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (
    !previous ||
    previous.roomCode !== next.roomCode ||
    previous.phase === 'waiting' ||
    (previous.phase === 'finished' && next.phase === 'playing')
  ) {
    return next.phase === 'playing' ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (next.lastActionSeq > previous.lastActionSeq) {
    cues.push('card');
  }
  if (previous.phase === 'playing' && next.phase === 'finished') {
    cues.push(next.winnerIds.includes(viewerId) ? 'win' : 'end');
  }
  return cues;
}

const TOUCH_DRAG_LIFT_PX = 48;

export function TactaApp({ onBackToHome, initialRoomCode = '' }: TactaAppProps) {
  const playerIdRef = useRef<string>(getOrCreatePlayerId());
  const hostRef = useRef<TactaPeerHost | null>(null);
  const clientRef = useRef<TactaPeerClient | null>(null);

  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [lobbyMode, setLobbyMode] = useState<'bot' | 'create' | 'join'>(
    initialRoomCode ? 'join' : 'bot',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);

  const [gameState, setGameState] = useState<TactaSanitizedState | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [activeTarget, setActiveTarget] = useState<{
    cardId: string;
    shapeId: string;
  } | null>(null);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [parkedCard, setParkedCard] = useState<{
    card: DeckCard;
    worldX: number;
    worldY: number;
  } | null>(null);
  const [dragState, setDragState] = useState<{
    card: DeckCard;
    pointerId: number;
    pointerType: string;
    clientX: number;
    clientY: number;
    worldX: number;
    worldY: number;
    insideBoard: boolean;
  } | null>(null);
  const boardApiRef = useRef<BoardApi | null>(null);
  const [highlightedPlayerId, setHighlightedPlayerId] = useState<string | null>(null);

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
    (previous: TactaSanitizedState | null, next: TactaSanitizedState) =>
      getTactaCues(previous, next, playerIdRef.current),
    [],
  );
  useGameSounds(gameState, getCues);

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

  const attachHostInstance = useCallback((name: string) => {
    const host = new TactaPeerHost({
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
        saveGameSession<TactaHostState>('tacta', {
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
    const client = new TactaPeerClient({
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
        saveGameSession<TactaHostState>('tacta', {
          role: 'client',
          playerId: playerIdRef.current,
          roomCode: nextState.roomCode || code,
          playerName: name,
        });
      },
      onActionError: (msg) => setErrorMessage(msg),
      onHostClosed: (reason, canRetry = false) => {
        if (!canRetry) {
          clearGameSession('tacta');
          setGameState(null);
          setRole(null);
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

  // Pulihkan sesi Tacta tersimpan jika tidak masuk lewat link ?room=
  useEffect(() => {
    if (initialRoomCode) return;
    const saved = loadGameSession<TactaHostState>('tacta');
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

  // Reset preview & orientasi saat giliran berpindah
  useEffect(() => {
    setActiveTarget(null);
    setCandidateIndex(0);
    setParkedCard(null);
    setDragState(null);
    setRotationDeg(0);
    setFlipped(false);
  }, [gameState?.turnNumber, gameState?.phase]);

  const myId = playerIdRef.current;
  const activePlayer = gameState?.players[gameState.currentTurnIndex] ?? null;
  const myPlayer = gameState?.players.find((p) => p.id === myId) ?? null;
  const isMyTurn =
    Boolean(gameState) &&
    gameState?.phase === 'playing' &&
    (gameState.playStyle === 'free_play'
      ? gameState.myDeckCount > 0
      : activePlayer?.id === myId);
  const forbidOwnerId =
    gameState?.playStyle === 'free_play' ? myId : undefined;

  const selectedHandCard = useMemo(() => {
    if (!gameState || gameState.myHand.length === 0) return null;
    return (
      gameState.myHand.find((c) => c.id === selectedCardId) ?? gameState.myHand[0]
    );
  }, [gameState, selectedCardId]);

  const activeCardForSnap = dragState?.card ?? parkedCard?.card ?? selectedHandCard;

  const allIndexedCandidates = useMemo<IndexedSnapCandidate[]>(() => {
    if (!gameState || !isMyTurn || !activeCardForSnap || gameState.mustPlaceFreeArea) {
      return [];
    }
    const options: PlacementValidationOptions = forbidOwnerId
      ? { forbidOwnerId }
      : {};
    return computeAllSnapCandidatesForCard(
      getCardTemplate(activeCardForSnap.templateId),
      gameState.boardCards,
      options,
    );
  }, [activeCardForSnap, forbidOwnerId, gameState, isMyTurn]);

  const targetCandidates = useMemo(() => {
    if (!activeTarget) return [];
    return allIndexedCandidates.filter(
      (c) =>
        c.targetCardId === activeTarget.cardId &&
        c.targetShapeId === activeTarget.shapeId,
    );
  }, [activeTarget, allIndexedCandidates]);

  const safeTargetIndex =
    targetCandidates.length > 0 ? candidateIndex % targetCandidates.length : 0;
  const activeTargetCandidate =
    targetCandidates.length > 0 ? targetCandidates[safeTargetIndex] : null;
  const hasFlippedAlternative =
    activeTargetCandidate !== null &&
    targetCandidates.some((c) => c.flipped !== activeTargetCandidate.flipped);

  const rotationDegRef = useRef(rotationDeg);
  rotationDegRef.current = rotationDeg;
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  const candidatesRef = useRef(allIndexedCandidates);
  candidatesRef.current = allIndexedCandidates;

  const submitPlaceAction = useCallback(
    (cardId: string, match: IndexedSnapCandidate) => {
      const action: PlaceCardAction = {
        cardId,
        targetCardId: match.targetCardId,
        targetShapeId: match.targetShapeId,
        candidateIndex: match.candidateIndex,
      };
      if (role === 'host') {
        hostRef.current?.placeCard(action);
      } else {
        clientRef.current?.placeCard(action);
      }
      setActiveTarget(null);
      setCandidateIndex(0);
      setParkedCard(null);
      setDragState(null);
      setRotationDeg(0);
      setFlipped(false);
    },
    [role],
  );

  const submitFreeAreaAction = useCallback(
    (cardId: string, x: number, y: number, rotDeg: number, isFlipped: boolean) => {
      const action: PlaceFreeAreaAction = {
        cardId,
        x,
        y,
        rotationDeg: rotDeg,
        flipped: isFlipped,
      };
      if (role === 'host') {
        hostRef.current?.placeFreeArea(action);
      } else {
        clientRef.current?.placeFreeArea(action);
      }
      setActiveTarget(null);
      setCandidateIndex(0);
      setParkedCard(null);
      setDragState(null);
      setRotationDeg(0);
      setFlipped(false);
    },
    [role],
  );

  const mustPlaceFreeAreaRef = useRef(Boolean(gameState?.mustPlaceFreeArea));
  mustPlaceFreeAreaRef.current = Boolean(gameState?.mustPlaceFreeArea);
  const boardCardsRef = useRef(gameState?.boardCards ?? []);
  boardCardsRef.current = gameState?.boardCards ?? [];

  const beginDrag = useCallback(
    (
      card: DeckCard,
      pointerId: number,
      pointerType: string,
      clientX: number,
      clientY: number,
    ) => {
      if (!isMyTurn) return;
      setSelectedCardId(card.id);
      setActiveTarget(null);
      setCandidateIndex(0);
      setParkedCard(null);
      const effectiveY =
        pointerType === 'touch' ? clientY - TOUCH_DRAG_LIFT_PX : clientY;
      const mapped = boardApiRef.current?.screenToWorld(clientX, effectiveY);
      setDragState({
        card,
        pointerId,
        pointerType,
        clientX,
        clientY,
        worldX: mapped?.worldX ?? 0,
        worldY: mapped?.worldY ?? 0,
        insideBoard: Boolean(mapped?.insideBoard),
      });
    },
    [isMyTurn],
  );

  const activeDragPointerId = dragState?.pointerId ?? null;
  const activeDragPointerType = dragState?.pointerType ?? 'mouse';
  const activeDragCard = dragState?.card ?? null;

  useEffect(() => {
    if (activeDragPointerId === null || !activeDragCard) return;

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== activeDragPointerId) return;
      const effectiveY =
        activeDragPointerType === 'touch'
          ? e.clientY - TOUCH_DRAG_LIFT_PX
          : e.clientY;
      const mapped = boardApiRef.current?.screenToWorld(e.clientX, effectiveY);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              clientX: e.clientX,
              clientY: e.clientY,
              worldX: mapped?.worldX ?? prev.worldX,
              worldY: mapped?.worldY ?? prev.worldY,
              insideBoard: Boolean(mapped?.insideBoard),
            }
          : null,
      );
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== activeDragPointerId) return;
      const effectiveY =
        activeDragPointerType === 'touch'
          ? e.clientY - TOUCH_DRAG_LIFT_PX
          : e.clientY;
      const mapped = boardApiRef.current?.screenToWorld(e.clientX, effectiveY);

      if (mapped?.insideBoard) {
        if (mustPlaceFreeAreaRef.current) {
          const validFree = validateFreeAreaPlacement(
            {
              x: mapped.worldX,
              y: mapped.worldY,
              rotationDeg: rotationDegRef.current,
              flipped: flippedRef.current,
            },
            boardCardsRef.current,
          ).valid;
          if (validFree) {
            submitFreeAreaAction(
              activeDragCard.id,
              mapped.worldX,
              mapped.worldY,
              rotationDegRef.current,
              flippedRef.current,
            );
            return;
          }
        } else {
          const match = findBestSnapCandidate(
            mapped.worldX,
            mapped.worldY,
            rotationDegRef.current,
            flippedRef.current,
            candidatesRef.current,
          );
          if (match) {
            submitPlaceAction(activeDragCard.id, match);
            return;
          }
        }
        setParkedCard({
          card: activeDragCard,
          worldX: mapped.worldX,
          worldY: mapped.worldY,
        });
        setDragState(null);
      } else {
        setDragState(null);
        setParkedCard(null);
      }
    };

    const onCancel = (e: PointerEvent) => {
      if (e.pointerId !== activeDragPointerId) return;
      setDragState(null);
    };

    const preventTouchScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', preventTouchScroll, { passive: false });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', preventTouchScroll);
    };
  }, [
    activeDragCard,
    activeDragPointerId,
    activeDragPointerType,
    submitFreeAreaAction,
    submitPlaceAction,
  ]);

  const parkedSnap = useMemo(() => {
    if (!parkedCard || gameState?.mustPlaceFreeArea) return null;
    return findBestSnapCandidate(
      parkedCard.worldX,
      parkedCard.worldY,
      rotationDeg,
      flipped,
      allIndexedCandidates,
    );
  }, [allIndexedCandidates, flipped, gameState?.mustPlaceFreeArea, parkedCard, rotationDeg]);

  const parkedFreeValid = useMemo(() => {
    if (!gameState || !gameState.mustPlaceFreeArea || !parkedCard) return false;
    return validateFreeAreaPlacement(
      { x: parkedCard.worldX, y: parkedCard.worldY, rotationDeg, flipped },
      gameState.boardCards,
    ).valid;
  }, [flipped, gameState, parkedCard, rotationDeg]);

  const overlayCard = useMemo<BoardOverlayCard | null>(() => {
    if (dragState && dragState.insideBoard) {
      if (gameState?.mustPlaceFreeArea) {
        const freeValid = validateFreeAreaPlacement(
          { x: dragState.worldX, y: dragState.worldY, rotationDeg, flipped },
          gameState.boardCards,
        ).valid;
        return {
          card: dragState.card,
          x: dragState.worldX,
          y: dragState.worldY,
          rotationDeg,
          flipped,
          isSnapped: freeValid,
          isDragging: true,
        };
      }
      const snap = findBestSnapCandidate(
        dragState.worldX,
        dragState.worldY,
        rotationDeg,
        flipped,
        allIndexedCandidates,
      );
      return {
        card: dragState.card,
        x: snap ? snap.x : dragState.worldX,
        y: snap ? snap.y : dragState.worldY,
        rotationDeg: snap ? snap.rotationDeg : rotationDeg,
        flipped: snap ? snap.flipped : flipped,
        isSnapped: Boolean(snap),
        isDragging: true,
      };
    }
    if (activeTargetCandidate && selectedHandCard) {
      return {
        card: selectedHandCard,
        x: activeTargetCandidate.x,
        y: activeTargetCandidate.y,
        rotationDeg: activeTargetCandidate.rotationDeg,
        flipped: activeTargetCandidate.flipped,
        isSnapped: true,
        isDragging: false,
      };
    }
    if (parkedCard) {
      if (gameState?.mustPlaceFreeArea) {
        return {
          card: parkedCard.card,
          x: parkedCard.worldX,
          y: parkedCard.worldY,
          rotationDeg,
          flipped,
          isSnapped: parkedFreeValid,
          isDragging: false,
        };
      }
      return {
        card: parkedCard.card,
        x: parkedSnap ? parkedSnap.x : parkedCard.worldX,
        y: parkedSnap ? parkedSnap.y : parkedCard.worldY,
        rotationDeg: parkedSnap ? parkedSnap.rotationDeg : rotationDeg,
        flipped: parkedSnap ? parkedSnap.flipped : flipped,
        isSnapped: Boolean(parkedSnap),
        isDragging: false,
      };
    }
    return null;
  }, [
    activeTargetCandidate,
    allIndexedCandidates,
    dragState,
    flipped,
    gameState,
    parkedCard,
    parkedFreeValid,
    parkedSnap,
    rotationDeg,
    selectedHandCard,
  ]);

  const handleSelectTarget = useCallback(
    (cardId: string, shapeId: string) => {
      if (!isMyTurn) return;
      setParkedCard(null);
      if (activeTarget?.cardId === cardId && activeTarget?.shapeId === shapeId) {
        if (targetCandidates.length > 1) {
          setCandidateIndex((prev) => (prev + 1) % targetCandidates.length);
        }
        return;
      }
      setActiveTarget({ cardId, shapeId });
      setCandidateIndex(0);
    },
    [activeTarget, isMyTurn, targetCandidates.length],
  );

  const handleCycleTargetCandidate = useCallback(() => {
    if (targetCandidates.length <= 1) return;
    setCandidateIndex((prev) => (prev + 1) % targetCandidates.length);
  }, [targetCandidates.length]);

  const handleRotateStep = useCallback((deltaDeg: number) => {
    setRotationDeg((prev) => normalizeAngleDeg(prev + deltaDeg));
  }, []);

  const handleToggleFlip = useCallback(() => {
    if (activeTargetCandidate && targetCandidates.length > 1) {
      const desiredFlipped = !activeTargetCandidate.flipped;
      const matchIndex = targetCandidates.findIndex(
        (c) => c.flipped === desiredFlipped,
      );
      if (matchIndex !== -1) {
        setCandidateIndex(matchIndex);
      }
      return;
    }
    setFlipped((prev) => !prev);
  }, [activeTargetCandidate, targetCandidates]);

  const handleConfirmPreview = useCallback(() => {
    if (!isMyTurn) return;
    if (gameState?.mustPlaceFreeArea && parkedCard && parkedFreeValid) {
      submitFreeAreaAction(
        parkedCard.card.id,
        parkedCard.worldX,
        parkedCard.worldY,
        rotationDeg,
        flipped,
      );
      return;
    }
    if (activeTargetCandidate && selectedHandCard) {
      submitPlaceAction(selectedHandCard.id, activeTargetCandidate);
    } else if (parkedCard && parkedSnap) {
      submitPlaceAction(parkedCard.card.id, parkedSnap);
    }
  }, [
    activeTargetCandidate,
    flipped,
    gameState?.mustPlaceFreeArea,
    isMyTurn,
    parkedCard,
    parkedFreeValid,
    parkedSnap,
    rotationDeg,
    selectedHandCard,
    submitFreeAreaAction,
    submitPlaceAction,
  ]);

  const handleCancelPreview = useCallback(() => {
    setActiveTarget(null);
    setCandidateIndex(0);
    setParkedCard(null);
  }, []);

  const handleEmptyBoardClick = useCallback(
    (worldX: number, worldY: number) => {
      if (!isMyTurn || !gameState?.mustPlaceFreeArea || !selectedHandCard) return;
      setActiveTarget(null);
      setCandidateIndex(0);
      setParkedCard({
        card: selectedHandCard,
        worldX,
        worldY,
      });
    },
    [gameState?.mustPlaceFreeArea, isMyTurn, selectedHandCard],
  );

  // Shortcut keyboard: R/E putar atau ganti opsi snap, Q putar -45°, F balik, Enter pasang, Escape batal
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing' || !isMyTurn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'r' || e.key === 'R' || e.key === 'e' || e.key === 'E') {
        if (targetCandidates.length > 1) {
          handleCycleTargetCandidate();
        } else {
          handleRotateStep(45);
        }
      } else if (e.key === 'q' || e.key === 'Q') {
        handleRotateStep(-45);
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFlip();
      } else if (
        e.key === 'Enter' &&
        (activeTargetCandidate ||
          (parkedCard && (parkedSnap || (gameState.mustPlaceFreeArea && parkedFreeValid))))
      ) {
        handleConfirmPreview();
      } else if (e.key === 'Escape') {
        handleCancelPreview();
        setDragState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTargetCandidate,
    gameState,
    handleCancelPreview,
    handleConfirmPreview,
    handleCycleTargetCandidate,
    handleRotateStep,
    handleToggleFlip,
    isMyTurn,
    parkedCard,
    parkedFreeValid,
    parkedSnap,
    targetCandidates.length,
  ]);

  const handleSubmitBot = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = playerName.trim() || 'Anda';
    teardown();
    setErrorMessage(null);
    setHostClosedInfo(null);
    setRole('host');

    const host = attachHostInstance(cleanName);
    host.startLocalBotMatch(playerIdRef.current, cleanName);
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
    const normalized = normalizeTactaRoomCode(roomCodeInput);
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
    clearGameSession('tacta');
    setRole(null);
    setGameState(null);
    setSelectedCardId(null);
    setActiveTarget(null);
    setCandidateIndex(0);
    setParkedCard(null);
    setDragState(null);
    setRotationDeg(0);
    setFlipped(false);
    setHighlightedPlayerId(null);
    setConnectionStatus('idle');
    setStatusDetail('');
    setErrorMessage(null);
    setHostClosedInfo(null);
  };

  const handleGoHome = () => {
    teardown();
    clearGameSession('tacta');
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

  const copyToClipboard = async (text: string, field: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // abaikan
    }
  };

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

  // 2. Ruang Tunggu
  if (gameState.phase === 'waiting') {
    const isBotRoom = gameState.roomCode === 'MODE-BOT';
    const shareUrl = buildTactaShareUrl(gameState.roomCode);
    const canStart = gameState.players.length >= MIN_TACTA_PLAYERS;

    return (
      <PlayWaitingRoom
        game="tacta"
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
                <span className="room-label">Mode Permainan</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['standard', 'Standar', 'Bergiliran, boleh tutup semua warna'],
                      ['free_play', 'Mode Bebas', 'Real-time, dilarang tutup warna sendiri'],
                    ] as [TactaPlayStyle, string, string][]
                  ).map(([style, label, desc]) => (
                    <button
                      key={style}
                      type="button"
                      aria-pressed={gameState.playStyle === style}
                      onClick={() => hostRef.current?.setPlayStyle(style)}
                      className="room-choice text-left"
                    >
                      <span className="block text-xs font-extrabold">{label}</span>
                      <span className="block text-[11px] font-medium opacity-80 mt-0.5 leading-snug">
                        {desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="room-label">Jumlah Suit (Panjang Ronde)</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      [1, '1 Suit', '6 kartu'],
                      [2, '2 Suit', '12 kartu'],
                      [3, '3 Suit', '18 kartu'],
                    ] as [TactaSuitCount, string, string][]
                  ).map(([count, label, sub]) => (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={gameState.suitCount === count}
                      onClick={() => hostRef.current?.setSuitCount(count)}
                      className="room-choice"
                    >
                      <span className="block text-xs font-extrabold">{label}</span>
                      <span className="block text-[11px] font-medium opacity-80">{sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#dfdfd5] bg-[#faf9f4] px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#182621]">
                    Tampilkan Skor Live
                  </p>
                  <p className="text-[11px] text-[#53635a]">
                    Buka atau sembunyikan skor titik selama permainan berlangsung.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={gameState.showLiveScore}
                  onChange={(e) => hostRef.current?.setShowLiveScore(e.target.checked)}
                  className="w-4 h-4 accent-[#214a3f]"
                />
              </label>
            </>
          ) : (
            <div className="rounded-xl border border-[#dfdfd5] bg-[#faf9f4] px-3 py-2 text-xs text-[#53635a] space-y-1">
              <p>
                Mode:{' '}
                <strong className="text-[#182621]">
                  {gameState.playStyle === 'free_play' ? 'Mode Bebas (Real-time)' : 'Standar'}
                </strong>{' '}
                ·{' '}
                <strong className="text-[#182621]">
                  {gameState.suitCount} Suit ({gameState.suitCount * 6} kartu)
                </strong>
              </p>
              <p>
                Skor Live:{' '}
                <strong className="text-[#182621]">
                  {gameState.showLiveScore ? 'Aktif' : 'Disembunyikan hingga akhir'}
                </strong>
              </p>
            </div>
          )}

          <div className="room-section space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="room-label m-0">
                Pemain ({gameState.players.length}/{MAX_TACTA_PLAYERS})
              </h3>
              {role === 'host' && gameState.players.length < MAX_TACTA_PLAYERS && (
                <button
                  type="button"
                  onClick={() => hostRef.current?.addBot()}
                  className="room-pill-btn"
                >
                  + Tambah Bot
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {gameState.players.map((p) => {
                const meta = TACTA_COLOR_META[p.color];
                return (
                  <div key={p.id} className="room-player-row">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-3 h-3 rounded-full shrink-0 ${meta.dotClass}`} />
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

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {role === 'host' && p.isBot && (
                        <button
                          type="button"
                          onClick={() => hostRef.current?.removeBot(p.id)}
                          className="text-xs font-semibold text-red-700 hover:underline"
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
              onClick={() => hostRef.current?.startGame()}
              className="play-action"
            >
              {canStart
                ? 'Mulai Permainan'
                : `Minimal ${MIN_TACTA_PLAYERS} Pemain untuk Mulai`}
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

  // 3. Papan Bermain Aktif & Selesai
  const canInspectDots = Boolean(
    gameState.visibleDots && (gameState.showLiveScore || gameState.phase === 'finished'),
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F4F6FA] overflow-hidden">
      <GameHeader
        title="Tacta"
        room={gameState.roomCode === 'MODE-BOT' ? 'Lawan Bot' : gameState.roomCode}
        details={
          gameState.playStyle === 'free_play'
            ? 'Mode Bebas (Real-time)'
            : activePlayer
              ? `Giliran: ${activePlayer.id === myId ? 'Anda' : activePlayer.name}`
              : undefined
        }
        connection={connectionStatus}
        onBack={handleGoHome}
        onCopy={
          gameState.roomCode !== 'MODE-BOT'
            ? () => copyToClipboard(buildTactaShareUrl(gameState.roomCode), 'link')
            : undefined
        }
        onLeave={handleLeaveRoom}
        leaveLabel={role === 'host' ? 'Tutup Room' : 'Keluar'}
      />

      <PlayerPanel
        players={gameState.players}
        currentTurnIndex={gameState.currentTurnIndex}
        playStyle={gameState.playStyle}
        myPlayerId={myId}
        canInspectDots={canInspectDots}
        highlightedPlayerId={highlightedPlayerId}
        onHighlightPlayer={setHighlightedPlayerId}
      />

      {reconnectBannerCard && (
        <div className="shrink-0 max-w-6xl w-full mx-auto px-3 pt-2">
          {reconnectBannerCard}
        </div>
      )}

      <main className="relative flex-1 min-h-0">
        <GameBoardCanvas
          boardCards={gameState.boardCards}
          lastPlacedCardId={gameState.lastPlacedCardId}
          isMyTurn={isMyTurn}
          selectedHandCard={dragState?.card ?? selectedHandCard}
          myColor={myPlayer?.color ?? 'blue'}
          forbidOwnerId={forbidOwnerId}
          mustPlaceFreeArea={gameState.mustPlaceFreeArea}
          activeTarget={activeTarget}
          visibleDots={gameState.visibleDots}
          highlightedPlayerId={highlightedPlayerId}
          boardApiRef={boardApiRef}
          overlayCard={overlayCard}
          onSelectTarget={handleSelectTarget}
          onEmptyBoardClick={handleEmptyBoardClick}
          onTapOverlayCard={() => {
            if (targetCandidates.length > 1) {
              handleCycleTargetCandidate();
            } else if (parkedCard) {
              handleRotateStep(45);
            }
          }}
          onGrabParkedCard={(pointerId, pointerType, clientX, clientY) => {
            if (parkedCard) {
              beginDrag(parkedCard.card, pointerId, pointerType, clientX, clientY);
            } else if (activeTargetCandidate && selectedHandCard) {
              beginDrag(selectedHandCard, pointerId, pointerType, clientX, clientY);
            }
          }}
        />

        {errorMessage && (
          <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-lg bg-red-50/95 border border-red-200 px-3 py-1.5 text-xs text-red-800 font-medium shadow-md max-w-[calc(100%-2rem)]">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="font-bold text-red-700 hover:underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {gameState.logs.length > 0 && (
          <div className="pointer-events-none absolute left-3 bottom-3 z-10 max-w-xs rounded-lg bg-white/90 border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-[#183B56] shadow-xs">
            {gameState.logs[gameState.logs.length - 1]}
          </div>
        )}
      </main>

      <HandControls
        isMyTurn={isMyTurn}
        isPlaying={gameState.phase === 'playing'}
        myColor={myPlayer?.color ?? 'blue'}
        activePlayerName={
          gameState.playStyle === 'free_play' ? undefined : activePlayer?.name
        }
        hand={gameState.myHand}
        deckCount={gameState.myDeckCount}
        selectedCardId={selectedHandCard?.id ?? null}
        draggingCardId={dragState?.card.id ?? null}
        rotationDeg={rotationDeg}
        flipped={flipped}
        hasPreview={Boolean(activeTargetCandidate || parkedCard)}
        canConfirmPreview={Boolean(
          activeTargetCandidate ||
            (parkedCard &&
              (gameState.mustPlaceFreeArea ? parkedFreeValid : Boolean(parkedSnap))),
        )}
        targetCandidateCount={targetCandidates.length}
        targetCandidateIndex={safeTargetIndex}
        hasFlippedAlternative={hasFlippedAlternative}
        mustPlaceFreeArea={gameState.mustPlaceFreeArea}
        onSelectCard={(cardId) => {
          setSelectedCardId(cardId);
          setActiveTarget(null);
          setCandidateIndex(0);
          if (parkedCard && parkedCard.card.id !== cardId) {
            setParkedCard(null);
          }
        }}
        onStartCardDrag={beginDrag}
        onCycleTargetCandidate={handleCycleTargetCandidate}
        onRotateStep={handleRotateStep}
        onToggleFlip={handleToggleFlip}
        onConfirmPreview={handleConfirmPreview}
        onCancelPreview={handleCancelPreview}
      />

      {dragState && !dragState.insideBoard && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: dragState.clientX,
            top:
              dragState.pointerType === 'touch'
                ? dragState.clientY - TOUCH_DRAG_LIFT_PX
                : dragState.clientY,
            transform: `translate(-50%, -50%) rotate(${rotationDeg}deg)`,
          }}
        >
          <svg
            viewBox={`-4 -4 ${CARD_WIDTH + 8} ${CARD_HEIGHT + 8}`}
            style={{
              width: CARD_WIDTH * (boardApiRef.current?.getScale() ?? 1),
              height: CARD_HEIGHT * (boardApiRef.current?.getScale() ?? 1),
            }}
            aria-hidden="true"
          >
            <CardSvgContent
              templateId={dragState.card.templateId}
              color={myPlayer?.color ?? 'blue'}
              flipped={flipped}
              isGhost
            />
          </svg>
        </div>
      )}

      {gameState.phase === 'finished' && gameState.scores && (
        <ScoreModal
          players={gameState.players}
          scores={gameState.scores}
          winnerIds={gameState.winnerIds}
          wonByTieBreaker={gameState.wonByTieBreaker}
          role={role}
          highlightedPlayerId={highlightedPlayerId}
          onHighlightPlayer={setHighlightedPlayerId}
          onPlayAgain={() => hostRef.current?.playAgain()}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
