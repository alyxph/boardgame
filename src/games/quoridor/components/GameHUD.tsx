import { GameHeader } from '../../../components/GameHeader';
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
  state, myPlayerId, role, connectionStatus, cameraPreset, copiedLink,
  onToggleCamera, onCopyLink, onLeaveRoom, onGoHome,
}: GameHUDProps) {
  const activePlayer = state.players[state.currentTurnIndex];
  const isMyTurn = state.phase === 'playing' && activePlayer?.id === myPlayerId;
  const turnLabel = state.phase === 'finished'
    ? 'Permainan selesai'
    : isMyTurn ? 'Giliran Anda' : `Giliran ${activePlayer?.name ?? 'lawan'}`;

  return (
    <GameHeader
      title="Quoridor"
      room={copiedLink ? 'Link disalin' : state.roomCode}
      connection={connectionStatus}
      onBack={onGoHome}
      onCopy={onCopyLink}
      onLeave={onLeaveRoom}
      leaveLabel={role === 'host' ? 'Tutup Room' : 'Keluar'}
      action={{
        icon: 'top',
        label: cameraPreset === '2.5d' ? 'Tampak Atas' : 'Sudut 2.5D',
        shortLabel: cameraPreset === '2.5d' ? 'Atas' : '2.5D',
        onClick: onToggleCamera,
      }}
    >
      <div className="quoridor-status">
        <div role="status" className="quoridor-turn" data-active={isMyTurn} title={turnLabel}>{turnLabel}</div>
        <PlayerStatus state={state} myPlayerId={myPlayerId} />
      </div>
    </GameHeader>
  );
}
