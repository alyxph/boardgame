import { useState } from 'react';
import { PlayNavigation } from './PlaySetup';
import './sequence-room.css';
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

  const connectionLabel = connectionStatus === 'connected'
    ? 'Terhubung'
    : connectionStatus === 'connecting' ? 'Menghubungkan' : 'Terputus';

  let readiness = 'Siap dimulai.';
  if (!isPlayerCountValid) {
    readiness = `Menunggu pemain. Jumlah yang bisa bermain: ${VALID_PLAYER_COUNTS.join(', ')}.`;
  } else if (!allowedTeamCounts.includes(state.teamCount)) {
    readiness = `Untuk ${state.players.length} pemain, pilih ${allowedTeamCounts.join(' atau ')} tim.`;
  } else if (!isBalanced) {
    readiness = `Seimbangkan tim menjadi ${expectedPerTeam} pemain per tim.`;
  } else if (!isHost) {
    readiness = 'Menunggu host memulai permainan.';
  }

  return (
    <div className="play-page">
      <PlayNavigation onBack={onBackToHome} />
      <main className="play-container sequence-room-main">
        <div className="sequence-room-grid">
          <section className="sequence-invite" aria-labelledby="sequence-room-title">
            <span className="sequence-connection" data-status={connectionStatus} role="status">
              {connectionLabel}
            </span>
            <h1 className="sequence-invite-heading" id="sequence-room-title">Ruang tunggu Sequence</h1>
            <div className="mt-4">
              <p className="sequence-invite-caption">Kode room</p>
              <strong className="sequence-room-code">{state.roomCode}</strong>
            </div>
            <div className="sequence-invite-actions">
              <button className="sequence-copy-code" type="button" onClick={() => handleCopy('code')}>
                {copiedField === 'code' ? 'Kode disalin' : 'Salin kode'}
              </button>
              <button className="sequence-copy-link" type="button" onClick={() => handleCopy('link')}>
                {copiedField === 'link' ? 'Link disalin' : 'Salin link undangan'}
              </button>
            </div>
            <div className="sequence-invite-footer">
              <button type="button" onClick={onLeaveRoom}>{isHost ? 'Tutup Room' : 'Keluar dari Room'}</button>
            </div>
          </section>

          <section className="sequence-roster" aria-labelledby="sequence-roster-title">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <h2 className="sequence-roster-title" id="sequence-roster-title">Pemain &amp; tim</h2>
              <span className="sequence-player-count">{state.players.length} / 12 pemain</span>
            </div>
            <p className="sequence-roster-note">{state.teamCount} tim · Target {state.targetSequences} Sequence</p>

            {isHost && (
              <div className="sequence-room-tools">
                <div role="group" className="sequence-team-switch" aria-label="Jumlah tim">
                  {([2, 3] as const).map((teamCount) => (
                    <button
                      key={teamCount}
                      type="button"
                      aria-pressed={state.teamCount === teamCount}
                      onClick={() => onSetTeamCount(teamCount)}
                    >
                      {teamCount} tim
                    </button>
                  ))}
                </div>
                <button type="button" onClick={onAutoBalance}>Seimbangkan tim</button>
                <button
                  type="button"
                  onClick={onAddBot}
                  disabled={botCount >= MAX_BOTS || state.players.length >= 12}
                >
                  Tambah bot ({botCount}/{MAX_BOTS})
                </button>
              </div>
            )}

            <div className="sequence-team-list mt-3">
              {teams.map((team) => {
                const members = state.players.filter((player) => player.team === team);
                const isMyTeam = myPlayer?.team === team;
                return (
                  <section key={team} className="sequence-team" data-team={team} data-mine={isMyTeam || undefined}>
                    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
                      <h3 className="sequence-team-title">{TEAM_LABELS[team]} <span className="font-medium">({members.length})</span></h3>
                      {!isMyTeam && (
                        <button
                          className="sequence-team-change"
                          type="button"
                          aria-label={`Pindah ke ${TEAM_LABELS[team]}`}
                          onClick={() => onSelectTeam(team)}
                        >
                          Pindah tim
                        </button>
                      )}
                    </div>

                    {members.length === 0 ? (
                      <p className="sequence-roster-note mb-1">Belum ada pemain</p>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {members.map((player) => (
                          <li className="sequence-team-player" key={player.id}>
                            <span className="min-w-0 truncate" title={player.name}>
                              {player.name}
                              {player.id === state.myPlayerId && ' (Anda)'}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {player.isHost && <span className="sequence-role">Host</span>}
                              {player.isBot && <span className="sequence-role">Bot</span>}
                              {!player.connected && <span className="sequence-role">Terputus</span>}
                              {isHost && player.isBot && (
                                <button
                                  type="button"
                                  className="min-h-11 px-1 font-semibold text-red-800 hover:underline"
                                  aria-label={`Hapus bot ${player.name}`}
                                  onClick={() => onRemoveBot(player.id)}
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>

            {errorMessage && (
              <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
                {errorMessage}
              </p>
            )}

            <div className="sequence-room-footer">
              <p className="sequence-room-status" role="status" data-ready={canStart}>{readiness}</p>
              {isHost && (
                <button type="button" className="play-action" disabled={!canStart} onClick={onStartGame}>
                  Mulai Permainan
                </button>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
