import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from '../cardTemplates';
import {
  TABLE_BOUNDS,
  computeSnapCandidates,
  getCardCorners,
  type PlacementValidationOptions,
} from '../geometry';
import {
  TACTA_COLOR_META,
  type BoardCard,
  type DeckCard,
  type PlayerColor,
  type VisibleDotInfo,
} from '../types';
import { CardSvgContent } from './CardSvgContent';

export interface BoardApi {
  screenToWorld: (
    clientX: number,
    clientY: number,
  ) => { worldX: number; worldY: number; insideBoard: boolean } | null;
  getScale: () => number;
}

export interface BoardOverlayCard {
  card: DeckCard;
  x: number;
  y: number;
  rotationDeg: number;
  flipped: boolean;
  isSnapped: boolean;
  isDragging: boolean;
}

interface GameBoardCanvasProps {
  boardCards: readonly BoardCard[];
  lastPlacedCardId: string | null;
  isMyTurn: boolean;
  selectedHandCard: DeckCard | null;
  myColor: PlayerColor;
  forbidOwnerId?: string;
  mustPlaceFreeArea?: boolean;
  activeTarget: { cardId: string; shapeId: string } | null;
  visibleDots: readonly VisibleDotInfo[] | null;
  highlightedPlayerId: string | null;
  boardApiRef: MutableRefObject<BoardApi | null>;
  overlayCard: BoardOverlayCard | null;
  onSelectTarget: (cardId: string, shapeId: string) => void;
  onEmptyBoardClick?: (worldX: number, worldY: number) => void;
  onTapOverlayCard?: () => void;
  onGrabParkedCard?: (
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number,
  ) => void;
}

interface CameraState {
  tx: number;
  ty: number;
  scale: number;
}

const MIN_SCALE = 0.28;
const MAX_SCALE = 3.2;

function clampScale(s: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
}

