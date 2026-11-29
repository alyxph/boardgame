import type { SanitizedGameState, TeamColor } from '../types/game';
import { TEAM_LABELS } from '../types/game';
import { getTeamsForCount } from '../game/rules';
import { CardView } from './CardView';

interface GameSidebarProps {
  state: SanitizedGameState;
}

const TEAM_DOT: Record<TeamColor, string> = {
  blue: 'bg-[#1D63DC]',
  green: 'bg-[#15803D]',
  red: 'bg-[#DC2626]',
};

const TEAM_BAR: Record<TeamColor, string> = {
  blue: 'border-l-[#1D63DC]',
  green: 'border-l-[#15803D]',
  red: 'border-l-[#DC2626]',
};

export function GameSidebar({ state }: GameSidebarProps) {
  const teams = getTeamsForCount(state.teamCount);
  const currentTurnPlayer = state.players.find(
    (p) => p.id === state.currentTurnPlayerId,
  );

  return (
    <aside className="space-y-3">
      {/* Giliran Aktif */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Giliran Aktif
        </p>
        {currentTurnPlayer ? (
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-3 h-3 rounded-full shrink-0 ${TEAM_DOT[currentTurnPlayer.team]}`}
              />
              <span className="text-sm font-bold text-[#183B56] truncate">
                {currentTurnPlayer.name}
                {currentTurnPlayer.id === state.myPlayerId ? ' (Anda)' : ''}
              </span>
            </div>
            <span className="text-xs font-semibold text-slate-600 shrink-0">
              {TEAM_LABELS[currentTurnPlayer.team]}
            </span>
          </div>
        ) : (
          <p className="mt-1 text-sm font-semibold text-slate-600">Permainan selesai</p>
        )}
      </div>

      {/* Skor Sequence per Tim */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Skor Sequence
          </h2>
          <span className="text-[11px] font-semibold text-slate-600">
            {state.winMode === 'exhaust' ? 'Sampai Habis' : `Target: ${state.targetSequences}`}
          </span>
        </div>

        <div className="space-y-2">
          {teams.map((team) => {
            const count = state.sequences.filter((s) => s.team === team).length;
            return (
              <div
                key={team}
                className={`flex items-center justify-between rounded-lg border border-slate-200 border-l-4 ${TEAM_BAR[team]} bg-slate-50/70 px-3 py-2`}
              >
                <span className="text-xs font-semibold text-[#183B56]">
                  {TEAM_LABELS[team]}
                </span>
                <span className="text-sm font-bold text-[#183B56] tabular-nums">
                  {state.winMode === 'exhaust' ? `${count} Seq` : `${count} / ${state.targetSequences}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dek & Kartu Buangan Terakhir */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Dek & Buangan
            </p>
            <div className="text-xs text-slate-700 space-y-0.5">
              <p>
                Sisa dek: <strong className="tabular-nums">{state.deckCount}</strong> kartu
              </p>
              <p>
                Buangan: <strong className="tabular-nums">{state.discardPileCount}</strong>{' '}
                kartu
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center">
            {state.lastPlayedCard ? (
              <CardView card={state.lastPlayedCard} compact />
            ) : (
              <div className="w-12 h-16 rounded-md border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">
                Kosong
              </div>
            )}
            <span className="text-[10px] text-slate-500 mt-1">Terakhir</span>
          </div>
        </div>
      </div>

      {/* Urutan Pemain */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Urutan Giliran ({state.players.length})
        </h2>
        <ul className="space-y-1.5">
          {state.players.map((player) => {
            const isTurn = player.id === state.currentTurnPlayerId;
            return (
              <li
                key={player.id}
                className={[
                  'flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs',
                  isTurn
                    ? 'border-[#183B56] bg-slate-50 font-semibold'
                    : 'border-slate-200 bg-white',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${TEAM_DOT[player.team]}`}
                  />
                  <span className="truncate text-[#183B56]">
                    {player.name}
                    {player.id === state.myPlayerId ? ' (Anda)' : ''}
                  </span>
                  {player.isBot && (
                    <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-slate-200 text-[#183B56] shrink-0">
                      Bot
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {player.cardCount} kartu
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      player.connected ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                    title={player.connected ? 'Terhubung' : 'Terputus'}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Riwayat Aktivitas */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Log Permainan
        </h2>
        <ul className="space-y-1 max-h-40 overflow-y-auto text-xs text-slate-600 pr-1">
          {[...state.actionLog].reverse().map((entry, idx) => (
            <li
              key={`${idx}-${entry}`}
              className="py-1 border-b border-slate-100 last:border-b-0 leading-snug"
            >
              {entry}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
