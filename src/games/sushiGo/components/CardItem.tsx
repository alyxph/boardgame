import { CARD_INFO, isNigiri, makiIcons, type PlayedCard, type SushiCard } from '../types';

interface CardItemProps {
  card: SushiCard | PlayedCard;
  selected?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}

function SushiIcon({ card }: { card: SushiCard | PlayedCard }) {
  const type = card.type;
  if (type.startsWith('maki')) {
    return (
      <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true">
        {Array.from({ length: makiIcons(type) }, (_, index) => (
          <g key={index} transform={`translate(${6 + index * 18} 10)`}>
            <circle cx="10" cy="14" r="10" fill="#1F2937" />
            <circle cx="10" cy="14" r="7" fill="#F8FAFC" />
            <circle cx="10" cy="14" r="3" fill="#DB2777" />
          </g>
        ))}
      </svg>
    );
  }
  if (isNigiri(type)) {
    const fish = type === 'nigiriEgg' ? '#FACC15' : type === 'nigiriSalmon' ? '#FB7185' : '#94A3B8';
    return (
      <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true">
        <rect x="15" y="22" width="34" height="18" rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
        <path d="M12 24c4-15 36-18 42-5-5 12-37 16-42 5Z" fill={fish} />
        <path d="M21 14l6 15M35 11l6 15" stroke="#fff" strokeWidth="2" opacity=".6" />
      </svg>
    );
  }
  if (type === 'tempura') {
    return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="M13 37c7-2 9-11 10-20 1-7 10-9 13-2 4 10 8 16 16 20-12 7-27 8-39 2Z" fill="#F59E0B"/><path d="M17 34c12 1 23-3 31-9" stroke="#FDE68A" strokeWidth="3"/></svg>;
  }
  if (type === 'sashimi') {
    return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="M10 32 24 12h30L40 34H10Z" fill="#F87171"/><path d="m23 29 11-17M34 32l11-19" stroke="#FEE2E2" strokeWidth="3"/></svg>;
  }
  if (type === 'dumpling') {
    return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="M11 34c3-18 13-24 21-24s19 8 22 24c-10 7-33 7-43 0Z" fill="#C4B5FD"/><path d="M24 14c1 7 1 13 0 20M34 11c-1 8 0 15 3 23M44 17c-1 6 1 11 5 16" stroke="#8B5CF6" strokeWidth="2"/></svg>;
  }
  if (type === 'pudding') {
    return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="M17 12h30l6 26H11l6-26Z" fill="#FDE68A"/><ellipse cx="32" cy="13" rx="15" ry="6" fill="#A16207"/><circle cx="32" cy="10" r="3" fill="#EF4444"/></svg>;
  }
  if (type === 'wasabi') {
    return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="M13 37c2-14 8-26 19-26s18 12 20 26c-9 5-30 5-39 0Z" fill="#4ADE80"/><path d="M20 31c6-7 17-8 25-1" stroke="#15803D" strokeWidth="3"/></svg>;
  }
  return <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><path d="m18 8 8 32M38 8l8 32" stroke="#2563EB" strokeWidth="5" strokeLinecap="round"/><path d="m16 11 23-5M25 42l23-5" stroke="#93C5FD" strokeWidth="2"/></svg>;
}

export function CardItem({ card, selected = false, compact = false, disabled, onClick }: CardItemProps) {
  const info = CARD_INFO[card.type];
  const attached = 'wasabiAttached' in card && card.wasabiAttached;
  const className = [
    'relative border-2 rounded-xl overflow-hidden text-left transition-colors shrink-0',
    compact ? 'w-[86px] min-h-[112px]' : 'w-[118px] min-h-[158px]',
    selected ? 'border-[#78394c] bg-rose-50 ring-2 ring-[#78394c]/20' : 'border-slate-200 bg-white',
    onClick && !disabled ? 'hover:border-slate-400' : '',
    disabled ? 'opacity-60' : '',
  ].join(' ');
  const content = (
    <>
      <span className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: info.color }} />
      <div className={compact ? 'px-2 pt-3 pb-2' : 'px-2.5 pt-4 pb-2.5'}>
        <p className={`${compact ? 'text-xs' : 'text-sm'} min-h-7 font-extrabold leading-tight text-[#633945]`}>{info.name}</p>
        <div className="flex justify-center py-1"><SushiIcon card={card} /></div>
        <p className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-semibold text-slate-600 leading-tight`}>{attached ? `${info.shortRule} · Wasabi x3` : info.shortRule}</p>
      </div>
      {selected && <span className="absolute right-1.5 top-2 rounded-full bg-[#183B56] px-1.5 py-0.5 text-[10px] font-bold text-white">Dipilih</span>}
    </>
  );
  return onClick ? <button type="button" className={className} aria-pressed={selected} disabled={disabled} onClick={onClick}>{content}</button> : <div className={className}>{content}</div>;
}
