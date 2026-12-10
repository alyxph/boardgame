import { useEffect, useState } from 'react';

import { gameCatalog, type SelectedGame } from './gameCatalog';
import './play-shell.css';

export type { SelectedGame } from './gameCatalog';

const games = Object.keys(gameCatalog) as SelectedGame[];

interface HomeScreenProps {
  onSelectGame: (game: SelectedGame) => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function HomeScreen({ onSelectGame }: HomeScreenProps) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="play-page">
      <header className="play-nav">
        <div className="play-container play-nav-inner">
          <span className="play-brand">
            <span className="play-brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="play-brand-name">Meja Main</span>
          </span>
          <div className="play-nav-side">
            <span className="play-nav-count">{games.length} permainan</span>
            {installPrompt && !isInstalled && (
              <button className="play-install" type="button" onClick={handleInstallClick}>
                Pasang aplikasi
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="play-container play-home">
        <section className="play-hero" aria-labelledby="play-title">
          <div className="play-hero-copy">
            <p className="play-eyebrow">Ruang main digital</p>
            <h1 id="play-title">
              Meja sudah <em>siap</em>.<span className="play-hero-line">Tinggal pilih permainan.</span>
            </h1>
            <p className="play-hero-lede">
              {games.length} permainan papan, dari Sequence sampai Monopoli, dalam satu tempat.
              Lawan bot buat pemanasan, atau buat room dan ajak teman lewat kode.
            </p>
          </div>

          <div className="play-hero-art" aria-hidden="true">
            <figure className="play-cover play-cover-a">
              <img src="/images/uno-cover.svg" alt="" width="640" height="350" decoding="async" />
            </figure>
            <figure className="play-cover play-cover-b">
              <img src="/images/monopoly-cover.svg" alt="" width="640" height="350" decoding="async" />
            </figure>
            <figure className="play-cover play-cover-c">
              <img src="/images/sequence-cover.jpg" alt="" width="640" height="430" decoding="async" />
            </figure>
            <span className="play-art-tag">Meja 01</span>
            <span className="play-art-chip" />
            <span className="play-art-chip play-art-chip-alt" />
          </div>
        </section>

        <section className="play-shelf" aria-labelledby="play-list-title">
          <div className="play-shelf-head">
            <div>
              <p className="play-eyebrow">Katalog</p>
              <h2 id="play-list-title">Pilih permainan</h2>
            </div>
            <p className="play-shelf-note">
              Klik kartu untuk membuka meja. Semua permainan bisa dimainkan lawan bot
              atau bareng teman lewat kode room.
            </p>
          </div>

          <div className="play-cards">
            {games.map((game, index) => {
              const info = gameCatalog[game];
              return (
                <article key={game} className={`play-card tone-${info.tone}`}>
                  <div className="play-card-media">
                    <img
                      src={info.image}
                      alt={info.alt}
                      width="640"
                      height="400"
                      loading={index < 3 ? 'eager' : 'lazy'}
                      decoding="async"
                    />
                    <span className="play-card-index" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="play-card-body">
                    <div className="play-card-meta">
                      <span className="play-card-category">{info.category}</span>
                      <span className="play-card-players">{info.players}</span>
                    </div>
                    <h3>{info.title}</h3>
                    <p>{info.description}</p>
                    <span className="play-card-action" aria-hidden="true">
                      Buka meja
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </span>
                  </div>
                  <button
                    className="play-card-hit"
                    type="button"
                    aria-label={`Main ${info.title}`}
                    onClick={() => onSelectGame(game)}
                  />
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="play-footer">
        <div className="play-container play-footer-inner">
          <span>Meja Main</span>
          <span>Tanpa akun · tanpa unduhan</span>
        </div>
      </footer>
    </div>
  );
}
