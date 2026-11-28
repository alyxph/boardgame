import type { BoardCell, Card, TeamColor } from '../types/game';
import { formatCardLabel, hasAnyLegalMove, isDeadCard } from '../game/rules';
import { isOneEyedJack, isTwoEyedJack } from '../game/deck';
import { CardView } from './CardView';

interface PlayerHandProps {
  board: BoardCell[][];
  hand: Card[];
  myTeam: TeamColor;
  isMyTurn: boolean;
  selectedCardId: string | null;
  hasExchangedDeadCardThisTurn: boolean;
  validTargetCount: number;
  onSelectCard: (cardId: string | null) => void;
  onExchangeDeadCard: (cardId: string) => void;
  onPassTurn: () => void;
}

function getFanOverlapClass(count: number): string {
  if (count >= 7) return '-ml-[34px] sm:-ml-[24px]';
  if (count === 6) return '-ml-[28px] sm:-ml-[20px]';
  if (count === 5) return '-ml-[22px] sm:-ml-[16px]';
  return '-ml-[12px] sm:-ml-[10px]';
}

export function PlayerHand({
  board,
  hand,
  myTeam,
  isMyTurn,
  selectedCardId,
  hasExchangedDeadCardThisTurn,
  validTargetCount,
  onSelectCard,
  onExchangeDeadCard,
  onPassTurn,
}: PlayerHandProps) {
  const selectedCard = hand.find((c) => c.id === selectedCardId) ?? null;
  const deadCards = hand.filter((c) => isDeadCard(board, c));
  const selectedIsDead = selectedCard ? isDeadCard(board, selectedCard) : false;
  const deadCardToExchange = selectedIsDead ? selectedCard : deadCards[0] ?? null;

  const canExchangeDead =
    isMyTurn && !hasExchangedDeadCardThisTurn && deadCardToExchange !== null;

  const hasLegal = hasAnyLegalMove(board, hand, myTeam);
  const canPass = isMyTurn && !hasLegal && !canExchangeDead;

  let helperText = 'Menunggu giliran pemain lain...';
  if (selectedCard) {
    if (!isMyTurn) {
      helperText = 'Kartu terbuka — tunggu giliran Anda untuk memainkan.';
    } else if (selectedIsDead) {
      helperText = hasExchangedDeadCardThisTurn
        ? 'Dead Card (jatah tukar giliran ini sudah dipakai).'
        : 'Kedua kotak terisi — klik Tukar Dead Card.';
    } else if (isTwoEyedJack(selectedCard)) {
      helperText = `Wild Jack: pilih 1 dari ${validTargetCount} kotak kosong.`;
    } else if (isOneEyedJack(selectedCard)) {
      helperText =
        validTargetCount > 0
          ? `Cabut 1 dari ${validTargetCount} chip lawan.`
          : 'Tidak ada chip lawan bebas untuk dicabut.';
    } else {
      helperText = `Ketuk kotak sorotan di papan (ketuk lagi untuk tutup).`;
    }
  } else if (isMyTurn) {
    helperText =
      deadCards.length > 0 && !hasExchangedDeadCardThisTurn
        ? 'Ketuk kartu untuk memilih atau tukar Dead Card.'
        : 'Ketuk kartu di kipas untuk melihat & memilih.';
  }

  const total = hand.length;
  const mid = (total - 1) / 2;
  const stepDeg = total >= 7 ? 5 : total === 6 ? 5.8 : total === 5 ? 6.5 : 7.5;
  const overlapClass = getFanOverlapClass(total);

  return (
    <section
      aria-label="Kartu di tangan Anda"
      className="relative z-20 shrink-0 overflow-visible bg-white border-t border-slate-200 px-2.5 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] lg:rounded-xl lg:border lg:p-4 lg:shadow-xs"
    >
      {/* Baris status ringkas & badge kartu terpilih */}
      <div className="flex items-center justify-between gap-2 min-h-[28px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {selectedCard ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#183B56] text-white text-[11px] font-bold shrink-0">
              {formatCardLabel(selectedCard)}
              {isTwoEyedJack(selectedCard)
                ? ' Wild'
                : isOneEyedJack(selectedCard)
                  ? ' Cabut'
                  : ''}
            </span>
          ) : (
            <h2 className="hidden lg:inline text-xs font-bold uppercase tracking-wide text-[#183B56] shrink-0">
              Kartu Anda ({hand.length})
            </h2>
          )}
          <p className="text-[11px] sm:text-xs text-slate-600 truncate">{helperText}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canExchangeDead && deadCardToExchange && (
            <button
              type="button"
              onClick={() => onExchangeDeadCard(deadCardToExchange.id)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] sm:text-xs font-semibold transition-colors"
            >
              Tukar Dead ({formatCardLabel(deadCardToExchange)})
            </button>
          )}

          {canPass && (
            <button
              type="button"
              onClick={onPassTurn}
              className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-semibold transition-colors"
            >
              Lewati Giliran
            </button>
          )}
        </div>
      </div>

      {/* Kipas kartu melengkung seperti memegang kartu asli; kartu terpilih timbul tegak di depan */}
      <div className="relative flex items-end justify-center pt-5 pb-2 overflow-visible min-h-[132px] sm:min-h-[154px]">
        {hand.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">Tidak ada kartu di tangan.</p>
        ) : (
          hand.map((card, index) => {
            const dead = isDeadCard(board, card);
            const selected = selectedCardId === card.id;
            const offset = index - mid;
            const angle = offset * stepDeg;
            const arcY = offset * offset * (total >= 6 ? 2.2 : 2.8);

            return (
              <CardView
                key={card.id}
                card={card}
                selected={selected}
                isDead={dead}
                onClick={() => onSelectCard(selected ? null : card.id)}
                className={[
                  'transition-all duration-200 ease-out origin-[50%_85%]',
                  index > 0 ? overlapClass : '',
                  !selected ? 'hover:brightness-[1.01]' : '',
                ].join(' ')}
                style={{
                  transform: selected
                    ? 'translateY(-34px) rotate(0deg) scale(1.16)'
                    : `translateY(${arcY.toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`,
                  zIndex: selected ? 40 : index + 1,
                }}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
