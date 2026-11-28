import { GameGuideButton } from '../../../components/GameGuide';
import { GameSoundButton } from '../../../components/GameSoundButton';
import type { ConnectionStatus } from '../../../types/game';
import type { QuoridorState } from '../types';
import type { CameraPreset } from './Board3D';
import { PlayerStatus } from './PlayerStatus';

interface GameHUDProps {
  state: QuoridorState;
  myPlayerId: string;
  role: 'host' | 'client' | null;
  connectionStatus: ConnectionStatus;
  cameraPreset: CameraPreset;
  copiedLink: boolean;
  onToggleCamera: () => void;
  onCopyLink: () => void;
  onLeaveRoom: () => void;
  onGoHome: () => void;
}

export function GameHUD({
  state,
  myPlayerId,
  role,
  connectionStatus,
  cameraPreset,
  copiedLink,
  onToggleCamera,
  onCopyLink,
  onLeaveRoom,
  onGoHome,
}: GameHUDProps) {
  const activePlayer = state.players[state.currentTurnIndex] ?? null;
  const isMyTurn = state.phase === 'playing' && activePlayer?.id === myPlayerId;

  return (
    <header className="shrink-0 bg-white border-b border-slate-200 shadow-xs z-20">
      <div className="bg-[#183B56] text-white px-3 sm:px-4 py-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onGoHome}
                title="Kembali ke Beranda"
                className="font-bold tracking-tight text-sm sm:text-base hover:opacity-85 transition-opacity"
              >
                QUORIDOR
              </button>
              <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded shrink-0">
                {state.roomCode}
              </span>
              <button
                type="button"
                onClick={onCopyLink}
                className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 transition-colors shrink-0"
              >
                {copiedLink ? 'Link Disalin' : 'Salin Link'}
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs">
                <span
                  className={`w-2 h-2 rounded-full ${connectionStatus === 'connected'
                      ? 'bg-emerald-400'
                      : connectionStatus === 'connecting'
                        ? 'bg-amber-400'
                        : 'bg-red-400'
                    }`}
                />
                <span className="hidden sm:inline">
                  {connectionStatus === 'connected' ? 'Terhubung' : 'Menghubungkan'}
                </span>
              </span>

              <button
                type="button"
                onClick={onToggleCamera}
                title="Ganti Sudut Kamera (Shortcut: V)"
                className="text-xs font-bold px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 transition-colors"
              >
                {cameraPreset === '2.5d' ? 'Tampak Atas' : 'Sudut 2.5D'}
              </button>

              <GameGuideButton />
              <GameSoundButton />

              <button
                type="button"
                onClick={onLeaveRoom}
                className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors"
              >
                {role === 'host' ? 'Tutup Room' : 'Keluar'}
              </button>
            </div>
          </div>
        </div>

        {/* Strip Status Pemain & Giliran */}
          <div className="max-w-7xl mx-auto px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 flex-nowrap">
            <div className="min-w-0 flex-1 overflow-x-auto">
              <PlayerStatus state={state} myPlayerId={myPlayerId} />
            </div>

              <div className="shrink-0 whitespace-nowrap">
                {state.phase === 'finished' ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-bold whitespace-nowrap">
                      Permainan Selesai
                    </span>
                    ) : isMyTurn ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#183B56] text-white text-xs font-extrabold uppercase tracking-wide whitespace-nowrap"
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      GILIRAN ANDA
                    </span>
                    ) : activePlayer ? (
                    <span
                      role="status"
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#183B56] text-xs font-bold whitespace-nowrap"
                    >
                      Giliran {activePlayer.name}
                    </span>
          ) : null}
                  </div>
      </div>
            </header>
            );
}
