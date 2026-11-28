import { useState, type FormEvent } from 'react';
import { ModePicker, PlaySetup, type PlayMode } from './PlaySetup';
import type { ConnectionStatus } from '../types/game';
import { normalizeRoomCode } from '../network/roomCode';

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
  const [botCount, setBotCount] = useState<1 | 2>(1);

  const isConnecting = connectionStatus === 'connecting';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onClearError();
    const trimmedName = playerName.trim() || (mode === 'bot' ? 'Pemain' : '');
    if (!trimmedName) return;

    if (mode !== 'join') {
      onCreateRoom(trimmedName, mode === 'bot' ? botCount : 0);
    } else {
      const normalized = normalizeRoomCode(roomCode);
      if (!normalized) return;
      onJoinRoom(trimmedName, normalized);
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

        {mode === 'bot' && (
          <div>
            <span className="setup-field-label">
              Jumlah lawan bot
            </span>
            <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
              {([1, 2] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={isConnecting}
                  onClick={() => setBotCount(count)}
                  data-choice
                  aria-pressed={botCount === count}
                  className="rounded-lg px-3 py-2"
                >
                  {`${count} Bot`}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-600">Anda akan masuk ke ruang tunggu bersama bot.</p>
          </div>
        )}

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
              required
              disabled={isConnecting}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="Contoh: SEQ-4821"
              className="setup-field font-mono uppercase"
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
              ? 'Buat Room Baru'
              : mode === 'bot'
                ? 'Siapkan permainan bot'
                : 'Gabung ke Room'}
        </button>
      </form>
    </PlaySetup>
  );
}
