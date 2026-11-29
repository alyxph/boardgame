import { useState, type FormEvent } from 'react';
import { ModePicker, PlaySetup, type PlayMode } from './PlaySetup';
import type { ConnectionStatus } from '../types/game';

interface LobbyScreenProps {
  initialRoomCode: string;
  connectionStatus: ConnectionStatus;
  statusDetail: string;
  errorMessage: string | null;
  onCreateRoom: (playerName: string, botCount: 0 | 1 | 2) => void;
  onJoinRoom: (playerName: string, roomCode: string) => void;
  onClearError: () => void;
  onBackToHome?: () => void;
}

export function LobbyScreen({
  initialRoomCode,
  connectionStatus,
  statusDetail,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onClearError,
  onBackToHome,
}: LobbyScreenProps) {
  const [mode, setMode] = useState<PlayMode>(
    initialRoomCode ? 'join' : 'create',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  const isConnecting = connectionStatus === 'connecting';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onClearError();
    const trimmedName = playerName.trim() || (mode === 'bot' ? 'Pemain' : '');
    if (!trimmedName) return;

    if (mode !== 'join') {
      onCreateRoom(trimmedName, mode === 'bot' ? 1 : 0);
    } else {
      onJoinRoom(trimmedName, roomCode);
    }
  };

  return (
    <PlaySetup game="sequence" onBack={onBackToHome}>
      <ModePicker
        value={mode}
        disabled={isConnecting}
        onChange={(next) => {
          setMode(next);
          onClearError();
        }}
      />
      <form onSubmit={handleSubmit} className="setup-form">
        <div>
          <label
            htmlFor="player-name"
            className="setup-field-label"
          >
            Nama Pemain
          </label>
          <input
            id="player-name"
            type="text"
            maxLength={20}
            required={mode !== 'bot'}
            disabled={isConnecting}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder={mode === 'bot' ? 'Nama Anda (opsional)' : 'Masukkan nama Anda'}
            className="setup-field"
          />
        </div>

        {mode === 'join' && (
          <div>
            <label
              htmlFor="room-code"
              className="setup-field-label"
            >
              Kode Room
            </label>
            <input
              id="room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              required
              disabled={isConnecting}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Contoh: 4821"
              className="setup-field font-mono tracking-wider"
            />
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium"
          >
            {errorMessage}
          </div>
        )}

        {isConnecting && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 font-medium">
            {statusDetail || 'Menghubungkan...'}
          </div>
        )}

        <button
          type="submit"
          disabled={
            isConnecting ||
            (mode !== 'bot' && !playerName.trim()) ||
            (mode === 'join' && !roomCode.trim())
          }
          className="play-action"
        >
          {isConnecting
            ? 'Menghubungkan...'
            : mode === 'create'
              ? 'Buat Room'
              : mode === 'bot'
                ? 'Siapkan Permainan'
                : 'Gabung ke Room'}
        </button>
      </form>
    </PlaySetup>
  );
}
