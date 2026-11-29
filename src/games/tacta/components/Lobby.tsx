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
  hostClosedInfo: string | null;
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
  onSubmitBot,
  onSubmitCreate,
  onSubmitJoin,
  onGoHome,
}: LobbyProps) {
  return (
    <PlaySetup game="tacta" onBack={onGoHome}>
      {hostClosedInfo && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm text-red-800 font-medium">
          {hostClosedInfo}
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
          <label htmlFor="tacta-player-name" className="setup-field-label">
            Nama Pemain
          </label>
          <input
            id="tacta-player-name"
            type="text"
            value={playerName}
            onChange={(e) => onPlayerNameChange(e.target.value)}
            maxLength={20}
            placeholder={
              lobbyMode === 'bot' ? 'Misal: Raka (opsional)' : 'Masukkan nama Anda'
            }
            className="setup-field"
          />
        </div>

        {lobbyMode === 'join' && (
          <div>
            <label htmlFor="tacta-room-code" className="setup-field-label">
              Kode Room Tacta
            </label>
            <input
              id="tacta-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={roomCodeInput}
              onChange={(e) => onRoomCodeChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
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
            ? 'Siapkan Permainan'
            : lobbyMode === 'create'
              ? 'Buat Room'
              : 'Gabung ke Room'}
        </button>
      </form>
    </PlaySetup>
  );
}
