import { useCallback, useEffect, useRef, useState } from 'react';
import { playGameCues, unlockGameAudio } from '../../../audio/gameAudio';
import { DrawFlipOverlay, type DrawFlipFlight } from '../../../components/DrawFlipOverlay';
import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from '../cardTemplates';
import { TACTA_COLOR_META, type DeckCard, type PlayerColor } from '../types';
import { CardSvgContent } from './CardSvgContent';

interface HandControlsProps {
  isMyTurn: boolean;
  isPlaying: boolean;
  myColor: PlayerColor;
  activePlayerName?: string;
  hand: readonly DeckCard[];
  deckCount: number;
  selectedCardId: string | null;
  draggingCardId: string | null;
  rotationDeg: number;
  flipped: boolean;
  hasPreview: boolean;
  canConfirmPreview: boolean;
  targetCandidateCount: number;
  targetCandidateIndex: number;
  hasFlippedAlternative: boolean;
  mustPlaceFreeArea: boolean;
  onSelectCard: (cardId: string) => void;
  onStartCardDrag: (
    card: DeckCard,
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number,
  ) => void;
  onCycleTargetCandidate: () => void;
  onRotateStep: (deltaDeg: number) => void;
  onToggleFlip: () => void;
  onConfirmPreview: () => void;
  onCancelPreview: () => void;
}

