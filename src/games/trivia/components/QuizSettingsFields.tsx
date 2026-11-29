import { TRIVIA_CATEGORIES, TRIVIA_CATEGORY_META } from '../questions';
import type { TriviaCategory } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface QuizSettingsFieldsProps {
  selectedCategories: readonly TriviaCategory[];
  durationSec: 10 | 15 | 20;
  totalRounds: 10 | 15 | 20;
  onSelectAllCategories: () => void;
  onSelectCategory: (category: TriviaCategory) => void;
  onDurationSecChange: (sec: 10 | 15 | 20) => void;
  onTotalRoundsChange: (rounds: 10 | 15 | 20) => void;
  columnsClass?: string;
}

export function QuizSettingsFields({
  selectedCategories,
  durationSec,
  totalRounds,
  onSelectAllCategories,
  onSelectCategory,
  onDurationSecChange,
  onTotalRoundsChange,
  columnsClass = 'grid-cols-2',
}: QuizSettingsFieldsProps) {
  const isRandomMode =
    selectedCategories.length === 0 ||
    selectedCategories.length === TRIVIA_CATEGORIES.length;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <span className="block text-xs font-bold text-[#182621]">
          Kategori Soal
        </span>

        <div className={`grid gap-1.5 ${columnsClass}`}>
          <button
            type="button"
            aria-pressed={isRandomMode}
            onClick={onSelectAllCategories}
            className={[
              'min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-colors',
              isRandomMode
                ? 'border-[#3d6b57] bg-[#e6f1e8] text-[#193e30] ring-1 ring-[#3d6b57]'
                : 'border-[#dfdfd5] bg-[#faf9f4] text-[#53635a] hover:bg-[#f1f4ee]',
            ].join(' ')}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 bg-[#214a3f] text-white">
                <CategoryIcon category="all" color="#FFFFFF" className="w-3.5 h-3.5" />
              </span>
              <span className="leading-tight">Acak Semua</span>
            </span>
            {isRandomMode && <span className="text-[11px] font-extrabold shrink-0">✓</span>}
          </button>

          {TRIVIA_CATEGORIES.map((cat) => {
            const meta = TRIVIA_CATEGORY_META[cat];
            const active = !isRandomMode && selectedCategories.includes(cat);
            const chipLabel =
              cat === 'science'
                ? 'Sains & Umum'
                : cat === 'history'
                  ? 'Sejarah RI'
                  : meta.label;

            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectCategory(cat)}
                className={[
                  'min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-colors',
                  active
                    ? 'border-[#3d6b57] bg-[#e6f1e8] text-[#193e30] ring-1 ring-[#3d6b57]'
                    : 'border-[#dfdfd5] bg-[#faf9f4] text-[#53635a] hover:bg-[#f1f4ee]',
                ].join(' ')}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    <CategoryIcon category={cat} color="#FFFFFF" className="w-3.5 h-3.5" />
                  </span>
                  <span className="leading-tight">{chipLabel}</span>
                </span>
                {active && <span className="text-[11px] font-extrabold shrink-0">✓</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="block text-xs font-bold text-[#182621] mb-1.5">
            Waktu per Soal
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {([10, 15, 20] as const).map((sec) => {
              const active = durationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onDurationSecChange(sec)}
                  className={[
                    'min-h-[38px] rounded-xl text-xs font-bold border transition-colors',
                    active
                      ? 'border-[#3d6b57] bg-[#e6f1e8] text-[#193e30] ring-1 ring-[#3d6b57]'
                      : 'border-[#dfdfd5] bg-[#faf9f4] text-[#53635a] hover:bg-[#f1f4ee]',
                  ].join(' ')}
                >
                  {sec} dtk
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-[#182621] mb-1.5">
            Jumlah Soal
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {([10, 15, 20] as const).map((cnt) => {
              const active = totalRounds === cnt;
              return (
                <button
                  key={cnt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onTotalRoundsChange(cnt)}
                  className={[
                    'min-h-[38px] rounded-xl text-xs font-bold border transition-colors',
                    active
                      ? 'border-[#3d6b57] bg-[#e6f1e8] text-[#193e30] ring-1 ring-[#3d6b57]'
                      : 'border-[#dfdfd5] bg-[#faf9f4] text-[#53635a] hover:bg-[#f1f4ee]',
                  ].join(' ')}
                >
                  {cnt}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
