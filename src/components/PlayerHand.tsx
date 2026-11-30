import {
  TEAM_LABELS,
  type BoardCell,
  type Card,
  type SequenceWinMode,
  type TeamColor,
} from '../types/game';
import { formatCardLabel, hasAnyLegalMove, isDeadCard } from '../game/rules';
import { isOneEyedJack, isTwoEyedJack } from '../game/deck';
import { CardView } from './CardView';
import { playGameCues, unlockGameAudio } from '../audio/gameAudio';

interface PlayerHandProps {
  board: BoardCell[][];
  hand: Card[];
  myTeam: TeamColor;
  isMyTurn: boolean;
  currentTurnPlayer: { name: string; team: TeamColor } | null;
  isFinished?: boolean;
  teamScores?: { team: TeamColor; count: number }[];
  targetSequences?: number;
  winMode?: SequenceWinMode;
  deckCount?: number;
  boardZoomed?: boolean;
  onToggleBoardZoom?: () => void;
  selectedCardId: string | null;
  hasExchangedDeadCardThisTurn: boolean;
  validTargetCount: number;
  onSelectCard: (cardId: string | null) => void;
  onExchangeDeadCard: (cardId: string) => void;
  onPassTurn: () => void;
}

const TEAM_ACCENT: Record<TeamColor, { dot: string; topBorder: string }> = {
  blue: { dot: 'bg-[#1E40AF]', topBorder: 'border-t-2 border-t-[#1E40AF]' },
  green: { dot: 'bg-[#16A34A]', topBorder: 'border-t-2 border-t-[#16A34A]' },
  red: { dot: 'bg-[#DC2626]', topBorder: 'border-t-2 border-t-[#DC2626]' },
};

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
  currentTurnPlayer,
  isFinished = false,
  teamScores,
  targetSequences = 2,
  winMode = 'target',
  deckCount = 1,
  boardZoomed = false,
  onToggleBoardZoom,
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
  const deckAllowsExchange = winMode !== 'exhaust' || deckCount > 0;

  const canExchangeDead =
    isMyTurn &&
    deckAllowsExchange &&
    !hasExchangedDeadCardThisTurn &&
    deadCardToExchange !== null;

  const hasLegal = hasAnyLegalMove(board, hand, myTeam);
  const canPass = isMyTurn && !hasLegal && !canExchangeDead;

  let helperText = 'Menunggu langkah...';
  if (isFinished) {
    helperText = 'Permainan berakhir.';
  } else if (selectedCard) {
    if (!isMyTurn) {
      helperText = 'Kartu terbuka — tunggu giliran Anda untuk memainkan.';
    } else if (selectedIsDead) {
      helperText = !deckAllowsExchange
        ? 'Dek sudah habis — Dead Card tidak bisa ditukar lagi.'
        : hasExchangedDeadCardThisTurn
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
      deckAllowsExchange && deadCards.length > 0 && !hasExchangedDeadCardThisTurn
        ? 'Ketuk kartu untuk memilih atau tukar Dead Card.'
        : '';
  }

  const showSecondaryRow = Boolean(selectedCard || helperText || canExchangeDead || canPass);

  const total = hand.length;
  const mid = (total - 1) / 2;
  const stepDeg = total >= 7 ? 5 : total === 6 ? 5.8 : total === 5 ? 6.5 : 7.5;
  const overlapClass = getFanOverlapClass(total);
  const sectionTopBorder =
    isMyTurn && !isFinished ? TEAM_ACCENT[myTeam].topBorder : 'border-t border-slate-200';

  return (
    <section
      aria-label="Kartu di tangan Anda"
      className={`game-dock relative z-20 shrink-0 overflow-visible ${sectionTopBorder} px-2.5 pt-2.5 pb-[calc(0.85rem+env(safe-area-inset-bottom))] lg:rounded-xl lg:border lg:p-4`}
    >
      {/* Info kartu terpilih & tombol aksi mengambang di HP agar tinggi panel kartu tetap stabil dan papan tidak mengecil */}
      {showSecondaryRow && (
        <div className="pointer-events-none absolute bottom-full left-2 right-2 mb-1.5 z-30 flex items-center justify-center lg:pointer-events-auto lg:static lg:mt-1.5 lg:mb-0">
          <div className="pointer-events-auto inline-flex items-center justify-center flex-wrap gap-1.5 max-w-full rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 px-2.5 py-1 shadow-md lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:p-0 lg:shadow-none">
            {selectedCard && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[11px] font-bold shrink-0">
                {formatCardLabel(selectedCard)}
                {isTwoEyedJack(selectedCard)
                  ? ' Wild'
                  : isOneEyedJack(selectedCard)
                    ? ' Cabut'
                    : ''}
              </span>
            )}

            {helperText && (
              <p className="text-[11px] sm:text-xs font-medium text-slate-700 text-center">
                {helperText}
              </p>
            )}

            {canExchangeDead && deadCardToExchange && (
              <button
                type="button"
                onClick={() => onExchangeDeadCard(deadCardToExchange.id)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] sm:text-xs font-semibold transition-colors"
              >
                Tukar Dead ({formatCardLabel(deadCardToExchange)})
              </button>
            )}

            {canPass && (
              <button
                type="button"
                onClick={onPassTurn}
                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-semibold transition-colors"
              >
                Lewati Giliran
              </button>
            )}
          </div>
        </div>
      )}

      {/* Baris 1: Skor di pinggir kiri, giliran di tengah, tombol perbesar di kanan */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 min-h-[28px]">
        <div className="flex items-center gap-1 justify-self-start lg:hidden">
          {teamScores?.map(({ team, count }) => (
            <span
              key={team}
              title={TEAM_LABELS[team]}
              className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-bold text-[#183B56] tabular-nums"
            >
              <span className={`w-2 h-2 rounded-full ${TEAM_ACCENT[team].dot}`} />
              {winMode === 'exhaust' ? count : `${count}/${targetSequences}`}
            </span>
          ))}
        </div>

        <div className="justify-self-center min-w-0 max-w-full">
          {isFinished ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold">
              Permainan Selesai
            </span>
          ) : isMyTurn ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#183B56] text-white text-[11px] sm:text-xs font-extrabold uppercase tracking-wide shadow-xs"
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${TEAM_ACCENT[myTeam].dot} ring-1 ring-white/80`}
              />
              GILIRAN ANDA
            </span>
          ) : currentTurnPlayer ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#183B56] text-[11px] sm:text-xs font-bold max-w-[160px] sm:max-w-none"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${TEAM_ACCENT[currentTurnPlayer.team].dot}`}
              />
              <span className="truncate">Giliran {currentTurnPlayer.name}</span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1 justify-self-end lg:hidden">
          {onToggleBoardZoom && (
            <button
              type="button"
              onClick={onToggleBoardZoom}
              aria-pressed={boardZoomed}
              className={[
                'px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors',
                boardZoomed
                  ? 'bg-[#183B56] text-white border-[#183B56]'
                  : 'bg-white text-[#183B56] border-slate-300',
              ].join(' ')}
            >
              {boardZoomed ? 'Normal' : 'Perbesar'}
            </button>
          )}
        </div>
      </div>

      {/* Kipas kartu melengkung seperti memegang kartu asli; kartu terpilih timbul tegak di depan */}
        <div className="relative flex min-h-[124px] items-end justify-center overflow-visible pb-3 pt-4 sm:min-h-[154px] sm:pb-5 sm:pt-5">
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
                  onClick={() => {
                    unlockGameAudio();
                    playGameCues(['paper']);
                    onSelectCard(selected ? null : card.id);
                  }}
                  className={[
                    'transition-all duration-200 ease-out origin-[50%_85%]',
                    index > 0 ? overlapClass : '',
                    !selected ? 'hover:brightness-[1.01]' : '',
                  ].join(' ')}
                  style={{
                    transform: selected
                        ? 'translateY(-20px) rotate(0deg) scale(1.13)'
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
