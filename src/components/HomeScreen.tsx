import { useEffect, useState } from 'react';

export type SelectedGame = 'sequence' | 'guesswho' | 'domino' | 'marrakech';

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
    <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
      <header className="bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">KOLEKSI BOARD GAME</h1>
            <p className="text-xs text-slate-300">
              Main Sendiri Lawan Bot AI atau Mabar Online P2P Tanpa Server
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {installPrompt && !isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#1D74F5] hover:bg-[#155CC9] text-white shadow-xs transition-colors"
              >
                Install App
              </button>
            )}
            <span className="hidden sm:inline-block text-xs font-medium px-2.5 py-1 rounded bg-white/10 text-slate-100">
              100% Client-Side
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 sm:py-10 space-y-6">
        <div className="text-center max-w-xl mx-auto space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B56]">
            Mau main apa hari ini?
          </h2>
          <p className="text-sm text-slate-600">
            Pilih permainan papan favorit Anda. Bagikan kode room ke teman untuk mabar, atau
            langsung uji strategi melawan Bot AI.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl mx-auto">
          {/* Kartu Game 1: Sequence */}
          <article className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#102A43] overflow-hidden">
              <img
                src="/images/sequence-cover.jpg"
                alt="Foto papan permainan Sequence di atas meja kayu"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#183B56]">Sequence</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#183B56]">
                      2–12 Pemain
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                      P2P + Bot
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Susun 5 chip sejajar secara horizontal, vertikal, atau diagonal pada papan
                  10×10 menggunakan strategi kartu remi dan kartu Jack.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectGame('sequence')}
                className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] text-white text-sm font-bold py-2.5 px-4 transition-colors"
              >
                Main Sequence
              </button>
            </div>
          </article>

          {/* Kartu Game 2: Guess Who? (Tebak Siapa) */}
          <article className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#1D74F5] overflow-hidden">
              <img
                src="/images/guess-who-cover.jpg"
                alt="Foto papan permainan Guess Who? (Tebak Siapa) biru plastik di atas meja kayu"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#183B56]">
                    Tebak Siapa (Guess Who?)
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#183B56]">
                      2 Pemain
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                      P2P + Bot
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Ajukan pertanyaan Ya/Tidak seputar ciri wajah, tutup jendela karakter yang tidak
                  cocok, dan tebak kartu rahasia lawan lebih dulu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectGame('guesswho')}
                className="w-full min-h-[44px] rounded-xl bg-[#1D74F5] hover:bg-[#155CC9] text-white text-sm font-bold py-2.5 px-4 transition-colors"
              >
                Main Tebak Siapa
              </button>
            </div>
          </article>

          {/* Kartu Game 3: Domino */}
          <article className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#102A43] overflow-hidden">
              <img
                src="/images/domino-cover.jpg"
                alt="Foto kartu permainan Domino klasik di atas matras meja"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#183B56]">Domino</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#183B56]">
                      Solo &amp; 2v2
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                      P2P + Bot
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Sambungkan kartu domino Double-Six di meja dalam mode Solo 2–4 pemain atau adu
                  strategi berpasangan Tim 2 vs 2.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectGame('domino')}
                className="w-full min-h-[44px] rounded-xl bg-[#15803D] hover:bg-[#0B5226] text-white text-sm font-bold py-2.5 px-4 transition-colors"
              >
                Main Domino
              </button>
            </div>
          </article>

          {/* Kartu Game 4: Marrakech */}
          <article className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#7C2D12] overflow-hidden">
              <img
                src="/images/marrakech-cover.jpg"
                alt="Foto papan permainan Marrakech dengan hamparan karpet pasar warna-warni"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#183B56]">Marrakech</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#183B56]">
                      2–4 Pemain
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                      P2P + Bot
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Arahkan Assam di papan pasar 7×7, hindari sewa klaster karpet lawan, dan hamparkan
                  karpet terbaik untuk mengumpulkan Dirham terbanyak.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectGame('marrakech')}
                className="w-full min-h-[44px] rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold py-2.5 px-4 transition-colors"
              >
                Main Marrakech
              </button>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
