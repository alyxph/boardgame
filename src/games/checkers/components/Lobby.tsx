import type { FormEvent } from 'react';
import { ModePicker, PlaySetup } from '../../../components/PlaySetup';
import type { ConnectionStatus } from '../../../types/game';

interface LobbyProps {
  lobbyMode: 'bot' | 'create' | 'join';
  onLobbyModeChange: (mode: 'bot' | 'create' | 'join') => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCodeInput: string;
  onRoomCodeChange: (code: string) => void;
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

export function Lobby({
  lobbyMode,
  onLobbyModeChange,
  playerName,
  onPlayerNameChange,
  roomCodeInput,
  onRoomCodeChange,
  connectionStatus,
  statusDetail,
  errorMessage,
  hostClosedInfo,
  onManualReconnect,
  onSubmitBot,
  onSubmitCreate,
  onSubmitJoin,
  onGoHome,
}: LobbyProps) {
  const isConnecting = connectionStatus === 'connecting';

  return (
    <PlaySetup game="checkers" onBack={onGoHome}>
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
        disabled={isConnecting}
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
          <label htmlFor="chk-player-name" className="setup-field-label">
            Nama Pemain
          </label>
          <input
            id="chk-player-name"
            type="text"
            value={playerName}
            onChange={(e) => onPlayerNameChange(e.target.value)}
            maxLength={20}
            required={lobbyMode !== 'bot'}
            disabled={isConnecting}
            placeholder={
              lobbyMode === 'bot' ? 'Misal: Andi (opsional)' : 'Masukkan nama Anda'
            }
            className="setup-field"
          />
        </div>

        {lobbyMode === 'join' && (
          <div>
            <label htmlFor="chk-room-code" className="setup-field-label">
              Kode Room Checkers
            </label>
            <input
              id="chk-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              required
              disabled={isConnecting}
              value={roomCodeInput}
              onChange={(e) =>
                onRoomCodeChange(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="Contoh: 4821"
              className="setup-field font-mono tracking-wider"
            />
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

        {isConnecting && (
          <p className="text-xs text-slate-600 font-medium text-center">
            {statusDetail || 'Menghubungkan...'}
          </p>
        )}

        <button
          type="submit"
          disabled={
            isConnecting ||
            (lobbyMode !== 'bot' && !playerName.trim()) ||
            (lobbyMode === 'join' && !roomCodeInput.trim())
          }
          className="play-action"
        >
          {isConnecting
            ? 'Menghubungkan...'
            : lobbyMode === 'bot'
              ? 'Siapkan Permainan'
              : lobbyMode === 'create'
                ? 'Buat Room'
                : 'Gabung ke Room'}
        </button>
      </form>
    </PlaySetup>
  );
}
