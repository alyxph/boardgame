import { UNO_COLOR_META } from '../deck';
import type { UnoCard, UnoColor } from '../types';

interface WildColorModalProps {
  card: UnoCard | null;
  onSelectColor: (color: UnoColor) => void;
  onCancel: () => void;
}

const WHEEL_QUADRANTS: ReadonlyArray<{
  color: UnoColor;
  cornerClass: string;
  labelAlignClass: string;
}> = [
  { color: 'red', cornerClass: 'rounded-tl-full', labelAlignClass: 'pt-4 pl-3' },
  { color: 'blue', cornerClass: 'rounded-tr-full', labelAlignClass: 'pt-4 pr-3' },
  { color: 'yellow', cornerClass: 'rounded-bl-full', labelAlignClass: 'pb-4 pl-3' },
  { color: 'green', cornerClass: 'rounded-br-full', labelAlignClass: 'pb-4 pr-3' },
];

export function WildColorModal({ card, onSelectColor, onCancel }: WildColorModalProps) {
  if (!card) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uno-wild-title"
    >
      <div className="card-flip-in w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 text-center">
        <h2 id="uno-wild-title" className="text-lg font-black text-slate-900">
          Pilih Warna Baru ({card.value === 'wild4' ? 'Wild +4' : 'Wild'})
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-600">
          Ketuk salah satu kuadran warna di roda di bawah.
        </p>

        {/* Roda 4-Kuadran Ikonik UNO */}
        <div className="relative mx-auto mt-5 w-52 h-52 sm:w-56 sm:h-56 rounded-full p-1.5 bg-slate-900 shadow-[0_12px_30px_rgba(15,23,42,0.35)]">
          <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-1.5 rounded-full overflow-hidden">
            {WHEEL_QUADRANTS.map(({ color, cornerClass, labelAlignClass }) => {
              const meta = UNO_COLOR_META[color];
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => onSelectColor(color)}
                  aria-label={meta.label}
                  style={{
                    backgroundColor: meta.bg,
                    borderColor: meta.border,
                  }}
                  className={`${cornerClass} ${labelAlignClass} relative flex items-center justify-center border-2 font-black text-sm sm:text-base text-white shadow-inner transition-transform duration-150 hover:scale-[1.04] hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer`}
                >
                  <span className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Emblem Wild di Tengah Roda */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-slate-950 border-[3px] border-white shadow-xl flex items-center justify-center"
          >
            <span className="font-black text-xs tracking-wider text-amber-300">
              {card.value === 'wild4' ? '+4' : 'WILD'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-5 w-full min-h-11 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          Batal
        </button>
      </div>
    </div>
  );
}
