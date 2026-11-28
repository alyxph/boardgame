import { useState } from 'react';
import type { ConnectionStatus, SanitizedGameState, TeamColor } from '../types/game';
import { TEAM_LABELS } from '../types/game';
import {
  getAllowedTeamCounts,
  getTeamsForCount,
  MAX_BOTS,
  VALID_PLAYER_COUNTS,
} from '../game/rules';
import { buildShareableRoomUrl } from '../network/roomCode';

interface WaitingRoomProps {
  state: SanitizedGameState;
  isHost: boolean;
  connectionStatus: ConnectionStatus;
  errorMessage: string | null;
  onSelectTeam: (team: TeamColor) => void;
  onSetTeamCount: (teamCount: 2 | 3) => void;
  onAutoBalance: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onBackToHome?: () => void;
}

const TEAM_STYLES: Record<TeamColor, { badge: string; dot: string; border: string }> = {
  blue: {
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
    dot: 'bg-[#1D63DC]',
    border: 'border-blue-300',
  },
  green: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-[#15803D]',
    border: 'border-emerald-300',
  },
  red: {
    badge: 'bg-red-50 text-red-800 border-red-200',
    dot: 'bg-[#DC2626]',
    border: 'border-red-300',
  },
};

export function WaitingRoom({
  state,
  isHost,
  connectionStatus,
  errorMessage,
  onSelectTeam,
  onSetTeamCount,
  onAutoBalance,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onLeaveRoom,
  onBackToHome,
}: WaitingRoomProps) {
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  const botCount = state.players.filter((p) => p.isBot).length;
  const teams = getTeamsForCount(state.teamCount);
  const allowedTeamCounts = getAllowedTeamCounts(state.players.length);
  const isPlayerCountValid = (VALID_PLAYER_COUNTS as readonly number[]).includes(
    state.players.length,
  );
  const myPlayer = state.players.find((p) => p.id === state.myPlayerId);

  const expectedPerTeam =
    isPlayerCountValid && allowedTeamCounts.includes(state.teamCount)
      ? state.players.length / state.teamCount
      : null;

  const isBalanced =
    expectedPerTeam !== null &&
    teams.every(
      (t) => state.players.filter((p) => p.team === t).length === expectedPerTeam,
    );

  const canStart = isHost && isPlayerCountValid && isBalanced;

  const handleCopy = async (kind: 'code' | 'link') => {
    const text =
      kind === 'code' ? state.roomCode : buildShareableRoomUrl(state.roomCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // fallback jika clipboard API tidak tersedia
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
      <header className="bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBackToHome ? (
              <button
                type="button"
                onClick={onBackToHome}
                title="Kembali ke Beranda"
                className="font-bold tracking-tight text-base sm:text-lg hover:opacity-85 transition-opacity"
              >
                SEQUENCE
              </button>
            ) : (
              <span className="font-bold tracking-tight text-base sm:text-lg">SEQUENCE</span>
            )}
            <span className="text-xs font-mono bg-white/15 px-2.5 py-1 rounded">
              {state.roomCode}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-400'
                    : connectionStatus === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-red-400'
                }`}
              />
              {connectionStatus === 'connected'
                ? 'Terhubung'
                : connectionStatus === 'connecting'
                  ? 'Menghubungkan'
                  : 'Terputus'}
            </span>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="text-xs font-semibold px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors"
            >
              {isHost ? 'Tutup Room' : 'Keluar'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-5">
        {/* Kartu Kode Room & Undangan */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Kode Room
            </p>
            <p className="text-2xl font-bold font-mono tracking-wider text-[#183B56] mt-0.5">
              {state.roomCode}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Bagikan kode atau link undangan agar pemain lain dapat bergabung.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopy('code')}
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#183B56] hover:bg-slate-50 transition-colors"
            >
              {copiedField === 'code' ? 'Kode Disalin' : 'Salin Kode'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('link')}
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#183B56] text-white hover:bg-[#122D42] transition-colors"
            >
              {copiedField === 'link' ? 'Link Disalin' : 'Salin Link Undangan'}
            </button>
          </div>
        </section>

        {/* Pengaturan Tim & Mode */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#183B56]">
                Pengaturan Tim ({state.players.length}/12 Pemain)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {state.teamCount} Tim — Syarat menang:{' '}
                <strong>{state.targetSequences} Sequence</strong>. Urutan giliran tim akan
                disusun selang-seling secara otomatis.
              </p>
            </div>

            {isHost && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => onSetTeamCount(2)}
                    className={[
                      'px-3 py-1.5 transition-colors',
                      state.teamCount === 2
                        ? 'bg-[#183B56] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50',
                    ].join(' ')}
                  >
                    2 Tim
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTeamCount(3)}
                    className={[
                      'px-3 py-1.5 border-l border-slate-300 transition-colors',
                      state.teamCount === 3
                        ? 'bg-[#183B56] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50',
                    ].join(' ')}
                  >
                    3 Tim
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onAutoBalance}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-[#183B56] hover:bg-slate-50 transition-colors"
                >
                  Seimbangkan Tim
                </button>

                <button
                  type="button"
                  onClick={onAddBot}
                  disabled={botCount >= MAX_BOTS || state.players.length >= 12}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#183B56] text-[#183B56] hover:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400 transition-colors"
                >
                  + Tambah Bot ({botCount}/{MAX_BOTS})
                </button>
              </div>
            )}
          </div>

          {/* Daftar Kolom Tim */}
          <div
            className={`grid gap-3 ${
              state.teamCount === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            {teams.map((team) => {
              const members = state.players.filter((p) => p.team === team);
              const style = TEAM_STYLES[team];
              const isMyTeam = myPlayer?.team === team;

              return (
                <div
                  key={team}
                  className={`rounded-lg border p-3.5 bg-slate-50/70 ${
                    isMyTeam ? style.border : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#183B56]">
                      <span className={`w-3 h-3 rounded-full ${style.dot}`} />
                      {TEAM_LABELS[team]} ({members.length})
                    </span>
                    {!isMyTeam && (
                      <button
                        type="button"
                        onClick={() => onSelectTeam(team)}
                        className="text-[11px] font-semibold text-[#183B56] hover:underline"
                      >
                        Pindah ke sini
                      </button>
                    )}
                  </div>

                  {members.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">Belum ada pemain</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {members.map((player) => (
                        <li
                          key={player.id}
                          className="flex items-center justify-between bg-white rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                player.connected ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                              title={player.connected ? 'Terhubung' : 'Terputus'}
                            />
                            <span className="font-medium text-[#183B56] truncate">
                              {player.name}
                              {player.id === state.myPlayerId ? ' (Anda)' : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {player.isHost && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                Host
                              </span>
                            )}
                            {player.isBot && (
                              <>
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-[#183B56]">
                                  Bot
                                </span>
                                {isHost && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveBot(player.id)}
                                    className="text-[11px] font-semibold text-red-700 hover:underline px-1"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium"
            >
              {errorMessage}
            </div>
          )}

          {/* Status Kesiapan & Tombol Mulai */}
          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-slate-600">
              {!isPlayerCountValid ? (
                <span>
                  Menunggu pemain. Jumlah valid:{' '}
                  <strong>2, 3, 4, 6, 8, 9, 10, atau 12 pemain</strong>.
                </span>
              ) : !allowedTeamCounts.includes(state.teamCount) ? (
                <span className="text-amber-700 font-medium">
                  Untuk {state.players.length} pemain, pilih mode{' '}
                  {allowedTeamCounts.join(' atau ')} tim.
                </span>
              ) : !isBalanced ? (
                <span className="text-amber-700 font-medium">
                  Jumlah anggota tiap tim belum seimbang (harus {expectedPerTeam} pemain per
                  tim).
                </span>
              ) : (
                <span className="text-emerald-700 font-medium">
                  Siap dimulai! ({state.players.length} pemain, {state.teamCount} tim)
                </span>
              )}
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartGame}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-lg bg-[#183B56] hover:bg-[#122D42] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
              >
                Mulai Permainan
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500">
                Menunggu Host memulai permainan...
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
