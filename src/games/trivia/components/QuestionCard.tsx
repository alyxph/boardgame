import { TRIVIA_CATEGORY_META } from '../questions';
import type { TriviaCategory } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface QuestionCardProps {
  category: TriviaCategory;
  prompt: string;
}

export function QuestionCard({ category, prompt }: QuestionCardProps) {
  const meta = TRIVIA_CATEGORY_META[category];

  return (
    <div className="pt-4">
      <div
        className="relative rounded-2xl border-2 border-white/90 px-5 py-7 sm:px-8 sm:py-10 shadow-[0_12px_28px_rgba(15,23,42,0.14)]"
        style={{ backgroundColor: meta.color }}
      >
        {/* Badge Kategori Mengambang di tepi atas tengah kartu */}
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white border border-slate-200 shadow-sm whitespace-nowrap">
          <CategoryIcon category={category} color={meta.color} className="w-4 h-4 shrink-0" />
          <span className="text-xs font-extrabold text-[#183B56] tracking-tight">
            {meta.label}
          </span>
        </div>

        <h2 className="text-center text-lg sm:text-2xl font-extrabold text-white leading-snug tracking-tight">
          {prompt}
        </h2>
      </div>
    </div>
  );
}
