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
            Meja Main
          </span>
          {installPrompt && !isInstalled && (
            <button className="play-install" type="button" onClick={handleInstallClick}>
              Pasang aplikasi
            </button>
          )}
        </div>
      </header>

      <main className="play-container play-home">
        <section className="play-hero" aria-labelledby="play-title">
          <div className="play-hero-art" aria-hidden="true">
            {Array.from({ length: 25 }, (_, index) => (
              <span key={index} data-chip={index % 6 === 0 ? 'amber' : [3, 8, 16, 21].includes(index) ? 'cream' : undefined} />
            ))}
          </div>
          <div className="max-w-[66%] max-sm:max-w-full">
            <h1 id="play-title">Mau main apa <em>hari ini?</em></h1>
            <p>Pilih permainan, latihan lawan bot, atau ajak teman masuk ke room yang sama.</p>
          </div>
        </section>

        <section aria-labelledby="play-list-title">
          <h2 id="play-list-title" className="play-list-heading">Pilih permainan</h2>
          <div className={`play-cards ${games.length > 3 ? 'play-cards-wide' : ''}`}>
            {games.map((game) => {
              const info = gameCatalog[game];
              return (
                <article key={game} className={`play-card tone-${info.tone}`}>
                  <img src={info.image} alt={info.alt} width="640" height="350" decoding="async" />
                  <div className="play-card-body">
                    <div className="play-card-meta">
                      <span>{info.category}</span>
                      <span>{info.players}</span>
                    </div>
                    <h3>{info.title}</h3>
                    <p>{info.description}</p>
                    <button className="play-action" type="button" onClick={() => onSelectGame(game)}>
                      Main {info.title}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
