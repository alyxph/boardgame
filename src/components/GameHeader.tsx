import type { ReactNode } from 'react';
import type { ConnectionStatus } from '../types/game';
import { GameGuideButton } from './GameGuide';
import { GameSoundButton } from './GameSoundButton';
import './game-table.css';

const iconPaths = {
  top: 'm3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5',
  history: 'M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6m3-5v5l4 2',
  guide: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-12a2.5 2.5 0 1 1 4.1 1.9c-1.2.9-1.6 1.4-1.6 2.6m0 3h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v5m0-8h.01',
  leave: 'M11 4H5v16h6m-1-8h10m-4-4 4 4-4 4',
  copy: 'M9 9h11v11H9zM15 5V4H4v11h1',
} as const;

function HeaderIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[name]} />
    </svg>
  );
}

interface HeaderAction {
  icon: 'top' | 'history';
  label: string;
  shortLabel?: string;
  onClick: () => void;
}

interface GameHeaderProps {
  title: string;
  room?: string;
  details?: string;
  connection?: ConnectionStatus;
  sticky?: boolean;
  sound?: boolean;
  action?: HeaderAction;
  onBack?: () => void;
  onCopy?: () => void;
  onInfo?: () => void;
  onLeave?: () => void;
  leaveLabel?: string;
  children?: ReactNode;
}

export function GameHeader({
  title, room, details, connection, sticky = false, sound = true, action,
  onBack, onCopy, onInfo, onLeave, leaveLabel = 'Keluar', children,
}: GameHeaderProps) {
  const connectionLabel = connection && {
    idle: 'Belum terhubung',
    connecting: 'Menghubungkan',
    connected: 'Terhubung',
    disconnected: 'Terputus',
    error: 'Koneksi bermasalah',
  }[connection];

  return (
    <header className={`game-header${sticky ? ' game-header-sticky' : ''}`}>
      <div className="game-header-bar">
        <div className="game-header-identity">
          <h1 className="game-header-title">
            {onBack
              ? <button type="button" onClick={onBack} title="Kembali ke katalog">{title}</button>
              : title}
          </h1>
          {(room || details || connectionLabel) && (
            <div className="game-header-meta" data-has-room={Boolean(room)}>
              {connectionLabel && (
                <span className="game-connection" data-connection={connection}
                  title={connectionLabel} role="img" aria-label={connectionLabel} />
              )}
              {room && (onCopy
                ? <button type="button" className="game-room-code" onClick={onCopy}
                    title="Salin link room" aria-label={`Salin link room ${room}`}>
                    {room}<HeaderIcon name="copy" />
                  </button>
                : <span className="game-room-code">{room}</span>)}
              {details && <span className="game-header-detail">{details}</span>}
            </div>
          )}
        </div>
        <div className="game-header-actions">
          {action && (
            <button type="button" className="game-header-action game-header-action-primary"
              onClick={action.onClick} aria-label={action.label} title={action.label}>
              <HeaderIcon name={action.icon} />
              <span className="game-header-long-label">{action.label}</span>
              {action.shortLabel && <span className="game-header-short-label">{action.shortLabel}</span>}
            </button>
          )}
          {onInfo && (
            <button type="button" className="game-header-action game-header-info" onClick={onInfo}
              aria-label="Info permainan" title="Info permainan">
              <HeaderIcon name="info" />
            </button>
          )}
          <GameGuideButton
            className={onInfo ? 'game-header-action game-header-guide-desktop' : 'game-header-action'}
            icon={<HeaderIcon name="guide" />}
          />
          {sound && <GameSoundButton className="game-header-action" />}
          {onLeave && (
            <button type="button" className="game-header-action game-header-leave" onClick={onLeave}
              aria-label={leaveLabel} title={leaveLabel}>
              <HeaderIcon name="leave" />
              <span>{leaveLabel}</span>
            </button>
          )}
        </div>
      </div>
      {children}
    </header>
  );
}
