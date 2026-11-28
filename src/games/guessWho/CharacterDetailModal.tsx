import { CardArt } from './CardArt';
import { GW_THEME_META, getThemeTraitBadges } from './themes';
import type { GWBoardItem } from './types';

interface CharacterDetailModalProps {
  item: GWBoardItem;
  subtitle?: string;
  actionLabel?: string;
  actionVariant?: 'primary' | 'amber' | 'danger';
  onAction?: () => void;
  onClose: () => void;
}

const ACTION_BTN_STYLE: Record<'primary' | 'amber' | 'danger', string> = {
  primary: 'bg-[#1D74F5] hover:bg-[#155CC9] text-white',
  amber: 'bg-amber-500 hover:bg-amber-600 text-white',
  danger: 'bg-[#DC2626] hover:bg-[#B91C1C] text-white',
};

export function CharacterDetailModal({
  item,
  subtitle = 'Detail Kartu',
  actionLabel,
  actionVariant = 'primary',
  onAction,
  onClose,
}: CharacterDetailModalProps) {
  const badges = getThemeTraitBadges(item.theme, item.id);
  const traitTitle = GW_THEME_META[item.theme].traitTitle;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gw-detail-name"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#183B56] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              {subtitle}
            </p>
            <h2 id="gw-detail-name" className="text-lg font-extrabold leading-tight">
              {item.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold px-2.5 py-1 rounded bg-white/15 hover:bg-white/25"
          >
            Tutup
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="w-44 h-48 sm:w-52 sm:h-56 mx-auto rounded-xl border-2 border-amber-400 bg-slate-50 shadow-sm overflow-hidden p-1">
            <CardArt item={item} className="w-full h-full" />
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
              {traitTitle}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {badges.map((badge) => (
                <span
                  key={badge}
                  className="text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[#183B56]"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            {actionLabel && onAction && (
              <button
                type="button"
                onClick={onAction}
                className={`flex-1 min-h-[44px] rounded-xl text-sm font-bold px-4 transition-colors ${ACTION_BTN_STYLE[actionVariant]}`}
              >
                {actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`${
                actionLabel ? '' : 'flex-1'
              } min-h-[44px] rounded-xl border border-slate-300 hover:bg-slate-50 text-[#183B56] text-sm font-semibold px-4`}
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
