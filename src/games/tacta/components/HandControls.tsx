import { useEffect, useRef } from 'react';
import { CARD_HEIGHT, CARD_WIDTH, getCardTemplate } from '../cardTemplates';
import type { DeckCard, PlayerColor } from '../types';
import { CardSvgContent } from './CardSvgContent';

interface HandControlsProps {
  isMyTurn: boolean;
  isPlaying: boolean;
  myColor: PlayerColor;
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

  useEffect(() => {
    return () => {
      pendingDragCleanupRef.current?.();
      pendingDragCleanupRef.current = null;
    };
  }, []);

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

      if (pointerType === 'touch') {
        if (dy < -10 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          settled = true;
          cleanup();
          onStartCardDrag(card, pointerId, pointerType, ev.clientX, ev.clientY);
        } else if (Math.abs(dx) > 12 && Math.abs(dx) >= Math.abs(dy)) {
          settled = true;
          cleanup();
        }
      } else if (Math.hypot(dx, dy) > 6) {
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

  return (
    <footer className="shrink-0 bg-white border-t border-slate-200 px-3 pt-2 pb-[calc(0.6rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] z-20">
      <div className="max-w-6xl mx-auto space-y-1.5">
        {/* Strip kontrol ringkas */}
        <div className="min-h-[38px] flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-[#183B56] tabular-nums">
              Sisa {deckCount} kartu
            </span>
            {mustPlaceFreeArea && isPlaying && isMyTurn ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-[11px] font-bold text-amber-900 whitespace-nowrap">
                Taruh di Area Kosong — seret/ketuk ruang kosong tanpa menyentuh kartu lain
              </span>
            ) : (
              <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                {!isPlaying
                  ? 'Permainan selesai'
                  : isMyTurn
                    ? 'Pilih kartu Atas/Bawah lalu ketuk bentuk bercahaya atau seret'
                    : 'Menunggu giliran...'}
              </span>
            )}
          </div>

          {isPlaying && isMyTurn && (
            <div className="flex items-center gap-1.5 shrink-0">
              {targetCandidateCount > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={targetCandidateCount <= 1}
                    onClick={onCycleTargetCandidate}
                    title="Ganti posisi/rotasi opsi snap (R)"
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-[#183B56] text-xs font-bold whitespace-nowrap"
                  >
                    Opsi Lain (R) {targetCandidateIndex + 1}/{targetCandidateCount}
                  </button>
                  <button
                    type="button"
                    disabled={!hasFlippedAlternative}
                    onClick={onToggleFlip}
                    title="Balik kartu horizontal (F)"
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-[#183B56] text-xs font-bold whitespace-nowrap"
                  >
                    Balik (F)
                  </button>
                  <button
                    type="button"
                    onClick={onConfirmPreview}
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold whitespace-nowrap"
                  >
                    Pasang
                  </button>
                  <button
                    type="button"
                    onClick={onCancelPreview}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap"
                  >
                    Batal
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRotateStep(-45)}
                    title="Putar kiri 45° (Q)"
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#183B56] text-xs font-bold whitespace-nowrap"
                  >
                    ↺ -45°
                  </button>
                  <span className="text-[11px] font-mono font-bold text-[#183B56] w-9 text-center tabular-nums">
                    {rotationDeg}°
                  </span>
                  <button
                    type="button"
                    onClick={() => onRotateStep(45)}
                    title="Putar kanan 45° (R)"
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#183B56] text-xs font-bold whitespace-nowrap"
                  >
                    ↻ +45°
                  </button>
                  <button
                    type="button"
                    onClick={onToggleFlip}
                    title="Balik kartu horizontal (F)"
                    className={[
                      'min-h-[34px] px-2.5 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors',
                      flipped
                        ? 'bg-[#183B56] border-[#183B56] text-white'
                        : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-[#183B56]',
                    ].join(' ')}
                  >
                    Balik
                  </button>

                  {hasPreview && (
                    <>
                      <button
                        type="button"
                        disabled={!canConfirmPreview}
                        onClick={onConfirmPreview}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-extrabold whitespace-nowrap"
                      >
                        {mustPlaceFreeArea ? 'Pasang di Area Kosong' : 'Pasang'}
                      </button>
                      <button
                        type="button"
                        onClick={onCancelPreview}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap"
                      >
                        Batal
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Hanya 2 kartu terluar (Atas & Bawah) dari tumpukan tertutup */}
        {hand.length > 0 ? (
          <div className="flex items-center justify-center gap-4 pt-1 pb-0.5 px-1">
            {hand.map((card, index) => {
              const isSelected = selectedCardId === card.id;
              const isDragging = draggingCardId === card.id;
              const tpl = getCardTemplate(card.templateId);
              const outerLabel =
                hand.length === 1 ? 'Kartu Terakhir' : index === 0 ? 'Atas' : 'Bawah';

              return (
                <button
                  key={card.id}
                  type="button"
                  aria-label={`${outerLabel}: ${tpl.name} (${tpl.value} titik)`}
                  title={`${outerLabel}: ${tpl.name} (${tpl.value} titik)`}
                  onPointerDown={(e) => handleCardPointerDown(card, e)}
                  onClick={() => {
                    if (isPlaying) onSelectCard(card.id);
                  }}
                  className={[
                    'flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 transition-all focus-visible:outline-2 focus-visible:outline-[#183B56]',
                    isMyTurn && isPlaying
                      ? 'cursor-grab active:cursor-grabbing'
                      : 'cursor-pointer',
                    isSelected
                      ? 'border-[#183B56] bg-slate-100 ring-2 ring-[#183B56] shadow-sm'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100',
                    isDragging ? 'opacity-30' : 'opacity-100',
                  ].join(' ')}
                >
                  <svg
                    viewBox={`-4 -4 ${CARD_WIDTH + 8} ${CARD_HEIGHT + 8}`}
                    className="w-[52px] h-[73px] sm:w-[60px] sm:h-[84px] block pointer-events-none shrink-0"
                    aria-hidden="true"
                  >
                    <CardSvgContent
                      templateId={card.templateId}
                      color={myColor}
                      flipped={isSelected ? flipped : false}
                    />
                  </svg>
                  <div className="text-left pointer-events-none">
                    <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      {outerLabel}
                    </span>
                    <span className="block text-xs font-extrabold text-[#183B56]">
                      {tpl.value} titik
                    </span>
                    <span className="block text-[11px] font-medium text-slate-600">
                      {tpl.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-3 text-center text-xs font-semibold text-slate-500">
            Seluruh kartu Anda sudah dimainkan.
          </div>
        )}
      </div>
    </footer>
  );
}
