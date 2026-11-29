import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { gameGuides } from '../games/gameGuides';
import type { SelectedGame } from './HomeScreen';

const GameGuideContext = createContext<{
  open: (atStart?: boolean) => void;
  close: () => void;
} | null>(null);

export function GameGuideProvider({ game, children }: { game: SelectedGame; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [openedAtStart, setOpenedAtStart] = useState(false);
  const titleId = useId();
  const guide = gameGuides[game];
  const controls = useRef({
    open(atStart = false) {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;

      setOpenedAtStart(atStart);
      dialog.showModal();
      if (contentRef.current) contentRef.current.scrollTop = 0;
    },
    close() {
      dialogRef.current?.close();
    },
  });

  return (
    <GameGuideContext.Provider value={controls.current}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl bg-white text-[#183B56] shadow-2xl backdrop:bg-slate-950/60"
      >
        <div className="flex max-h-[min(85dvh,42rem)] flex-col">
          <header className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <h2 id={titleId} className="text-xl font-extrabold">Panduan {guide.name}</h2>
          </header>
          <div ref={contentRef} tabIndex={0} className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 text-base leading-relaxed text-slate-700 sm:px-6">
            <p className="rounded-xl bg-slate-100 p-3">{guide.objective}</p>
            {guide.sections.map(({ title, items, ordered }) => {
              const List = ordered ? 'ol' : 'ul';
              return (
                <section key={title} className="mt-5">
                  <h3 className="font-bold text-[#183B56]">{title}</h3>
                  <List className={`mt-2 space-y-2 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>
                    {items.map(({ label, text }) => (
                      <li key={label}><strong>{label}</strong> {text}</li>
                    ))}
                  </List>
                </section>
              );
            })}
          </div>
          <form method="dialog" className="flex shrink-0 justify-end border-t border-slate-200 px-5 py-3 sm:px-6">
            <button type="submit" className="min-h-11 rounded-lg bg-[#183B56] px-4 text-sm font-bold text-white hover:bg-[#122D42]">
              {openedAtStart ? 'Lanjut Bermain' : 'Tutup Panduan'}
            </button>
          </form>
        </div>
      </dialog>
    </GameGuideContext.Provider>
  );
}

export function useGameGuideOnStart(isPlaying: boolean) {
  const guide = useContext(GameGuideContext);
  useEffect(() => {
    if (!isPlaying || !guide) return;
    guide.open(true);
    return guide.close;
  }, [isPlaying, guide]);
}

export function GameGuideButton({ inInfo = false, className = '', icon }: { inInfo?: boolean; className?: string; icon?: ReactNode }) {
  const guide = useContext(GameGuideContext);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={inInfo ? undefined : 'Info: Panduan Bermain'}
      title={icon ? 'Panduan bermain' : undefined}
      onClick={() => guide?.open()}
      className={icon ? className : inInfo
        ? `rounded-lg bg-blue-50 px-3 py-2 text-sm font-bold text-[#183B56] hover:bg-blue-100 ${className}`
        : `shrink-0 rounded bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25 ${className}`}
    >
      {icon ?? (inInfo ? 'Panduan Bermain' : 'Info')}
    </button>
  );
}
