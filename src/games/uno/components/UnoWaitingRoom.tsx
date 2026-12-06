import { PlayWaitingRoom } from '../../../components/PlaySetup';
import type { ConnectionStatus } from '../../../types/game';
import { MAX_UNO_PLAYERS, MIN_UNO_PLAYERS } from '../rules';
import type { UnoSanitizedState, UnoSettings } from '../types';

interface UnoWaitingRoomProps {
  gameState: UnoSanitizedState;
  isHost: boolean;
  connectionStatus: ConnectionStatus;
  copiedField: 'code' | 'link' | null;
  errorMessage: string | null;
  onCopyCode: () => void;
  onCopyLink: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onUpdateSettings: (partial: Partial<UnoSettings>) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onGoHome: () => void;
}

export function UnoWaitingRoom({
  gameState,
  isHost,
  connectionStatus,
  copiedField,
  errorMessage,
  onCopyCode,
  onCopyLink,
  onAddBot,
  onRemoveBot,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
  onGoHome,
}: UnoWaitingRoomProps) {
  const isBotRoom = gameState.roomCode === 'MODE-BOT';
  const canStart = isHost && gameState.players.length >= MIN_UNO_PLAYERS;

  return (
    <PlayWaitingRoom
      game="uno"
      isBotRoom={isBotRoom}
      roomCode={gameState.roomCode}
      connectionStatus={connectionStatus}
      copiedField={copiedField}
      onCopyCode={onCopyCode}
      onCopyLink={onCopyLink}
      onLeaveRoom={onLeaveRoom}
      leaveLabel={isHost ? 'Tutup Room' : 'Keluar Room'}
      onBack={onGoHome}
    >
      <div className="space-y-5">
        {/* Pengaturan Mode & Aturan */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Mode Kemenangan
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ matchMode: 'single_round' })}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors ${
                  gameState.settings.matchMode === 'single_round'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700'
                } ${!isHost ? 'opacity-75 cursor-default' : 'cursor-pointer'}`}
              >
                <div>1 Ronde Cepat</div>
                <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                  Habis kartu = langsung menang
                </div>
              </button>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ matchMode: 'target_score', targetScore: 500 })}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors ${
                  gameState.settings.matchMode === 'target_score'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700'
                } ${!isHost ? 'opacity-75 cursor-default' : 'cursor-pointer'}`}
              >
                <div>Target 500 Poin</div>
                <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                  Kumpulkan skor antar ronde
                </div>
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer">
            <div>
              <div>Izinkan Tumpuk +2 / +4</div>
              <div className="text-[11px] font-normal text-slate-500">
                Balas +2 dengan +2 (dan Wild +4 dengan Wild +4)
              </div>
            </div>
            <input
              type="checkbox"
              checked={gameState.settings.stacking}
              disabled={!isHost}
              onChange={(e) => onUpdateSettings({ stacking: e.target.checked })}
              className="h-4 w-4 accent-emerald-700"
            />
          </label>
        </div>

        {/* Daftar Pemain */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-800">
              Pemain ({gameState.players.length}/{MAX_UNO_PLAYERS})
            </h3>
            {isHost && gameState.players.length < MAX_UNO_PLAYERS && (
              <button
                type="button"
                onClick={onAddBot}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                + Tambah Bot
              </button>
            )}
          </div>

          <ul className="space-y-2">
            {gameState.players.map((player) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      player.connected ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                  <span className="truncate text-sm font-bold text-slate-800">
                    {player.name}
                    {player.id === gameState.myPlayerId ? ' (Anda)' : ''}
                  </span>
                  {player.isHost && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      Host
                    </span>
                  )}
                  {player.isBot && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                      Bot
                    </span>
                  )}
                </div>

                {isHost && player.isBot && gameState.players.length > MIN_UNO_PLAYERS && (
                  <button
                    type="button"
                    onClick={() => onRemoveBot(player.id)}
                    className="text-xs font-bold text-red-600 hover:text-red-700 px-2 py-1 cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
          >
            {errorMessage}
          </p>
        )}

        {isHost ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStartGame}
            className="play-action"
          >
            {canStart
              ? 'Mulai Permainan UNO'
              : `Butuh minimal ${MIN_UNO_PLAYERS} pemain untuk mulai`}
          </button>
        ) : (
          <p className="text-center text-xs sm:text-sm font-medium text-slate-600">
            Menunggu Host memulai permainan UNO...
          </p>
        )}
      </div>
    </PlayWaitingRoom>
  );
}
