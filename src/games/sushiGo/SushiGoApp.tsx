import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameGuideOnStart } from '../../components/GameGuide';
import type { ConnectionStatus } from '../../types/game';
import { getOrCreatePlayerId } from '../../network/roomCode';
import { Lobby, type SushiLobbyMode } from './components/Lobby';
import { GameTable } from './components/GameTable';
import { ScoreboardModal } from './components/ScoreboardModal';
import { SushiGoClient, SushiGoHost, buildSushiShareUrl, normalizeSushiRoomCode } from './p2pManager';
import type { SushiSanitizedState } from './types';

interface SushiGoAppProps { onBackToHome: () => void; initialRoomCode?: string; }

export function SushiGoApp({ onBackToHome, initialRoomCode = '' }: SushiGoAppProps) {
  const playerId = useRef(getOrCreatePlayerId());
  const hostRef = useRef<SushiGoHost | null>(null);
  const clientRef = useRef<SushiGoClient | null>(null);
  const [role, setRole] = useState<'host' | 'client' | null>(null);
  const [mode, setMode] = useState<SushiLobbyMode>(initialRoomCode ? 'join' : 'bot');
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [botCount, setBotCount] = useState(1);
  const [state, setState] = useState<SushiSanitizedState | null>(null);
  useGameGuideOnStart(Boolean(state && state.phase !== 'waiting' && state.phase !== 'gameOver'));
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [chopsticksMode, setChopsticksMode] = useState(false);

  const teardown = useCallback(() => {
    hostRef.current?.destroy();
    clientRef.current?.leaveRoom();
    hostRef.current = null;
    clientRef.current = null;
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  useEffect(() => {
    if (!state) return;
    const me = state.players.find((player) => player.id === state.myPlayerId);
    if (me?.hasPicked || state.phase !== 'picking') setSelectedIds([]);
    setSelectedIds((ids) => ids.filter((id) => state.myHand.some((card) => card.id === id)));
  }, [state]);

  const makeHost = () => {
    const host = new SushiGoHost({ onStatusChange: (next) => setStatus(next), onStateChange: (next) => { setState(next); setError(null); }, onError: setError });
    hostRef.current = host;
    setRole('host');
    return host;
  };

  const handleSubmit = () => {
    teardown();
    setError(null);
    const cleanName = playerName.trim() || (mode === 'bot' ? 'Anda' : '');
    if (!cleanName) { setError('Masukkan nama Anda terlebih dahulu.'); return; }
    if (mode === 'bot') {
      const host = makeHost();
      host.startLocal(playerId.current, cleanName);
      for (let index = 0; index < botCount; index += 1) host.addBot();
      host.startGame();
      return;
    }
    if (mode === 'create') {
      makeHost().startP2P(playerId.current, cleanName);
      return;
    }
    const normalized = normalizeSushiRoomCode(roomCode);
    if (!normalized) { setError('Kode room harus berformat SGO-4821.'); return; }
    const client = new SushiGoClient({ onStatusChange: (next) => setStatus(next), onStateChange: (next) => { setState(next); setError(null); }, onActionError: setError, onHostClosed: (reason) => { setError(reason); setState(null); } });
    clientRef.current = client;
    setRole('client');
    client.connect(normalized, playerId.current, cleanName);
  };

  const leave = () => {
    teardown();
    setState(null); setRole(null); setStatus('idle'); setError(null); setSelectedIds([]); setChopsticksMode(false);
  };
  const goHome = () => { teardown(); onBackToHome(); };

  const toggleCard = (id: string) => {
    const limit = chopsticksMode ? 2 : 1;
    setSelectedIds((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id].slice(-limit));
  };
  const toggleChopsticks = () => { setChopsticksMode((value) => !value); setSelectedIds([]); };
  const confirmPick = () => {
    if (!selectedIds.length) return;
    if (role === 'host') hostRef.current?.pick(selectedIds); else clientRef.current?.pick(selectedIds);
  };
  const shareUrl = useMemo(() => state ? buildSushiShareUrl(state.roomCode) : '', [state]);

  if (!state || state.phase === 'waiting') {
    return <Lobby mode={mode} setMode={(next) => { setMode(next); setError(null); }} playerName={playerName} setPlayerName={setPlayerName} roomCode={roomCode} setRoomCode={setRoomCode} botCount={botCount} setBotCount={setBotCount} state={state} isHost={role === 'host'} error={error} onBack={state ? leave : goHome} onSubmit={handleSubmit} onAddBot={() => hostRef.current?.addBot()} onRemoveBot={(id) => hostRef.current?.removeBot(id)} onStart={() => hostRef.current?.startGame()} onCopy={(value) => navigator.clipboard.writeText(value).catch(() => setError('Gagal menyalin.'))} shareUrl={shareUrl} />;
  }

  return <><GameTable state={state} connectionStatus={status} selectedIds={selectedIds} chopsticksMode={chopsticksMode} onToggleCard={toggleCard} onToggleChopsticks={toggleChopsticks} onConfirm={confirmPick} onLeave={leave} />{state.phase === 'roundScore' && <ScoreboardModal state={state} isHost={role === 'host'} onNext={() => hostRef.current?.nextRound()} />}{state.phase === 'gameOver' && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"><div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Permainan Selesai</p><h2 className="mt-2 text-2xl font-black text-[#183B56]">{state.winners.includes(state.myPlayerId) ? 'Anda Menang!' : `${state.players.filter((p) => state.winners.includes(p.id)).map((p) => p.name).join(' & ')} Menang`}</h2><div className="mt-5 space-y-2">{[...state.players].sort((a, b) => b.totalScore - a.totalScore).map((player, index) => <div key={player.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm"><span className="font-bold text-[#183B56]">{index + 1}. {player.name}</span><span className="font-black">{player.totalScore} poin</span></div>)}</div><button type="button" onClick={leave} className="mt-5 w-full rounded-xl bg-[#183B56] py-3 text-sm font-bold text-white">Kembali ke Lobby</button></div></div>}</>;
}