export function GameBoardCanvas({
  boardCards,
  lastPlacedCardId,
  isMyTurn,
  selectedHandCard,
  myColor,
  forbidOwnerId,
  mustPlaceFreeArea = false,
  activeTarget,
  visibleDots,
  highlightedPlayerId,
  boardApiRef,
  overlayCard,
  onSelectTarget,
  onEmptyBoardClick,
  onTapOverlayCard,
  onGrabParkedCard,
}: GameBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      overlayCleanupRef.current?.();
      overlayCleanupRef.current = null;
    };
  }, []);

  const [viewport, setViewport] = useState({ width: 800, height: 540 });
  const [camera, setCamera] = useState<CameraState>({ tx: 400, ty: 270, scale: 1.05 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;
  const initializedRef = useRef(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originTx: number;
    originTy: number;
    pinchDist: number | null;
    pinchScale: number;
    pinchMidX: number;
    pinchMidY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originTx: 0,
    originTy: 0,
    pinchDist: null,
    pinchScale: 1,
    pinchMidX: 0,
    pinchMidY: 0,
  });

  useEffect(() => {
    boardApiRef.current = {
      screenToWorld: (clientX: number, clientY: number) => {
        const el = containerRef.current;
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const cam = cameraRef.current;
        const insideBoard =
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom;
        return {
          worldX: (clientX - rect.left - cam.tx) / cam.scale,
          worldY: (clientY - rect.top - cam.ty) / cam.scale,
          insideBoard,
        };
      },
      getScale: () => cameraRef.current.scale,
    };
    return () => {
      boardApiRef.current = null;
    };
  }, [boardApiRef]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
        if (!initializedRef.current) {
          initializedRef.current = true;
          const initCam = {
            tx: rect.width / 2,
            ty: rect.height / 2,
            scale: rect.width < 640 ? 0.92 : 1.15,
          };
          cameraRef.current = initCam;
          setCamera(initCam);
        }
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const focusAllCards = useCallback(() => {
    if (boardCards.length === 0) {
      setCamera({ tx: viewport.width / 2, ty: viewport.height / 2, scale: 1.1 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const card of boardCards) {
      for (const c of getCardCorners(card)) {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
      }
    }

    const padding = 90;
    const spanW = Math.max(120, maxX - minX + padding * 2);
    const spanH = Math.max(160, maxY - minY + padding * 2);
    const fitScale = clampScale(
      Math.min(viewport.width / spanW, viewport.height / spanH, 1.35),
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    setCamera({
      tx: viewport.width / 2 - centerX * fitScale,
      ty: viewport.height / 2 - centerY * fitScale,
      scale: fitScale,
    });
  }, [boardCards, viewport.height, viewport.width]);

  const focusLastCard = useCallback(() => {
    const target =
      boardCards.find((c) => c.id === lastPlacedCardId) ??
      boardCards[boardCards.length - 1];
    if (!target) return;
    const nextScale = clampScale(Math.max(camera.scale, 1.1));
    setCamera({
      tx: viewport.width / 2 - target.x * nextScale,
      ty: viewport.height / 2 - target.y * nextScale,
      scale: nextScale,
    });
  }, [boardCards, camera.scale, lastPlacedCardId, viewport.height, viewport.width]);

  const zoomBy = useCallback(
    (factor: number) => {
      setCamera((prev) => {
        const nextScale = clampScale(prev.scale * factor);
        const cx = viewport.width / 2;
        const cy = viewport.height / 2;
        const worldX = (cx - prev.tx) / prev.scale;
        const worldY = (cy - prev.ty) / prev.scale;
        return {
          scale: nextScale,
          tx: cx - worldX * nextScale,
          ty: cy - worldY * nextScale,
        };
      });
    },
    [viewport.height, viewport.width],
  );

  const handleWheel = (e: ReactWheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;

    setCamera((prev) => {
      const nextScale = clampScale(prev.scale * factor);
      const worldX = (px - prev.tx) / prev.scale;
      const worldY = (py - prev.ty) / prev.scale;
      return {
        scale: nextScale,
        tx: px - worldX * nextScale,
        ty: py - worldY * nextScale,
      };
    });
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pts = [...pointersRef.current.values()];
    if (pts.length === 1) {
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        originTx: camera.tx,
        originTy: camera.ty,
        pinchDist: null,
        pinchScale: camera.scale,
        pinchMidX: 0,
        pinchMidY: 0,
      };
    } else if (pts.length === 2) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      dragRef.current.pinchDist = Math.max(10, dist);
      dragRef.current.pinchScale = camera.scale;
      dragRef.current.pinchMidX = midX;
      dragRef.current.pinchMidY = midY;
      dragRef.current.originTx = camera.tx;
      dragRef.current.originTy = camera.ty;
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointersRef.current.values()];

    if (pts.length === 2 && dragRef.current.pinchDist) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / dragRef.current.pinchDist;
      const nextScale = clampScale(dragRef.current.pinchScale * ratio);
      const worldX =
        (dragRef.current.pinchMidX - dragRef.current.originTx) /
        dragRef.current.pinchScale;
      const worldY =
        (dragRef.current.pinchMidY - dragRef.current.originTy) /
        dragRef.current.pinchScale;
      dragRef.current.moved = true;
      setCamera({
        scale: nextScale,
        tx: dragRef.current.pinchMidX - worldX * nextScale,
        ty: dragRef.current.pinchMidY - worldY * nextScale,
      });
      return;
    }

    if (pts.length === 1 && dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (!dragRef.current.moved && Math.hypot(dx, dy) > 6) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        setCamera((prev) => ({
          ...prev,
          tx: dragRef.current.originTx + dx,
          ty: dragRef.current.originTy + dy,
        }));
      }
    }
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<SVGSVGElement>) => {
    const wasMoved = dragRef.current.moved;
    const wasSingle = pointersRef.current.size === 1 && dragRef.current.active;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      dragRef.current.pinchDist = null;
    }
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false;
    }

    if (
      e.type === 'pointerup' &&
      wasSingle &&
      !wasMoved &&
      mustPlaceFreeArea &&
      isMyTurn &&
      onEmptyBoardClick
    ) {
      const mapped = boardApiRef.current?.screenToWorld(e.clientX, e.clientY);
      if (mapped) {
        onEmptyBoardClick(mapped.worldX, mapped.worldY);
      }
    }
  };

  const sortedCards = useMemo(
    () => [...boardCards].sort((a, b) => a.zIndex - b.zIndex),
    [boardCards],
  );

  const validTargetShapesByCard = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (!isMyTurn || !selectedHandCard || mustPlaceFreeArea) return map;

    const options: PlacementValidationOptions = forbidOwnerId
      ? { forbidOwnerId }
      : {};
    const playedTemplate = getCardTemplate(selectedHandCard.templateId);
    for (const boardCard of sortedCards) {
      if (forbidOwnerId && boardCard.ownerId === forbidOwnerId) continue;
      const tpl = getCardTemplate(boardCard.templateId);
      const validSet = new Set<string>();
      for (const shape of tpl.shapes) {
        const cands = computeSnapCandidates(
          playedTemplate,
          boardCard,
          shape.id,
          sortedCards,
          options,
        );
        if (cands.length > 0) {
          validSet.add(shape.id);
        }
      }
      if (validSet.size > 0) {
        map.set(boardCard.id, validSet);
      }
    }
    return map;
  }, [forbidOwnerId, isMyTurn, mustPlaceFreeArea, selectedHandCard, sortedCards]);

  const highlightedDots = useMemo(() => {
    if (!highlightedPlayerId || !visibleDots) return [];
    return visibleDots.filter((d) => d.ownerId === highlightedPlayerId);
  }, [highlightedPlayerId, visibleDots]);

  const handleShapeClick = useCallback(
    (cardId: string, shapeId: string) => {
      if (dragRef.current.moved) return;
      onSelectTarget(cardId, shapeId);
    },
    [onSelectTarget],
  );

  const boundsWidth = TABLE_BOUNDS.maxX - TABLE_BOUNDS.minX;
  const boundsHeight = TABLE_BOUNDS.maxY - TABLE_BOUNDS.minY;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#F4F6FA] overflow-hidden select-none"
    >
      <svg
        className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onPointerLeave={handlePointerUpOrCancel}
        aria-label="Papan bermain Tacta"
      >
        <defs>
          <pattern
            id="tacta-dot-grid"
            width={28 * camera.scale}
            height={28 * camera.scale}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${camera.tx % (28 * camera.scale)}, ${camera.ty % (28 * camera.scale)})`}
          >
            <circle cx={1.5} cy={1.5} r={1.15} fill="#CBD5E1" fillOpacity={0.75} />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#tacta-dot-grid)" />

        <g transform={`translate(${camera.tx}, ${camera.ty}) scale(${camera.scale})`}>
          {/* Garis outline halus batas area meja bermain */}
          <g pointerEvents="none">
            <rect
              x={TABLE_BOUNDS.minX}
              y={TABLE_BOUNDS.minY}
              width={boundsWidth}
              height={boundsHeight}
              rx={18}
              ry={18}
              fill="rgba(255, 255, 255, 0.32)"
              stroke="#94A3B8"
              strokeWidth={2}
              strokeDasharray="10 8"
              strokeOpacity={0.65}
            />
            <text
              x={TABLE_BOUNDS.minX + 16}
              y={TABLE_BOUNDS.minY + 22}
              fontSize="12"
              fontWeight="700"
              fill="#64748B"
              fillOpacity={0.75}
            >
              Batas Area Meja
            </text>
          </g>

          {sortedCards.map((card) => {
            const clickableShapes = validTargetShapesByCard.get(card.id);
            const selectedShapeId =
              activeTarget?.cardId === card.id ? activeTarget.shapeId : null;

            return (
              <g
                key={card.id}
                transform={`translate(${card.x}, ${card.y}) rotate(${card.rotationDeg}) translate(${-CARD_WIDTH / 2}, ${-CARD_HEIGHT / 2})`}
              >
                <CardSvgContent
                  templateId={card.templateId}
                  color={card.color}
                  flipped={card.flipped}
                  isLastPlaced={card.id === lastPlacedCardId}
                  clickableShapeIds={clickableShapes}
                  selectedTargetShapeId={selectedShapeId}
                  onShapeClick={(shapeId) => handleShapeClick(card.id, shapeId)}
                />
              </g>
            );
          })}

          {/* Kartu aktif yang sedang di-drag atau diparkir di papan */}
          {overlayCard && (
            <g
              pointerEvents={overlayCard.isDragging ? 'none' : 'auto'}
              className={
                overlayCard.isDragging
                  ? undefined
                  : 'cursor-grab active:cursor-grabbing'
              }
              onPointerDown={
                overlayCard.isDragging
                  ? undefined
                  : (e) => {
                      if (e.button !== 0 && e.pointerType === 'mouse') return;
                      e.stopPropagation();

                      overlayCleanupRef.current?.();
                      overlayCleanupRef.current = null;

                      const pointerId = e.pointerId;
                      const pointerType = e.pointerType;
                      const startX = e.clientX;
                      const startY = e.clientY;
                      let settled = false;

                      const cleanup = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                        window.removeEventListener('pointercancel', onCancel);
                        if (overlayCleanupRef.current === cleanup) {
                          overlayCleanupRef.current = null;
                        }
                      };

                      const onMove = (ev: PointerEvent) => {
                        if (ev.pointerId !== pointerId || settled) return;
                        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
                          settled = true;
                          cleanup();
                          onGrabParkedCard?.(
                            pointerId,
                            pointerType,
                            ev.clientX,
                            ev.clientY,
                          );
                        }
                      };

                      const onUp = (ev: PointerEvent) => {
                        if (ev.pointerId !== pointerId || settled) return;
                        settled = true;
                        cleanup();
                        onTapOverlayCard?.();
                      };

                      const onCancel = (ev: PointerEvent) => {
                        if (ev.pointerId !== pointerId || settled) return;
                        settled = true;
                        cleanup();
                      };

                      overlayCleanupRef.current = cleanup;
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                      window.addEventListener('pointercancel', onCancel);
                    }
              }
              transform={`translate(${overlayCard.x}, ${overlayCard.y}) rotate(${overlayCard.rotationDeg}) translate(${-CARD_WIDTH / 2}, ${-CARD_HEIGHT / 2})`}
            >
              <CardSvgContent
                templateId={overlayCard.card.templateId}
                color={myColor}
                flipped={overlayCard.flipped}
                isGhost
                isValidSnap={overlayCard.isSnapped}
              />
            </g>
          )}

          {/* Highlight titik poin aktif saat hover/klik pemain di panel atau modal skor */}
          {highlightedDots.map((dot) => {
            const meta = TACTA_COLOR_META[dot.color];
            return (
              <g key={`${dot.cardId}-${dot.dotId}`} pointerEvents="none">
                <circle
                  cx={dot.x}
                  cy={dot.y}
                  r={10.5}
                  fill={meta.glow}
                  stroke="#FFFFFF"
                  strokeWidth={1.6}
                />
                <circle cx={dot.x} cy={dot.y} r={4.8} fill="#FFFFFF" />
              </g>
            );
          })}
        </g>
      </svg>

      {/* Kontrol Kamera Kanvas */}
      <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5 bg-white/95 border border-slate-200 rounded-xl p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => zoomBy(1.22)}
          title="Perbesar papan"
          aria-label="Perbesar papan"
          className="w-9 h-9 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#183B56] font-extrabold text-base flex items-center justify-center"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.82)}
          title="Perkecil papan"
          aria-label="Perkecil papan"
          className="w-9 h-9 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#183B56] font-extrabold text-base flex items-center justify-center"
        >
          -
        </button>
        <button
          type="button"
          onClick={focusAllCards}
          title="Fokus Tengah"
          className="px-2.5 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#183B56] text-[11px] font-bold whitespace-nowrap"
        >
          Fokus Tengah
        </button>
        <button
          type="button"
          onClick={focusLastCard}
          disabled={boardCards.length === 0}
          title="Zoom ke Kartu Terakhir"
          className="px-2.5 h-8 rounded-lg bg-[#183B56] hover:bg-[#122D42] disabled:opacity-40 text-white text-[11px] font-bold whitespace-nowrap"
        >
          Kartu Terakhir
        </button>
      </div>
    </div>
  );
}
