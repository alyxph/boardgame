import type { ReactNode } from 'react';
import type { ConnectionStatus } from '../types/game';
import { GameGuideButton } from './GameGuide';
import { GameSoundButton } from './GameSoundButton';
import { gameCatalog, type SelectedGame } from './gameCatalog';
import './play-shell.css';

export type PlayMode = 'bot' | 'create' | 'join';

const modes = [
  { id: 'bot', title: 'Lawan Bot', detail: 'Latihan sendiri' },
  { id: 'create', title: 'Buat Room', detail: 'Undang teman' },
  { id: 'join', title: 'Gabung Room', detail: 'Pakai kode' },
] as const;

export function ModePicker({
  value,
  onChange,
  disabled,
}: {
  value: PlayMode;
  onChange: (mode: PlayMode) => void;
  disabled?: boolean;
}) {
  return (
    <div className="setup-modes" role="group" aria-label="Pilih cara bermain">
      {modes.map(({ id, title, detail }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          disabled={disabled}
          onClick={() => onChange(id)}
        >
          <span className="setup-mode-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              {id === 'bot' && <path d="M12 4v3m-5 0h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm2 6h.01m5.99 0h.01M2 12v3m20-3v3" />}
              {id === 'create' && <path d="M12 8v8m-4-4h8M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />}
              {id === 'join' && <path d="m10 14 4-4m-5 6-1 1a3.5 3.5 0 1 1-5-5l4-4a3.5 3.5 0 0 1 5 0m3 0 1-1a3.5 3.5 0 1 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" />}
            </svg>
          </span>
          <span className="setup-mode-title">{title}</span>
          <span className="setup-mode-detail">{detail}</span>
        </button>
      ))}
    </div>
  );
}

export function PlayNavigation() {
  return (
    <header className="play-nav">
      <div className="play-container play-nav-inner">
        <span className="play-brand">
          <span className="play-brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <strong>Meja Main</strong>
        </span>
        <GameGuideButton inInfo className="play-nav-guide" />
      </div>
    </header>
  );
}

export function PlaySetup({
  game,
  onBack,
  children,
}: {
  game: SelectedGame;
  onBack?: () => void;
  children: ReactNode;
}) {
  const info = gameCatalog[game];

  return (
    <div className="play-page">
      <PlayNavigation />

      <main className="play-container setup-layout">
        <section className={`setup-cover tone-${info.tone}`} aria-labelledby="setup-game-title">
          <img src={info.image} alt={info.alt} />
          <div className="setup-cover-copy">
            <span className="setup-category">{info.category} <span>·</span> {info.players}</span>
            <h1 id="setup-game-title">{info.title}</h1>
            <p>{info.description}</p>
          </div>
        </section>
        <section className="setup-panel" aria-labelledby="setup-title">
          <div className="flex items-start justify-between gap-2">
            <h2 id="setup-title">Pilih cara bermain</h2>
            <GameSoundButton light />
          </div>
          {children}
          {onBack && (
            <button type="button" className="play-panel-exit" onClick={onBack}>
              Keluar
            </button>
          )}
        </section>
      </main>
    </div>
  );
}

interface PlayWaitingRoomProps {
  game: SelectedGame;
  isBotRoom: boolean;
  roomCode?: string;
  connectionStatus?: ConnectionStatus;
  copiedField?: 'code' | 'link' | null;
  onCopyCode?: () => void;
  onCopyLink?: () => void;
  onLeaveRoom: () => void;
  leaveLabel: string;
  onBack?: () => void;
  panelTitle?: string;
  banner?: ReactNode;
  children: ReactNode;
}

export function PlayWaitingRoom({
  game,
  isBotRoom,
  roomCode,
  connectionStatus = 'connected',
  copiedField = null,
  onCopyCode,
  onCopyLink,
  onLeaveRoom,
  leaveLabel,
  onBack,
  panelTitle,
  banner,
  children,
}: PlayWaitingRoomProps) {
  const info = gameCatalog[game];
  const connectionLabel =
    connectionStatus === 'connected'
      ? 'Terhubung'
      : connectionStatus === 'connecting'
        ? 'Menghubungkan'
        : 'Terputus';

  return (
    <div className="play-page" data-game={game}>
      <PlayNavigation />

      {banner && <div className="play-container pt-4">{banner}</div>}

      <main className="play-container setup-layout">
        <section
          className={`setup-cover room-cover tone-${info.tone}`}
          aria-labelledby="room-game-title"
        >
          <img src={info.image} alt={info.alt} />
          <div className="setup-cover-copy room-cover-copy">
            <div className="room-cover-badges">
              <span className="setup-category">
                {info.category} <span>·</span> {info.players}
              </span>
              <span
                className="room-status-pill"
                data-status={isBotRoom ? 'connected' : connectionStatus}
                role="status"
              >
                {isBotRoom ? 'Mode Lawan Bot' : connectionLabel}
              </span>
            </div>

            <h1 id="room-game-title">{info.title}</h1>

            {!isBotRoom && roomCode ? (
              <div className="room-invite-box">
                <p className="room-invite-caption">Kode Room</p>
                <strong className="room-code-display">{roomCode}</strong>
                {(onCopyCode || onCopyLink) && (
                  <div className="room-invite-actions">
                    {onCopyCode && (
                      <button
                        type="button"
                        className="room-copy-code"
                        onClick={onCopyCode}
                      >
                        {copiedField === 'code' ? 'Kode Disalin' : 'Salin Kode'}
                      </button>
                    )}
                    {onCopyLink && (
                      <button
                        type="button"
                        className="room-copy-link"
                        onClick={onCopyLink}
                      >
                        {copiedField === 'link' ? 'Link Disalin' : 'Salin Link'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p>Atur opsi permainan dan pemain bot, lalu mulai bermain.</p>
            )}

            <div className="room-cover-footer">
              <button type="button" onClick={onLeaveRoom}>
                {leaveLabel}
              </button>
            </div>
          </div>
        </section>

        <section className="setup-panel room-panel" aria-labelledby="room-panel-title">
          <div className="flex items-start justify-between gap-2">
            <h2 id="room-panel-title">
              {panelTitle ?? (isBotRoom ? 'Pengaturan permainan' : 'Ruang tunggu')}
            </h2>
            <GameSoundButton light />
          </div>
          {children}
          {onBack && (
            <button type="button" className="play-panel-exit" onClick={onBack}>
              Keluar
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
