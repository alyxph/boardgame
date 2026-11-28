import { useState, type FormEvent } from 'react';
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
  const [mode, setMode] = useState<'create' | 'join'>(
    initialRoomCode ? 'join' : 'create',
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [botCount, setBotCount] = useState<0 | 1 | 2>(0);

  const isConnecting = connectionStatus === 'connecting';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onClearError();
    const trimmedName = playerName.trim();
    if (!trimmedName) return;

    if (mode === 'create') {
      onCreateRoom(trimmedName, botCount);
    } else {
      const normalized = normalizeRoomCode(roomCode);
      if (!normalized) return;
      onJoinRoom(trimmedName, normalized);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
      <header className="bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="text-xs font-semibold px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors shrink-0"
              >
                ← Beranda
              </button>
            )}
            <div className="min-w-0">
              {onBackToHome ? (
                <button
                  type="button"
                  onClick={onBackToHome}
                  title="Kembali ke Beranda"
                  className="text-left text-lg sm:text-xl font-bold tracking-tight hover:opacity-85 transition-opacity"
                >
                  SEQUENCE
                </button>
              ) : (
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">SEQUENCE</h1>
              )}
              <p className="text-xs text-slate-300 truncate">
                Board Game Multiplayer Peer-to-Peer (WebRTC)
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-block text-xs font-medium px-2.5 py-1 rounded bg-white/10 text-slate-100 shrink-0">
            100% Client-Side P2P
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Tab Buat / Gabung */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setMode('create');
                  onClearError();
                }}
                disabled={isConnecting}
                className={[
                  'min-h-[44px] py-3 text-sm font-semibold transition-colors border-b-2',
                  mode === 'create'
                    ? 'bg-white text-[#183B56] border-[#183B56]'
                    : 'text-slate-500 border-transparent hover:text-[#183B56]',
                ].join(' ')}
              >
                Buat Room (Host)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('join');
                  onClearError();
                }}
                disabled={isConnecting}
                className={[
                  'min-h-[44px] py-3 text-sm font-semibold transition-colors border-b-2',
                  mode === 'join'
                    ? 'bg-white text-[#183B56] border-[#183B56]'
                    : 'text-slate-500 border-transparent hover:text-[#183B56]',
                ].join(' ')}
              >
                Gabung Room
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="player-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Nama Pemain
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={20}
                  required
                  disabled={isConnecting}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Masukkan nama Anda"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#183B56] placeholder:text-slate-400 focus:outline-none focus:border-[#183B56] focus:ring-1 focus:ring-[#183B56] disabled:bg-slate-100"
                />
              </div>

              {mode === 'create' && (
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                    Bot AI (Opsional untuk Tes Sendiri)
                  </span>
                  <div className="grid grid-cols-3 rounded-lg border border-slate-300 overflow-hidden text-xs font-semibold">
                    {([0, 1, 2] as const).map((count, idx) => (
                      <button
                        key={count}
                        type="button"
                        disabled={isConnecting}
                        onClick={() => setBotCount(count)}
                        className={[
                          'min-h-[44px] py-2 transition-colors',
                          idx > 0 ? 'border-l border-slate-300' : '',
                          botCount === count
                            ? 'bg-[#183B56] text-white'
                            : 'bg-white text-slate-600 hover:bg-slate-50',
                        ].join(' ')}
                      >
                        {count === 0 ? 'Tanpa Bot' : `${count} Bot AI`}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    {botCount === 0
                      ? 'Mabar bersama teman menggunakan kode room atau link undangan.'
                      : botCount === 1
                        ? 'Langsung siap tes 2 pemain (Anda vs Bot 1 — target 2 Sequence).'
                        : 'Langsung siap tes 3 pemain (3 tim — target 1 Sequence).'}
                  </p>
                </div>
              )}

              {mode === 'join' && (
                <div>
                  <label
                    htmlFor="room-code"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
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
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-[#183B56] placeholder:text-slate-400 focus:outline-none focus:border-[#183B56] focus:ring-1 focus:ring-[#183B56] disabled:bg-slate-100"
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
                  !playerName.trim() ||
                  (mode === 'join' && !roomCode.trim())
                }
                className="w-full min-h-[44px] rounded-lg bg-[#183B56] hover:bg-[#122D42] disabled:bg-slate-300 text-white font-semibold text-sm py-2.5 px-4 transition-colors"
              >
                {isConnecting
                  ? 'Menghubungkan...'
                  : mode === 'create'
                    ? 'Buat Room Baru'
                    : 'Gabung ke Room'}
              </button>
            </form>
          </div>

          {/* Ringkasan Aturan Singkat */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs text-slate-600 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
              Ringkasan Aturan Resmi
            </h2>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                Mendukung <strong>2, 3, 4, 6, 8, 9, 10, atau 12 pemain</strong> (2 tim:
                target 2 Sequence; 3 tim: target 1 Sequence).
              </li>
              <li>
                <strong>Two-Eyed Jack (J♦, J♣):</strong> Wild card, letakkan chip di kotak
                kosong mana saja.
              </li>
              <li>
                <strong>One-Eyed Jack (J♠, J♥):</strong> Cabut 1 chip lawan yang belum
                terkunci dalam Sequence.
              </li>
              <li>
                <strong>4 Sudut FREE:</strong> Otomatis menjadi chip milik semua tim.
              </li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
