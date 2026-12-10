import { useState } from 'react';
import { GameResultSplash } from '../../../components/GameResultSplash';
import {
  TACTA_COLOR_META,
  type PlayerScoreEntry,
  type TactaPublicPlayer,
} from '../types';

interface ScoreModalProps {
  players: readonly TactaPublicPlayer[];
  scores: Record<string, PlayerScoreEntry>;
  winnerIds: readonly string[];
  myPlayerId?: string;
  wonByTieBreaker?: boolean;
  role: 'host' | 'client' | null;
  highlightedPlayerId: string | null;
  onHighlightPlayer: (playerId: string | null) => void;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}

export function ScoreModal({
  players,
  scores,
  winnerIds,
  myPlayerId,
  wonByTieBreaker = false,
  role,
  highlightedPlayerId,
  onHighlightPlayer,
  onPlayAgain,
  onLeaveRoom,
}: ScoreModalProps) {
  const [inspectingBoard, setInspectingBoard] = useState(false);

  const ranked = [...players].sort(
    (a, b) => (scores[b.id]?.score ?? 0) - (scores[a.id]?.score ?? 0),
  );
  const winners = players.filter((p) => winnerIds.includes(p.id));
  const titleText =
    winners.length > 1
      ? `Seri: ${winners.map((w) => w.name).join(' & ')}`
      : `${winners[0]?.name ?? 'Pemain'} Menang`;

  const tactaSplashKey = `tacta-${winnerIds.join(',')}-${ranked[0]?.id ?? ''}-${scores[ranked[0]?.id ?? '']?.score ?? 0}`;
  const tactaOutcome =
    winners.length > 1
      ? 'draw'
      : myPlayerId && winnerIds.includes(myPlayerId)
        ? 'victory'
        : 'defeat';
  const tactaWinnerName =
    winners.length > 1
      ? winners.map((w) => w.name).join(' & ')
      : (winners[0]?.name ?? 'Pemain');

  return (
    <GameResultSplash
      eventKey={tactaSplashKey}
      outcome={tactaOutcome}
      sublabel={winners.length > 1 ? 'Skor Tertinggi Seri' : 'Juara Tacta'}
      winnerName={tactaWinnerName}
      badgeText={winners[0] ? `${scores[winners[0].id]?.score ?? 0} POIN` : undefined}
    >
      {inspectingBoard ? (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-lg bg-white/95 border border-slate-300 rounded-2xl shadow-lg p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#183B56]">
              {titleText} — Ketuk nama untuk sorot titik poin
            </span>
            <button
              type="button"
              onClick={() => setInspectingBoard(false)}
              className="px-2.5 py-1 rounded-lg bg-[#183B56] text-white text-[11px] font-bold"
            >
              Tampilkan Hasil
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ranked.map((p) => {
              const meta = TACTA_COLOR_META[p.color];
              const isActive = highlightedPlayerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onHighlightPlayer(isActive ? null : p.id)}
                  className={[
                    'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold shrink-0',
                    isActive
                      ? 'border-[#183B56] bg-slate-100 ring-2 ring-cyan-500'
                      : 'border-slate-200 bg-white',
                  ].join(' ')}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                  <span className="text-[#183B56]">{p.name}:</span>
                  <span className="text-[#183B56]">{scores[p.id]?.score ?? 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hasil Akhir Tacta"
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
        >
          <div className="card-flip-in bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Permainan Selesai
                </p>
                <h2 className="text-xl font-extrabold text-[#183B56] mt-0.5">
                  {titleText}
                </h2>
                {wonByTieBreaker && (
                  <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1.5">
                    Menang lewat tie-breaker: pemain yang pertama kali menghabiskan kartunya saat skor seri.
                  </p>
                )}
                <p className="text-xs text-slate-600 mt-1">
                  Arahkan atau ketuk baris pemain untuk menyorot titik poin aktifnya di papan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingBoard(true)}
                className="shrink-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-[#183B56] hover:bg-slate-50"
              >
                Lihat Papan
              </button>
            </div>

            <div className="space-y-1.5">
              {ranked.map((player, idx) => {
                const entry = scores[player.id];
                const meta = TACTA_COLOR_META[player.color];
                const isWinner = winnerIds.includes(player.id);
                const isHighlighted = highlightedPlayerId === player.id;

                return (
                  <button
                    key={player.id}
                    type="button"
                    onMouseEnter={() => onHighlightPlayer(player.id)}
                    onMouseLeave={() => {
                      if (highlightedPlayerId === player.id) onHighlightPlayer(null);
                    }}
                    onClick={() => {
                      onHighlightPlayer(isHighlighted ? null : player.id);
                      setInspectingBoard(true);
                    }}
                    className={[
                      'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      isHighlighted
                        ? 'border-cyan-500 bg-cyan-50/70'
                        : isWinner
                          ? 'border-[#183B56] bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-extrabold text-slate-400 w-4">
                        #{idx + 1}
                      </span>
                      <span className={`w-3 h-3 rounded-full shrink-0 ${meta.dotClass}`} />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-[#183B56] truncate">
                          {player.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {entry?.cardsPlaced ?? 0} kartu dipasang ·{' '}
                          {entry?.totalDotsPlaced ?? 0} total titik awal
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-extrabold text-[#183B56] tabular-nums leading-none">
                        {entry?.score ?? 0}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        titik terlihat
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              {role === 'host' ? (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold px-4"
                >
                  Main Lagi
                </button>
              ) : (
                <p className="flex-1 text-xs text-slate-600 self-center text-center">
                  Menunggu Host memulai ulang...
                </p>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="min-h-[42px] rounded-xl border border-slate-300 text-[#183B56] text-xs font-bold px-4 hover:bg-slate-50"
              >
                Keluar Room
              </button>
            </div>
          </div>
        </div>
      )}
    </GameResultSplash>
  );
}
