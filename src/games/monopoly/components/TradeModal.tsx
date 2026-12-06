import { useEffect, useState } from 'react';
import { BOARD_TILES } from '../boardData';
import type { MonopolySanitizedState, TradeOffer } from '../types';

interface TradeModalProps {
  open: boolean;
  gameState: MonopolySanitizedState;
  onClose: () => void;
  onProposeTrade: (offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>) => void;
  onRespondTrade: (accept: boolean) => void;
  onCancelTrade: () => void;
}

export function TradeModal({
  open,
  gameState,
  onClose,
  onProposeTrade,
  onRespondTrade,
  onCancelTrade,
}: TradeModalProps) {
  const opponents = gameState.players.filter(
    (p) => !p.bankrupt && p.id !== gameState.myPlayerId,
  );
  const [targetId, setTargetId] = useState(opponents[0]?.id ?? '');
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerTiles, setOfferTiles] = useState<number[]>([]);
  const [requestTiles, setRequestTiles] = useState<number[]>([]);

  useEffect(() => {
    if (!opponents.some((o) => o.id === targetId) && opponents[0]) {
      setTargetId(opponents[0].id);
      setRequestTiles([]);
    }
  }, [opponents, targetId]);

  const pending = gameState.pendingTrade;
  const isIncoming = Boolean(pending && pending.toPlayerId === gameState.myPlayerId);
  const isOutgoing = Boolean(pending && pending.fromPlayerId === gameState.myPlayerId);

  if (!open && !isIncoming) return null;

  if (pending && (isIncoming || isOutgoing || open)) {
    const fromP = gameState.players.find((p) => p.id === pending.fromPlayerId);
    const toP = gameState.players.find((p) => p.id === pending.toPlayerId);

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mnp-trade-pending-title"
      >
        <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
          <h2 id="mnp-trade-pending-title" className="text-lg font-black text-slate-900">
            Tawaran Tukar Aset
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            <strong>{fromP?.name}</strong> menawarkan kesepakatan kepada{' '}
            <strong>{toP?.name}</strong>:
          </p>

          <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1">
              <div className="font-extrabold text-emerald-900">
                Dari {fromP?.name}:
              </div>
              {pending.offerCash > 0 && <div>Kas: ${pending.offerCash}</div>}
              {pending.offerTileIndices.map((idx) => (
                <div key={idx}>• {BOARD_TILES[idx]?.name}</div>
              ))}
              {pending.offerCash === 0 && pending.offerTileIndices.length === 0 && (
                <div className="text-slate-400">Tidak ada</div>
              )}
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
              <div className="font-extrabold text-amber-900">
                Dari {toP?.name}:
              </div>
              {pending.requestCash > 0 && <div>Kas: ${pending.requestCash}</div>}
              {pending.requestTileIndices.map((idx) => (
                <div key={idx}>• {BOARD_TILES[idx]?.name}</div>
              ))}
              {pending.requestCash === 0 && pending.requestTileIndices.length === 0 && (
                <div className="text-slate-400">Tidak ada</div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {isIncoming && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onRespondTrade(true);
                    onClose();
                  }}
                  className="min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-extrabold text-white cursor-pointer"
                >
                  Terima Tukar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRespondTrade(false);
                    onClose();
                  }}
                  className="min-h-11 rounded-xl bg-red-600 hover:bg-red-700 font-extrabold text-white cursor-pointer"
                >
                  Tolak
                </button>
              </div>
            )}

            {isOutgoing && (
              <button
                type="button"
                onClick={() => {
                  onCancelTrade();
                  onClose();
                }}
                className="min-h-11 rounded-xl bg-red-600 hover:bg-red-700 font-extrabold text-white cursor-pointer"
              >
                Batalkan Tawaran
              </button>
            )}

            {!isIncoming && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-xl border border-slate-300 bg-white font-bold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const myPlayer = gameState.players.find((p) => p.id === gameState.myPlayerId);
  const targetPlayer = opponents.find((p) => p.id === targetId);
  const myTiles = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === gameState.myPlayerId)
    .map(([idx]) => Number(idx));
  const targetTiles = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === targetId)
    .map(([idx]) => Number(idx));

  const toggle = (list: number[], setList: (next: number[]) => void, idx: number) => {
    setList(list.includes(idx) ? list.filter((x) => x !== idx) : [...list, idx]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnp-trade-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h2 id="mnp-trade-title" className="text-lg font-black text-slate-900">
            Ajukan Tukar Aset
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto space-y-4 pr-1 text-xs sm:text-sm">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Pilih Lawan Tukar
            </label>
            <select
              value={targetId}
              onChange={(e) => {
                setTargetId(e.target.value);
                setRequestTiles([]);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800"
            >
              {opponents.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} (Kas ${o.cash})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Penawaran saya */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="font-extrabold text-slate-900">
                Anda Tawarkan (Kas ${myPlayer?.cash ?? 0})
              </div>
              <label className="block text-xs text-slate-600">
                Uang ($):
                <input
                  type="number"
                  min={0}
                  max={myPlayer?.cash ?? 0}
                  step={10}
                  value={offerCash}
                  onChange={(e) => setOfferCash(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                />
              </label>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {myTiles.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum punya properti</p>
                ) : (
                  myTiles.map((idx) => (
                    <label key={idx} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={offerTiles.includes(idx)}
                        onChange={() => toggle(offerTiles, setOfferTiles, idx)}
                      />
                      <span>{BOARD_TILES[idx]?.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* Permintaan dari lawan */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="font-extrabold text-slate-900">
                Anda Minta (Kas ${targetPlayer?.cash ?? 0})
              </div>
              <label className="block text-xs text-slate-600">
                Uang ($):
                <input
                  type="number"
                  min={0}
                  max={targetPlayer?.cash ?? 0}
                  step={10}
                  value={requestCash}
                  onChange={(e) => setRequestCash(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                />
              </label>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {targetTiles.length === 0 ? (
                  <p className="text-xs text-slate-400">Lawan belum punya properti</p>
                ) : (
                  targetTiles.map((idx) => (
                    <label key={idx} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requestTiles.includes(idx)}
                        onChange={() => toggle(requestTiles, setRequestTiles, idx)}
                      />
                      <span>{BOARD_TILES[idx]?.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded-xl border border-slate-300 bg-white font-bold text-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!targetId}
            onClick={() => {
              onProposeTrade({
                toPlayerId: targetId,
                offerCash,
                requestCash,
                offerTileIndices: offerTiles,
                requestTileIndices: requestTiles,
              });
              setOfferCash(0);
              setRequestCash(0);
              setOfferTiles([]);
              setRequestTiles([]);
              onClose();
            }}
            className="flex-1 min-h-11 rounded-xl bg-[#14352A] hover:bg-[#0f2920] font-extrabold text-white cursor-pointer"
          >
            Kirim Tawaran
          </button>
        </div>
      </div>
    </div>
  );
}
