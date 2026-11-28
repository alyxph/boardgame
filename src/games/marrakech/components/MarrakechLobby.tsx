import type { FormEvent } from 'react';
import { GameGuideButton } from '../../../components/GameGuide';
import type { ConnectionStatus } from '../../../types/game';

interface MarrakechLobbyProps {
  lobbyMode: 'bot' | 'create' | 'join';
  onLobbyModeChange: (mode: 'bot' | 'create' | 'join') => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCodeInput: string;
  onRoomCodeChange: (code: string) => void;
  botCount: number;
  onBotCountChange: (count: number) => void;
  fastModeForTwo: boolean;
  onFastModeChange: (fast: boolean) => void;
  connectionStatus: ConnectionStatus;
  statusDetail: string;
  errorMessage: string | null;
  hostClosedInfo: { reason: string; canRetry: boolean } | null;
  onManualReconnect: () => void;
  onSubmitBot: (e: FormEvent) => void;
  onSubmitCreate: (e: FormEvent) => void;
  onSubmitJoin: (e: FormEvent) => void;
  onGoHome: () => void;
}

export function MarrakechLobby({
  lobbyMode,
  onLobbyModeChange,
  playerName,
  onPlayerNameChange,
  roomCodeInput,
  onRoomCodeChange,
  botCount,
  onBotCountChange,
  fastModeForTwo,
  onFastModeChange,
  connectionStatus,
  statusDetail,
  errorMessage,
  hostClosedInfo,
  onManualReconnect,
  onSubmitBot,
  onSubmitCreate,
  onSubmitJoin,
  onGoHome,
}: MarrakechLobbyProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
      <header className="bg-[#183B56] text-white border-b border-[#122D42]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onGoHome}
              className="text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors"
            >
              ← Beranda
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">MARRAKECH</h1>
              <p className="text-[11px] text-slate-300">
                Papan Pasar 7×7 • 2–4 Pemain P2P + Bot AI
              </p>
            </div>
          </div>
          <GameGuideButton />
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-6 sm:py-8 space-y-5">
        {hostClosedInfo && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-800 space-y-2">
            <p className="font-semibold">{hostClosedInfo.reason}</p>
            {hostClosedInfo.canRetry && (
              <button
                type="button"
                onClick={onManualReconnect}
                className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
              >
                Coba Sambung Ulang
              </button>
            )}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">
            {(
              [
                { id: 'bot', label: 'Main vs Bot' },
                { id: 'create', label: 'Buat Room' },
                { id: 'join', label: 'Gabung Room' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onLobbyModeChange(tab.id)}
                className={[
                  'py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors',
                  lobbyMode === tab.id
                    ? 'border-[#183B56] text-[#183B56] bg-white'
                    : 'border-transparent text-slate-500 hover:text-[#183B56]',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={
              lobbyMode === 'bot'
                ? onSubmitBot
                : lobbyMode === 'create'
                  ? onSubmitCreate
                  : onSubmitJoin
            }
            className="p-5 space-y-4"
          >
            <div>
              <label
                htmlFor="mrk-player-name"
                className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Nama Pemain
              </label>
              <input
                id="mrk-player-name"
                type="text"
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                maxLength={20}
                placeholder={lobbyMode === 'bot' ? 'Misal: Andi (opsional)' : 'Masukkan nama Anda'}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#183B56] focus:outline-none focus:ring-2 focus:ring-[#183B56]"
              />
            </div>

            {lobbyMode === 'join' ? (
              <div>
                <label
                  htmlFor="mrk-room-code"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Kode Room Marrakech
                </label>
                <input
                  id="mrk-room-code"
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => onRoomCodeChange(e.target.value.toUpperCase())}
                  placeholder="Contoh: MRK-4821"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase text-[#183B56] focus:outline-none focus:ring-2 focus:ring-[#183B56]"
                />
              </div>
            ) : (
              <>
                {lobbyMode === 'bot' && (
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                      Jumlah Lawan Bot AI
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => onBotCountChange(cnt)}
                          className={[
                            'py-2 rounded-xl border text-xs font-bold transition-colors',
                            botCount === cnt
                              ? 'bg-[#183B56] border-[#183B56] text-white'
                              : 'bg-white border-slate-300 text-[#183B56] hover:bg-slate-50',
                          ].join(' ')}
                        >
                          {cnt} Bot ({cnt + 1}P)
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fastModeForTwo}
                    onChange={(e) => onFastModeChange(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#183B56] focus:ring-[#183B56]"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    <strong className="text-[#183B56] block">Mode Cepat 2 Pemain (15 Karpet)</strong>
                    Jika bermain berdua, gunakan 15 karpet per pemain (bawaan resmi 24 karpet).
                  </span>
                </label>
              </>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium"
              >
                {errorMessage}
              </p>
            )}

            {connectionStatus === 'connecting' && (
              <p className="text-xs text-slate-600 font-medium text-center">
                {statusDetail || 'Menghubungkan...'}
              </p>
            )}

            <button
              type="submit"
              disabled={connectionStatus === 'connecting'}
              className="w-full min-h-[44px] rounded-xl bg-[#183B56] hover:bg-[#122D42] disabled:opacity-60 text-white text-sm font-bold py-2.5 px-4 transition-colors"
            >
              {lobbyMode === 'bot'
                ? `Mulai Main vs ${botCount} Bot`
                : lobbyMode === 'create'
                  ? 'Buat Room Marrakech'
                  : 'Gabung ke Room'}
            </button>
          </form>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
            Ringkasan Aturan Resmi Marrakech
          </h2>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
            <li>
              Modal awal <strong>30 Dirham</strong>. Jumlah karpet: 2P (24 / 15 cepat), 3P (15),
              4P (12).
            </li>
            <li>
              <strong>4 Fase Giliran:</strong> Arahkan Assam (tidak boleh putar balik 180°), lempar
              dadu <code>[1, 2, 2, 3, 3, 4]</code>, bayar sewa sebesar klaster karpet lawan yang
              terhubung ortogonal, lalu pasang 1 karpet 1×2 di sebelah Assam.
            </li>
            <li>
              Karpet tidak boleh menimpa Assam dan dilarang menutupi kedua petak milik satu karpet
              yang sama sekaligus. Skor akhir = Dirham + petak karpet terlihat di papan.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
