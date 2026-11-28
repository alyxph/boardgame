import { GameGuideButton } from '../../../components/GameGuide';
import type { SushiSanitizedState } from '../types';

export type SushiLobbyMode = 'bot' | 'create' | 'join';

interface LobbyProps {
  mode: SushiLobbyMode;
  setMode: (mode: SushiLobbyMode) => void;
  playerName: string;
  setPlayerName: (name: string) => void;
  roomCode: string;
  setRoomCode: (code: string) => void;
  botCount: number;
  setBotCount: (count: number) => void;
  state: SushiSanitizedState | null;
  isHost: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
  onAddBot: () => void;
  onRemoveBot: (id: string) => void;
  onStart: () => void;
  onCopy: (value: string) => void;
  shareUrl: string;
}

export function Lobby(props: LobbyProps) {
  if (props.state?.phase === 'waiting') {
    return (
      <div className="min-h-screen bg-[#F4F6FA]">
        <LobbyHeader onBack={props.onBack} />
        <main className="mx-auto max-w-2xl px-4 py-7">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Room</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-black tracking-wider text-[#183B56]">{props.state.roomCode}</h2>
                {props.state.roomCode !== 'MODE-BOT' && <><button type="button" onClick={() => props.onCopy(props.state!.roomCode)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-[#183B56]">Salin Kode</button><button type="button" onClick={() => props.onCopy(props.shareUrl)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-[#183B56]">Salin Tautan</button></>}
              </div>
              <p className="mt-2 text-sm text-slate-600">Tunggu teman bergabung. Host dapat menambah Bot untuk mengisi kursi kosong.</p>
            </div>
            <div className="p-5">
              <div className="mb-3 flex items-center justify-between"><h3 className="font-extrabold text-[#183B56]">Pemain ({props.state.players.length}/5)</h3>{props.isHost && props.state.players.length < 5 && <button type="button" onClick={props.onAddBot} className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800">Tambah Bot</button>}</div>
              <div className="space-y-2">{props.state.players.map((player) => <div key={player.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5"><div><p className="text-sm font-bold text-[#183B56]">{player.name}{player.id === props.state!.myPlayerId ? ' (Anda)' : ''}</p><p className="text-xs text-slate-500">{player.isHost ? 'Host' : player.isBot ? 'Bot AI' : 'Pemain'}</p></div>{props.isHost && player.isBot && <button type="button" onClick={() => props.onRemoveBot(player.id)} className="text-xs font-bold text-red-700">Hapus</button>}</div>)}</div>
              {props.error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{props.error}</p>}
              <div className="mt-5">{props.isHost ? <button type="button" onClick={props.onStart} disabled={!props.state.canStart} className="w-full rounded-xl bg-[#183B56] py-3 text-sm font-bold text-white disabled:opacity-40">Mulai Permainan</button> : <p className="rounded-xl bg-slate-100 p-3 text-center text-sm font-semibold text-slate-600">Menunggu Host memulai permainan...</p>}</div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA]">
      <LobbyHeader onBack={props.onBack} />
      <main className="mx-auto max-w-lg px-4 py-7">
        <div className="mb-5 text-center"><h2 className="text-2xl font-black text-[#183B56]">Sushi Go!</h2><p className="mt-1 text-sm text-slate-600">Pilih kartu, oper tangan, dan kumpulkan kombinasi terbaik.</p></div>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">{([{ id: 'bot', label: 'Lawan Bot' }, { id: 'create', label: 'Buat Room' }, { id: 'join', label: 'Gabung' }] as const).map((item) => <button key={item.id} type="button" onClick={() => props.setMode(item.id)} className={`border-b-2 py-3 text-xs font-bold ${props.mode === item.id ? 'border-[#183B56] bg-white text-[#183B56]' : 'border-transparent text-slate-500'}`}>{item.label}</button>)}</div>
          <form onSubmit={(event) => { event.preventDefault(); props.onSubmit(); }} className="space-y-4 p-5">
            <div><label htmlFor="sushi-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Nama Pemain</label><input id="sushi-name" value={props.playerName} onChange={(event) => props.setPlayerName(event.target.value)} maxLength={20} placeholder={props.mode === 'bot' ? 'Anda (opsional)' : 'Masukkan nama Anda'} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#183B56]" /></div>
            {props.mode === 'join' && <div><label htmlFor="sushi-room" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Kode Room</label><input id="sushi-room" value={props.roomCode} onChange={(event) => props.setRoomCode(event.target.value.toUpperCase())} placeholder="SGO-4821" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold uppercase tracking-wider outline-none focus:ring-2 focus:ring-[#183B56]" /></div>}
            {props.mode === 'bot' && <div><label htmlFor="sushi-bots" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">Jumlah Lawan</label><select id="sushi-bots" value={props.botCount} onChange={(event) => props.setBotCount(Number(event.target.value))} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#183B56]"><option value={1}>1 Bot (2 pemain)</option><option value={2}>2 Bot (3 pemain)</option><option value={3}>3 Bot (4 pemain)</option><option value={4}>4 Bot (5 pemain)</option></select></div>}
            {props.error && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{props.error}</p>}
            <button type="submit" className="w-full rounded-xl bg-[#183B56] py-3 text-sm font-bold text-white">{props.mode === 'bot' ? 'Main Sekarang' : props.mode === 'create' ? 'Buat Room' : 'Gabung Room'}</button>
            <p className="text-center text-xs leading-relaxed text-slate-500">Berjalan langsung antar-browser dengan PeerJS. Host menjadi sumber kebenaran permainan.</p>
          </form>
        </section>
      </main>
    </div>
  );
}

function LobbyHeader({ onBack }: { onBack: () => void }) {
  return (
    <header className="bg-[#183B56] text-white">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <button type="button" onClick={onBack} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">Kembali</button>
        <div className="flex-1">
          <h1 className="font-extrabold">SUSHI GO!</h1>
          <p className="text-xs text-slate-300">2–5 Pemain · 3 Ronde · P2P + Bot</p>
        </div>
        <GameGuideButton />
      </div>
    </header>
  );
}
