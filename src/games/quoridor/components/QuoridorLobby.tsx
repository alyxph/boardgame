import type { FormEvent } from 'react';
import { ModePicker, PlaySetup } from '../../../components/PlaySetup';
import type { ConnectionStatus } from '../../../types/game';

interface QuoridorLobbyProps {
  lobbyMode: 'bot' | 'create' | 'join';
  onLobbyModeChange: (mode: 'bot' | 'create' | 'join') => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCodeInput: string;
  onRoomCodeChange: (code: string) => void;
  maxPlayers: 2 | 4;
  onMaxPlayersChange: (max: 2 | 4) => void;
  connectionStatus: ConnectionStatus;
  statusDetail: string;
  errorMessage: string | null;
  hostClosedInfo: { reason: string; canRetry: boolean } | null;
  onManualReconnect: () => void;
  onSubmitBot: (e: FormEvent) => void;
  onSubmitCreate: (e: FormEvent) => void;
  onSubmitJoin: (e: FormEvent) => void;
  onGoHome: () => void;
}

export function QuoridorLobby({
  lobbyMode,
  onLobbyModeChange,
  playerName,
  onPlayerNameChange,
  roomCodeInput,
  onRoomCodeChange,
  maxPlayers,
  onMaxPlayersChange,
  connectionStatus,
  statusDetail,
  errorMessage,
  hostClosedInfo,
  onManualReconnect,
  onSubmitBot,
  onSubmitCreate,
  onSubmitJoin,
  onGoHome,
}: QuoridorLobbyProps) {
  return (
    <PlaySetup game="quoridor" onBack={onGoHome}>
      {hostClosedInfo && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-800 space-y-2">
          <p className="font-semibold">{hostClosedInfo.reason}</p>
          {hostClosedInfo.canRetry && (
            <button
              type="button"
              onClick={onManualReconnect}
              className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
            >
              Coba Sambung Ulang
            </button>
          )}
        </div>
      )}
        <ModePicker
          value={lobbyMode}
          disabled={connectionStatus === 'connecting'}
          onChange={onLobbyModeChange}
        />
      <form
        onSubmit={
          lobbyMode === 'bot'
            ? onSubmitBot
            : lobbyMode === 'create'
              ? onSubmitCreate
              : onSubmitJoin
        }
        className="setup-form"
      >
        <div>
          <label
            htmlFor="qrd-player-name"
            className="setup-field-label"
          >
            Nama Pemain
          </label>
          <input
            id="qrd-player-name"
            type="text"
            value={playerName}
            onChange={(e) => onPlayerNameChange(e.target.value)}
            maxLength={20}
            placeholder={lobbyMode === 'bot' ? 'Misal: Andi (opsional)' : 'Masukkan nama Anda'}
            className="setup-field"
          />
        </div>

        {lobbyMode === 'join' ? (
          <div>
            <label
              htmlFor="qrd-room-code"
              className="setup-field-label"
            >
              Kode Room Quoridor
            </label>
            <input
              id="qrd-room-code"
              type="text"
              value={roomCodeInput}
              onChange={(e) => onRoomCodeChange(e.target.value.toUpperCase())}
              placeholder="Contoh: QRD-4821"
              className="setup-field font-mono uppercase"
            />
          </div>
        ) : (
          <div>
            <span className="setup-field-label">
              Mode Jumlah Pemain
            </span>
            <div className="grid grid-cols-2 gap-2">
              {([2, 4] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  data-choice
                  aria-pressed={maxPlayers === count}
                  onClick={() => onMaxPlayersChange(count)}
                  className={[
                    'rounded-xl border p-3 text-left transition-colors',
                    maxPlayers === count
                      ? 'border-[#183B56] bg-[#183B56] text-white'
                      : 'border-slate-200 bg-slate-50 text-[#183B56] hover:bg-slate-100',
                  ].join(' ')}
                >
                  <p className="text-xs sm:text-sm font-extrabold">{count} Pemain</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      maxPlayers === count ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {count === 2 ? '10 tembok / pemain' : '5 tembok / pemain'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
          >
            {errorMessage}
          </p>
        )}

        {connectionStatus === 'connecting' && (
          <p className="text-xs text-slate-600 font-medium text-center">
            {statusDetail || 'Menghubungkan...'}
          </p>
        )}

        <button
          type="submit"
          disabled={connectionStatus === 'connecting'}
          className="play-action"
        >
          {lobbyMode === 'bot'
            ? `Mulai Main ${maxPlayers}P vs Bot`
            : lobbyMode === 'create'
              ? `Buat Room ${maxPlayers} Pemain`
              : 'Gabung ke Room'}
        </button>
      </form>
    </PlaySetup>
  );
}
