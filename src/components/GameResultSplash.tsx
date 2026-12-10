import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export interface GameResultSplashProps {
  eventKey: string;
  outcome: 'victory' | 'defeat' | 'draw' | 'round_over';
  headline?: string;
  sublabel: string;
  winnerName: string;
  badgeText?: string;
  children: ReactNode;
}

const VICTORY_CONFETTI: ReadonlyArray<{
  cx: string;
  cy: string;
  cr: string;
  cd: string;
  color: string;
  sizeClass: string;
}> = [
  { cx: '-155px', cy: '-135px', cr: '-140deg', cd: '90ms', color: '#FACC15', sizeClass: 'w-3 h-2' },
  { cx: '165px', cy: '-125px', cr: '155deg', cd: '110ms', color: '#F59E0B', sizeClass: 'w-2.5 h-3.5' },
  { cx: '-190px', cy: '-35px', cr: '-195deg', cd: '140ms', color: '#38BDF8', sizeClass: 'w-3.5 h-2' },
  { cx: '195px', cy: '-40px', cr: '180deg', cd: '130ms', color: '#F43F5E', sizeClass: 'w-2.5 h-2.5' },
  { cx: '-120px', cy: '-175px', cr: '125deg', cd: '160ms', color: '#22C55E', sizeClass: 'w-2.5 h-3' },
  { cx: '125px', cy: '-170px', cr: '-120deg', cd: '150ms', color: '#FDE047', sizeClass: 'w-3 h-2' },
  { cx: '-170px', cy: '75px', cr: '-210deg', cd: '180ms', color: '#FB7185', sizeClass: 'w-3 h-2.5' },
  { cx: '175px', cy: '80px', cr: '220deg', cd: '170ms', color: '#34D399', sizeClass: 'w-2.5 h-3' },
  { cx: '-85px', cy: '-195px', cr: '160deg', cd: '120ms', color: '#FEF08A', sizeClass: 'w-2 h-3' },
  { cx: '88px', cy: '-190px', cr: '-165deg', cd: '135ms', color: '#60A5FA', sizeClass: 'w-3 h-2' },
  { cx: '-215px', cy: '15px', cr: '-240deg', cd: '200ms', color: '#FBBF24', sizeClass: 'w-3 h-2' },
  { cx: '215px', cy: '20px', cr: '245deg', cd: '195ms', color: '#FDE047', sizeClass: 'w-2.5 h-3' },
  { cx: '-115px', cy: '130px', cr: '175deg', cd: '210ms', color: '#38BDF8', sizeClass: 'w-3 h-2' },
  { cx: '120px', cy: '125px', cr: '-185deg', cd: '205ms', color: '#4ADE80', sizeClass: 'w-2.5 h-2.5' },
];

