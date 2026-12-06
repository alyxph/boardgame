import { UNO_COLORS, UNO_COLOR_META } from '../deck';
import type { UnoCard, UnoColor } from '../types';

interface WildColorModalProps {
  card: UnoCard | null;
  onSelectColor: (color: UnoColor) => void;
  onCancel: () => void;
}

export function WildColorModal({ card, onSelectColor, onCancel }: WildColorModalProps) {
  if (!card) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uno-wild-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200">
        <h2 id="uno-wild-title" className="text-lg font-extrabold text-slate-900">
          Pilih Warna Baru ({card.value === 'wild4' ? 'Wild +4' : 'Wild'})
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-600">
          Tentukan warna aktif berikutnya di atas meja.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          {UNO_COLORS.map((color) => {
            const meta = UNO_COLOR_META[color];
            return (
              <button
                key={color}
                type="button"
                onClick={() => onSelectColor(color)}
                style={{ backgroundColor: meta.bg, borderColor: meta.border }}
                className="min-h-14 rounded-xl border-2 font-extrabold text-white shadow-sm transition-transform hover:scale-[1.02] active:scale-95 cursor-pointer"
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-4 w-full min-h-11 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          Batal
        </button>
      </div>
    </div>
  );
}
