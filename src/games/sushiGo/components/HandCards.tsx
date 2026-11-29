import { CardItem } from './CardItem';
import type { SushiCard } from '../types';

interface HandCardsProps {
  cards: SushiCard[];
  selectedIds: string[];
  chopsticksMode: boolean;
  canUseChopsticks: boolean;
  locked: boolean;
  onToggleCard: (id: string) => void;
  onToggleChopsticks: () => void;
  onConfirm: () => void;
}

export function HandCards(props: HandCardsProps) {
  const needed = props.chopsticksMode ? 2 : 1;
  return (
    <section className="game-dock sushi-hand sticky bottom-0 z-20 border-t px-3 pt-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] sm:px-5">
      <div className="mx-auto max-w-6xl">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-[#183B56]">Kartu Tangan Anda</h2>
            <p className="text-sm text-slate-600">{props.locked ? 'Menunggu pilihan pemain lain.' : `${props.selectedIds.length}/${needed} kartu dipilih`}</p>
          </div>
          <div className="flex items-center gap-2">
            {props.canUseChopsticks && !props.locked && (
              <label className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-900">
                <input type="checkbox" checked={props.chopsticksMode} onChange={props.onToggleChopsticks} className="size-4 accent-blue-700" />
                Pakai Chopsticks
              </label>
            )}
            <button type="button" onClick={props.onConfirm} disabled={props.locked || props.selectedIds.length !== needed} className="min-h-11 rounded-lg bg-[#633945] px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">
              {props.locked ? 'Sudah Siap' : 'Konfirmasi Pilihan'}
            </button>
          </div>
        </div>
        <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
          {props.cards.map((card) => (
            <CardItem key={card.id} card={card} selected={props.selectedIds.includes(card.id)} disabled={props.locked} onClick={() => props.onToggleCard(card.id)} />
          ))}
        </div>
      </div>
    </section>
  );
}