export function HandControls({
  isMyTurn,
  isPlaying,
  myColor,
  activePlayerName,
  hand,
  deckCount,
  selectedCardId,
  draggingCardId,
  rotationDeg,
  flipped,
  hasPreview,
  canConfirmPreview,
  targetCandidateCount,
  targetCandidateIndex,
  hasFlippedAlternative,
  mustPlaceFreeArea,
  onSelectCard,
  onStartCardDrag,
  onCycleTargetCandidate,
  onRotateStep,
  onToggleFlip,
  onConfirmPreview,
  onCancelPreview,
}: HandControlsProps) {
  const pendingDragCleanupRef = useRef<(() => void) | null>(null);
  const prevDeckCountRef = useRef(deckCount);
  const prevHandIdsRef = useRef<Set<string>>(new Set(hand.map((c) => c.id)));
  const closedDeckBtnRef = useRef<HTMLButtonElement | null>(null);
  const openCardRefsMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const flightCardMapRef = useRef<Map<string, string>>(new Map());
  const rafRef = useRef<number | null>(null);
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pendingDrawCardId, setPendingDrawCardId] = useState<string | null>(null);
  const [drawFlights, setDrawFlights] = useState<DrawFlipFlight[]>([]);
  const [hiddenCardIds, setHiddenCardIds] = useState<Set<string>>(() => new Set());
  const [deckNudging, setDeckNudging] = useState(false);

  useEffect(() => {
    return () => {
      pendingDragCleanupRef.current?.();
      pendingDragCleanupRef.current = null;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
    };
  }, []);

  const handleFlightComplete = useCallback((flightId: string) => {
    setDrawFlights((cur) => cur.filter((f) => f.id !== flightId));
    const cardId = flightCardMapRef.current.get(flightId);
    if (cardId) {
      flightCardMapRef.current.delete(flightId);
      setHiddenCardIds((cur) => {
        if (!cur.has(cardId)) return cur;
        const next = new Set(cur);
        next.delete(cardId);
        return next;
      });
    }
  }, []);

  useEffect(() => {
    if (!isPlaying || deckCount === 0) {
      flightCardMapRef.current.clear();
      setDrawFlights([]);
      setHiddenCardIds(new Set());
    }
  }, [isPlaying, deckCount]);

  // Deteksi kartu pengganti baru saat pemain baru saja memasang 1 kartu agar terasa diambil dari tumpukan tertutup
  useEffect(() => {
    const prevCount = prevDeckCountRef.current;
    const prevIds = prevHandIdsRef.current;
    prevDeckCountRef.current = deckCount;
    prevHandIdsRef.current = new Set(hand.map((c) => c.id));

    if (!isPlaying || deckCount > prevCount || hand.length <= 1) {
      setPendingDrawCardId(null);
      return;
    }

    if (deckCount < prevCount) {
      const newlyArrived = hand.find((c) => !prevIds.has(c.id)) ?? null;
      if (newlyArrived) {
        setPendingDrawCardId(newlyArrived.id);
        const otherOpen = hand.find((c) => c.id !== newlyArrived.id);
        if (otherOpen) {
          onSelectCard(otherOpen.id);
        }
        return;
      }
    }

    if (pendingDrawCardId && !hand.some((c) => c.id === pendingDrawCardId)) {
      setPendingDrawCardId(null);
    }
  }, [deckCount, hand, isPlaying, onSelectCard, pendingDrawCardId]);

  const handleCardPointerDown = (
    card: DeckCard,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!isPlaying || !isMyTurn) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pendingDragCleanupRef.current?.();
    pendingDragCleanupRef.current = null;

    const pointerId = e.pointerId;
    const pointerType = e.pointerType;
    const startX = e.clientX;
    const startY = e.clientY;
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (pendingDragCleanupRef.current === cleanup) {
        pendingDragCleanupRef.current = null;
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || settled) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.hypot(dx, dy) > 6) {
        settled = true;
        cleanup();
        onStartCardDrag(card, pointerId, pointerType, ev.clientX, ev.clientY);
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || settled) return;
      settled = true;
      cleanup();
      onSelectCard(card.id);
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || settled) return;
      settled = true;
      cleanup();
    };

    pendingDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const handleClosedDeckTap = () => {
    unlockGameAudio();
    playGameCues(['paper']);

    if (pendingDrawCardId && hand.some((c) => c.id === pendingDrawCardId)) {
      const drawnId = pendingDrawCardId;
      const drawnCard = hand.find((c) => c.id === drawnId);
      const originRect = closedDeckBtnRef.current?.getBoundingClientRect();

      if (drawnCard && originRect) {
        setHiddenCardIds((cur) => new Set([...cur, drawnId]));
        setPendingDrawCardId(null);
        onSelectCard(drawnId);

        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const targetRect = openCardRefsMap.current
            .get(drawnId)
            ?.getBoundingClientRect();
          const fromX = originRect.left + originRect.width / 2;
          const fromY = originRect.top + originRect.height / 2;
          const toX = targetRect
            ? targetRect.left + targetRect.width / 2
            : fromX - 88;
          const toY = targetRect
            ? targetRect.top + targetRect.height / 2
            : fromY;
          const fid = `tacta-draw-${drawnId}-${Date.now()}`;
          flightCardMapRef.current.set(fid, drawnId);

          const tactaBackFace = (
            <svg
              viewBox={`-6 -6 ${CARD_WIDTH + 14} ${CARD_HEIGHT + 12}`}
              className="w-[64px] h-[90px] sm:w-[74px] sm:h-[104px] block drop-shadow-xl"
              aria-hidden="true"
            >
              <rect
                x={0}
                y={0}
                width={CARD_WIDTH}
                height={CARD_HEIGHT}
                rx={7}
                ry={7}
                fill="#1E293B"
                stroke={meta.stroke}
                strokeWidth={2}
              />
              <rect
                x={8}
                y={8}
                width={CARD_WIDTH - 16}
                height={CARD_HEIGHT - 16}
                rx={5}
                ry={5}
                fill="none"
                stroke={meta.stroke}
                strokeWidth={1.2}
                strokeOpacity={0.45}
                strokeDasharray="4 3"
              />
              <polygon
                points="50,36 74,70 50,104 26,70"
                fill={meta.fill}
                stroke={meta.stroke}
                strokeWidth={1.5}
                strokeOpacity={0.75}
              />
            </svg>
          );

          const tactaFrontFace = (
            <svg
              viewBox={`-4 -4 ${CARD_WIDTH + 8} ${CARD_HEIGHT + 8}`}
              className="w-[64px] h-[90px] sm:w-[74px] sm:h-[104px] block drop-shadow-xl"
              aria-hidden="true"
            >
              <CardSvgContent
                templateId={drawnCard.templateId}
                color={myColor}
                flipped={false}
                isLastPlaced
              />
            </svg>
          );

          setDrawFlights((cur) => [
            ...cur.slice(-3),
            {
              id: fid,
              fromX,
              fromY,
              toX,
              toY,
              arcLift: 38,
              curveX: -18,
              fromScale: 0.96,
              toScale: 1,
              fromRot: 4,
              toRot: 0,
              durationMs: 620,
              shadowClassName:
                'w-[64px] h-[90px] sm:w-[74px] sm:h-[104px] rounded-xl',
              backFace: tactaBackFace,
              frontFace: tactaFrontFace,
            },
          ]);
        });
      } else {
        setPendingDrawCardId(null);
        onSelectCard(drawnId);
      }
      return;
    }

    setDeckNudging(false);
    requestAnimationFrame(() => setDeckNudging(true));
    if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
    nudgeTimerRef.current = setTimeout(() => setDeckNudging(false), 220);
  };

  const meta = TACTA_COLOR_META[myColor];
  const visibleHand = pendingDrawCardId
    ? hand.filter((c) => c.id !== pendingDrawCardId)
    : hand;
  const effectiveOpenHand = visibleHand.length > 0 ? visibleHand : hand;
  const hasPendingDraw =
    Boolean(pendingDrawCardId) &&
    hand.some((c) => c.id === pendingDrawCardId) &&
    effectiveOpenHand.length < hand.length;
  const hiddenDisplayCount = Math.max(0, deckCount - effectiveOpenHand.length);

  const showFloatingBar =
    isPlaying && isMyTurn && (hasPreview || targetCandidateCount > 0 || mustPlaceFreeArea);
  const totalOpen = effectiveOpenHand.length;
  const mid = (totalOpen - 1) / 2;

  return (
    <footer
      style={
        isMyTurn && isPlaying
          ? { borderTopColor: meta.stroke, borderTopWidth: 2 }
          : undefined
      }
      className="relative z-20 shrink-0 overflow-visible bg-white border-t border-slate-200 px-2.5 pt-2 pb-[calc(0.65rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)]"
    >
      {/* Bar aksi mengambang di atas dock agar tinggi area kartu tetap stabil dan papan tidak mengecil */}
      {showFloatingBar && (
        <div className="pointer-events-none absolute bottom-full left-2 right-2 mb-1.5 z-30 flex items-center justify-center">
          <div className="pointer-events-auto inline-flex items-center justify-center flex-wrap gap-1.5 max-w-full rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 px-2.5 py-1.5 shadow-md">
            {targetCandidateCount > 0 ? (
              <>
                <button
                  type="button"
                  disabled={targetCandidateCount <= 1}
                  onClick={onCycleTargetCandidate}
                  title="Ganti posisi/rotasi opsi snap (R)"
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-[#183B56] text-xs font-bold whitespace-nowrap"
                >
                  Opsi ({targetCandidateIndex + 1}/{targetCandidateCount})
                </button>
                <button
                  type="button"
                  disabled={!hasFlippedAlternative}
                  onClick={onToggleFlip}
                  title="Balik kartu horizontal (F)"
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-[#183B56] text-xs font-bold whitespace-nowrap"
                >
                  Balik
                </button>
                <button
                  type="button"
                  onClick={onConfirmPreview}
                  className="min-h-[32px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold whitespace-nowrap"
                >
                  Pasang
                </button>
                <button
                  type="button"
                  onClick={onCancelPreview}
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap"
                >
                  Batal
                </button>
              </>
            ) : (
              <>
                {mustPlaceFreeArea && (
                  <span className="text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                    Taruh di Area Kosong
                  </span>
                )}
                {hasPreview && (
                  <>
                    <button
                      type="button"
                      disabled={!canConfirmPreview}
                      onClick={onConfirmPreview}
                      className="min-h-[32px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-extrabold whitespace-nowrap"
                    >
                      {mustPlaceFreeArea ? 'Pasang di Area Kosong' : 'Pasang'}
                    </button>
                    <button
                      type="button"
                      onClick={onCancelPreview}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap"
                    >
                      Batal
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto">
        {/* Baris 1 ala Sequence: Sisa kartu di kiri, giliran di tengah, putar/balik di kanan */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 min-h-[30px]">
          <div className="justify-self-start">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-[#183B56] tabular-nums">
              {deckCount} kartu
            </span>
          </div>

          <div className="justify-self-center min-w-0 max-w-full">
            {!isPlaying ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold">
                Permainan Selesai
              </span>
            ) : isMyTurn ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#183B56] text-white text-[11px] sm:text-xs font-extrabold uppercase tracking-wide shadow-xs"
              >
                <span className={`w-2 h-2 rounded-full animate-pulse ${meta.dotClass} ring-1 ring-white/80`} />
                GILIRAN ANDA
              </span>
            ) : (
              <span
                role="status"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#183B56] text-[11px] sm:text-xs font-bold max-w-[160px] sm:max-w-none truncate"
              >
                {activePlayerName ? `Giliran ${activePlayerName}` : 'Menunggu giliran...'}
              </span>
            )}
          </div>

          <div className="justify-self-end flex items-center gap-1">
            {isPlaying && isMyTurn && targetCandidateCount === 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onRotateStep(-45)}
                  title="Putar kiri 45° (Q)"
                  aria-label="Putar kiri 45 derajat"
                  className="h-7 px-2 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#183B56] text-xs font-bold"
                >
                  ↺
                </button>
                <button
                  type="button"
                  onClick={() => onRotateStep(45)}
                  title={`Putar kanan 45° (R) — ${rotationDeg}°`}
                  aria-label="Putar kanan 45 derajat"
                  className="h-7 px-2 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#183B56] text-xs font-bold"
                >
                  ↻
                </button>
                <button
                  type="button"
                  onClick={onToggleFlip}
                  title="Balik kartu (F)"
                  aria-label="Balik kartu"
                  className={[
                    'h-7 px-2 rounded-md border text-[11px] font-bold transition-colors',
                    flipped
                      ? 'bg-[#183B56] border-[#183B56] text-white'
                      : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-[#183B56]',
                  ].join(' ')}
                >
                  Balik
                </button>
              </>
            )}
          </div>
        </div>

        {/* Kipas kartu terbuka + tumpukan kartu tertutup interaktif di sebelahnya */}
        <div className="relative flex min-h-[110px] sm:min-h-[124px] items-end justify-center gap-3.5 sm:gap-5 pt-3 pb-1 overflow-visible">
          {deckCount === 0 ? (
            <p className="text-xs text-slate-400 py-6">Tidak ada kartu tersisa.</p>
          ) : (
            <>
              <div className="flex items-end justify-center gap-2 sm:gap-4 touch-none select-none overflow-visible">
                {effectiveOpenHand.map((card, index) => {
                  const isSelected = selectedCardId === card.id;
                  const isDragging = draggingCardId === card.id;
                  const isHiddenForFlip = hiddenCardIds.has(card.id);
                  const tpl = getCardTemplate(card.templateId);
                  const offset = index - mid;
                  const baseAngle = offset * 5.5;
                  const arcY = offset * offset * 2.5;
                  const outerLabel =
                    effectiveOpenHand.length === 1
                      ? 'Kartu Terbuka'
                      : index === 0
                        ? 'Atas'
                        : 'Bawah';

                  return (
                    <button
                      key={card.id}
                      ref={(el) => {
                        if (el) openCardRefsMap.current.set(card.id, el);
                        else openCardRefsMap.current.delete(card.id);
                      }}
                      type="button"
                      aria-label={`${outerLabel}: ${tpl.name} (${tpl.value} titik)`}
                      title={`${outerLabel}: ${tpl.name} (${tpl.value} titik)`}
                      onPointerDown={(e) => handleCardPointerDown(card, e)}
                      onClick={(e) => {
                        if (e.detail === 0 && isPlaying) onSelectCard(card.id);
                      }}
                      style={{
                        transform: isSelected
                          ? 'translateY(-13px) rotate(0deg) scale(1.07)'
                          : `translateY(${arcY.toFixed(1)}px) rotate(${baseAngle.toFixed(1)}deg)`,
                        zIndex: isSelected ? 30 : index + 1,
                      }}
                      className={[
                        'touch-none select-none relative rounded-xl p-0.5 transition-all duration-200 ease-out origin-[50%_85%] focus-visible:outline-2 focus-visible:outline-[#183B56]',
                        isMyTurn && isPlaying
                          ? 'cursor-grab active:cursor-grabbing'
                          : 'cursor-pointer',
                        isSelected
                          ? 'drop-shadow-[0_8px_16px_rgba(24,59,86,0.28)]'
                          : 'hover:brightness-[1.03]',
                        isHiddenForFlip
                          ? 'opacity-0 pointer-events-none'
                          : isDragging
                            ? 'opacity-25'
                            : 'opacity-100',
                      ].join(' ')}
                    >
                      <svg
                        viewBox={`-4 -4 ${CARD_WIDTH + 8} ${CARD_HEIGHT + 8}`}
                        className="w-[64px] h-[90px] sm:w-[74px] sm:h-[104px] block pointer-events-none"
                        aria-hidden="true"
                      >
                        <CardSvgContent
                          templateId={card.templateId}
                          color={myColor}
                          flipped={isSelected ? flipped : false}
                          isLastPlaced={isSelected}
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>

              {/* Tumpukan kartu tertutup di sebelah kanan: ketuk untuk ambil/buka kartu berikutnya */}
              {hiddenDisplayCount > 0 && (
                <div className="flex items-end pl-2 sm:pl-3 border-l border-slate-200/80">
                  <button
                    ref={closedDeckBtnRef}
                    type="button"
                    onClick={handleClosedDeckTap}
                    aria-label={
                      hasPendingDraw
                        ? `Ambil kartu baru dari tumpukan tertutup (${hiddenDisplayCount} tersisa)`
                        : `Tumpukan kartu tertutup (${hiddenDisplayCount} kartu)`
                    }
                    title={
                      hasPendingDraw
                        ? 'Ketuk untuk mengambil kartu baru'
                        : `Tumpukan tertutup (${hiddenDisplayCount} kartu)`
                    }
                    className={[
                      'relative rounded-xl p-0.5 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#183B56]',
                      hasPendingDraw
                        ? '-translate-y-1.5 drop-shadow-[0_6px_14px_rgba(16,185,129,0.34)]'
                        : 'hover:-translate-y-0.5 opacity-95',
                      deckNudging ? 'tacta-deck-nudge' : '',
                    ].join(' ')}
                  >
                    <svg
                      viewBox={`-6 -6 ${CARD_WIDTH + 14} ${CARD_HEIGHT + 12}`}
                      className="w-[64px] h-[90px] sm:w-[74px] sm:h-[104px] block pointer-events-none"
                      aria-hidden="true"
                    >
                      {/* Lapisan kartu di bawah tumpukan */}
                      {hiddenDisplayCount >= 3 && (
                        <rect
                          x={5}
                          y={-4}
                          width={CARD_WIDTH}
                          height={CARD_HEIGHT}
                          rx={7}
                          ry={7}
                          fill="#0F172A"
                          stroke={meta.stroke}
                          strokeWidth={1.3}
                          strokeOpacity={0.45}
                        />
                      )}
                      {hiddenDisplayCount >= 2 && (
                        <rect
                          x={2.5}
                          y={-2}
                          width={CARD_WIDTH}
                          height={CARD_HEIGHT}
                          rx={7}
                          ry={7}
                          fill="#1E293B"
                          stroke={meta.stroke}
                          strokeWidth={1.5}
                          strokeOpacity={0.7}
                        />
                      )}

                      {/* Kartu tertutup teratas */}
                      <rect
                        x={0}
                        y={0}
                        width={CARD_WIDTH}
                        height={CARD_HEIGHT}
                        rx={7}
                        ry={7}
                        fill="#1E293B"
                        stroke={hasPendingDraw ? '#10B981' : meta.stroke}
                        strokeWidth={hasPendingDraw ? 2.8 : 2}
                      />
                      <rect
                        x={8}
                        y={8}
                        width={CARD_WIDTH - 16}
                        height={CARD_HEIGHT - 16}
                        rx={5}
                        ry={5}
                        fill="none"
                        stroke={meta.stroke}
                        strokeWidth={1.2}
                        strokeOpacity={0.45}
                        strokeDasharray="4 3"
                      />
                      <polygon
                        points="50,36 74,70 50,104 26,70"
                        fill={meta.fill}
                        stroke={meta.stroke}
                        strokeWidth={1.5}
                        strokeOpacity={0.75}
                      />
                      <circle
                        cx={50}
                        cy={70}
                        r={15}
                        fill="#0F172A"
                        stroke={hasPendingDraw ? '#10B981' : meta.stroke}
                        strokeWidth={1.6}
                      />
                      <text
                        x={50}
                        y={74.5}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="800"
                        fill="#FFFFFF"
                      >
                        {hiddenDisplayCount}
                      </text>
                    </svg>

                    {hasPendingDraw && (
                      <span className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-extrabold tracking-wide shadow-sm whitespace-nowrap animate-pulse">
                        Ambil
                      </span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <DrawFlipOverlay flights={drawFlights} onComplete={handleFlightComplete} />
    </footer>
  );
}