export function GameResultSplash({
  eventKey,
  outcome,
  headline,
  sublabel,
  winnerName,
  badgeText,
  children,
}: GameResultSplashProps) {
  const [showSummary, setShowSummary] = useState(false);
  const [canDismissSplash, setCanDismissSplash] = useState(false);

  useEffect(() => {
    setShowSummary(false);
    setCanDismissSplash(false);
    const unlockTimer = setTimeout(() => {
      setCanDismissSplash(true);
    }, 650);
    return () => clearTimeout(unlockTimer);
  }, [eventKey]);

  useEffect(() => {
    if (showSummary || !canDismissSplash) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setShowSummary(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canDismissSplash, showSummary]);

  if (showSummary) {
    return <>{children}</>;
  }

  const isVictory = outcome === 'victory';
  const isDefeat = outcome === 'defeat';
  const resolvedHeadline =
    headline ??
    (outcome === 'victory'
      ? 'VICTORY'
      : outcome === 'defeat'
        ? 'DEFEAT'
        : outcome === 'draw'
          ? 'SERI'
          : 'RONDE SELESAI');

  const backdropGradient = isVictory
    ? 'radial-gradient(circle at 50% 44%, rgba(217, 119, 6, 0.42) 0%, rgba(15, 23, 42, 0.94) 55%, rgba(2, 6, 23, 0.98) 100%)'
    : isDefeat
      ? 'radial-gradient(circle at 50% 44%, rgba(185, 28, 28, 0.36) 0%, rgba(15, 23, 42, 0.95) 55%, rgba(2, 6, 23, 0.98) 100%)'
      : 'radial-gradient(circle at 50% 44%, rgba(14, 165, 233, 0.32) 0%, rgba(15, 23, 42, 0.95) 55%, rgba(2, 6, 23, 0.98) 100%)';

  const shockBorder = isVictory ? '#FACC15' : isDefeat ? '#F87171' : '#38BDF8';
  const shockShadow = isVictory
    ? '0 0 42px rgba(250, 204, 21, 0.65)'
    : isDefeat
      ? '0 0 36px rgba(248, 113, 113, 0.5)'
      : '0 0 36px rgba(56, 189, 248, 0.45)';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${resolvedHeadline} - ${winnerName}. Ketuk layar untuk melihat hasil`}
      onClick={() => {
        if (canDismissSplash) setShowSummary(true);
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 cursor-pointer select-none overflow-hidden uno-victory-backdrop"
      style={{ background: backdropGradient }}
    >
      <div className="relative flex flex-col items-center text-center max-w-lg w-full">
        {/* Gelombang kejut cahaya di belakang judul */}
        <span
          aria-hidden="true"
          style={{ borderColor: shockBorder, boxShadow: shockShadow }}
          className="pointer-events-none absolute top-6 left-1/2 w-44 h-44 rounded-full border-4 uno-victory-shockwave"
        />

        {/* Semburan konfeti satu kali saat menang */}
        {isVictory && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-8 left-1/2 -translate-x-1/2"
          >
            {VICTORY_CONFETTI.map((c, idx) => (
              <span
                key={idx}
                style={
                  {
                    backgroundColor: c.color,
                    '--cx': c.cx,
                    '--cy': c.cy,
                    '--cr': c.cr,
                    '--cd': c.cd,
                  } as CSSProperties
                }
                className={`absolute rounded-xs shadow-sm uno-confetti-burst ${c.sizeClass}`}
              />
            ))}
          </div>
        )}

        {/* Pita garis horizontal + Judul Raksasa VICTORY / DEFEAT / SERI */}
        <div className="relative z-10 flex items-center justify-center gap-3 w-full px-4 uno-victory-title">
          <span
            className={`h-0.5 flex-1 max-w-20 rounded-full ${
              isVictory
                ? 'bg-gradient-to-r from-transparent to-amber-400'
                : isDefeat
                  ? 'bg-gradient-to-r from-transparent to-rose-400'
                  : 'bg-gradient-to-r from-transparent to-sky-400'
            }`}
          />
          <h2
            className={`font-black italic tracking-[0.12em] uppercase drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)] ${
              resolvedHeadline.length > 8
                ? 'text-3xl sm:text-5xl'
                : 'text-5xl sm:text-6xl'
            } ${
              isVictory
                ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 bg-clip-text text-transparent'
                : isDefeat
                  ? 'bg-gradient-to-b from-slate-100 via-rose-300 to-rose-600 bg-clip-text text-transparent'
                  : 'bg-gradient-to-b from-white via-sky-200 to-sky-500 bg-clip-text text-transparent'
            }`}
          >
            {resolvedHeadline}
          </h2>
          <span
            className={`h-0.5 flex-1 max-w-20 rounded-full ${
              isVictory
                ? 'bg-gradient-to-l from-transparent to-amber-400'
                : isDefeat
                  ? 'bg-gradient-to-l from-transparent to-rose-400'
                  : 'bg-gradient-to-l from-transparent to-sky-400'
            }`}
          />
        </div>

        {/* Plakat Spotlight Nama Pemenang */}
        <div
          className={`relative z-10 mt-5 w-full max-w-xs sm:max-w-sm rounded-2xl border px-5 py-3.5 shadow-2xl backdrop-blur-sm uno-victory-name ${
            isVictory
              ? 'border-amber-300/60 bg-slate-900/80 shadow-amber-500/20'
              : isDefeat
                ? 'border-rose-300/40 bg-slate-900/85 shadow-rose-900/30'
                : 'border-sky-300/45 bg-slate-900/85 shadow-sky-900/30'
          }`}
        >
          <p
            className={`text-[11px] font-extrabold uppercase tracking-[0.18em] ${
              isVictory ? 'text-amber-300' : isDefeat ? 'text-rose-300' : 'text-sky-300'
            }`}
          >
            {sublabel}
          </p>
          <p className="mt-1 inline-flex items-center justify-center gap-1.5 text-xl sm:text-2xl font-black text-white max-w-full">
            {outcome !== 'draw' && (
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 text-amber-400 shrink-0"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M5 17h14l1.5-9-5 3.5L12 5 8.5 11.5 3.5 8 5 17Zm0 2h14v2H5v-2Z" />
              </svg>
            )}
            <span className="truncate">{winnerName}</span>
          </p>
          {badgeText && (
            <span
              className={`mt-2 inline-block rounded-full border px-3 py-0.5 text-xs font-extrabold ${
                isVictory
                  ? 'bg-amber-400/20 border-amber-300/40 text-amber-200'
                  : isDefeat
                    ? 'bg-rose-400/15 border-rose-300/35 text-rose-200'
                    : 'bg-sky-400/15 border-sky-300/35 text-sky-200'
              }`}
            >
              {badgeText}
            </span>
          )}
        </div>

        {/* Ajakan Ketuk Layar */}
        <p className="relative z-10 mt-8 text-xs sm:text-sm font-bold tracking-wide text-white/80 animate-pulse uno-victory-prompt">
          Ketuk layar di mana saja untuk melihat hasil
        </p>
      </div>
    </div>
  );
}
