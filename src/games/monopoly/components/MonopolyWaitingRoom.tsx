import { PlayWaitingRoom } from '../../../components/PlaySetup';
import type { ConnectionStatus } from '../../../types/game';
import { MONOPOLY_TOKENS } from '../boardData';
import { MAX_MONOPOLY_PLAYERS, MIN_MONOPOLY_PLAYERS } from '../rules';
import type { MonopolySanitizedState, MonopolySettings } from '../types';

interface MonopolyWaitingRoomProps {
  gameState: MonopolySanitizedState;
  isHost: boolean;
  connectionStatus: ConnectionStatus;
  copiedField: 'code' | 'link' | null;
  errorMessage: string | null;
  onCopyCode: () => void;
  onCopyLink: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onUpdateSettings: (partial: Partial<MonopolySettings>) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onGoHome: () => void;
}

export function MonopolyWaitingRoom({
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
}: MonopolyWaitingRoomProps) {
  const isBotRoom = gameState.roomCode === 'MODE-BOT';
  const canStart = isHost && gameState.players.length >= MIN_MONOPOLY_PLAYERS;

  return (
    <PlayWaitingRoom
      game="monopoly"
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
      <div className="space-y-4">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block font-bold uppercase tracking-wider text-slate-600 mb-1">
                Modal Awal
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([1500, 2000] as const).map((cash) => (
                  <button
                    key={cash}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ startingCash: cash })}
                    className={`rounded-lg border py-1.5 font-bold ${
                      gameState.settings.startingCash === cash
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    ${cash}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block font-bold uppercase tracking-wider text-slate-600 mb-1">
                Batas Ronde
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([0, 25] as const).map((rounds) => (
                  <button
                    key={rounds}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ maxRounds: rounds })}
                    className={`rounded-lg border py-1.5 font-bold ${
                      gameState.settings.maxRounds === rounds
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {rounds === 0 ? 'Bebas' : '25 Ronde'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 font-semibold text-slate-800 cursor-pointer">
            <span>Jackpot Festival (pajak & denda masuk pool)</span>
            <input
              type="checkbox"
              checked={gameState.settings.freeParkingJackpot}
              disabled={!isHost}
              onChange={(e) => onUpdateSettings({ freeParkingJackpot: e.target.checked })}
              className="h-4 w-4 accent-emerald-700"
            />
          </label>

          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 font-semibold text-slate-800 cursor-pointer">
            <span>Monopoli Kilat (Menang 3 Grup Warna / 4 Pulau Wisata)</span>
            <input
              type="checkbox"
              checked={gameState.settings.monopolyWinConditions}
              disabled={!isHost}
              onChange={(e) =>
                onUpdateSettings({ monopolyWinConditions: e.target.checked })
              }
              className="h-4 w-4 accent-emerald-700"
            />
          </label>

          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 font-semibold text-slate-800 cursor-pointer">
            <span>Lelang Properti (saat properti dilewati)</span>
            <input
              type="checkbox"
              checked={gameState.settings.enableAuction}
              disabled={!isHost}
              onChange={(e) => onUpdateSettings({ enableAuction: e.target.checked })}
              className="h-4 w-4 accent-emerald-700"
            />
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-800">
              Pemain ({gameState.players.length}/{MAX_MONOPOLY_PLAYERS})
            </h3>
            {isHost && gameState.players.length < MAX_MONOPOLY_PLAYERS && (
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
            {gameState.players.map((p) => {
              const tok = MONOPOLY_TOKENS[p.tokenIndex % MONOPOLY_TOKENS.length];
              return (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: tok.bg }}
                      className="h-6 w-6 rounded-full flex items-center justify-center text-xs font-black text-white shrink-0"
                    >
                      {tok.symbol}
                    </span>
                    <span className="truncate text-sm font-bold text-slate-800">
                      {p.name}
                      {p.id === gameState.myPlayerId ? ' (Anda)' : ''}
                    </span>
                    {p.isHost && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                        Host
                      </span>
                    )}
                    {p.isBot && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        Bot
                      </span>
                    )}
                  </div>

                  {isHost && p.isBot && gameState.players.length > MIN_MONOPOLY_PLAYERS && (
                    <button
                      type="button"
                      onClick={() => onRemoveBot(p.id)}
                      className="text-xs font-bold text-red-600 hover:text-red-700 px-2 py-1 cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </li>
              );
            })}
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
              ? 'Mulai Permainan Monopoli'
              : `Butuh minimal ${MIN_MONOPOLY_PLAYERS} pemain`}
          </button>
        ) : (
          <p className="text-center text-xs sm:text-sm font-medium text-slate-600">
            Menunggu Host memulai permainan Monopoli...
          </p>
        )}
      </div>
    </PlayWaitingRoom>
  );
}
