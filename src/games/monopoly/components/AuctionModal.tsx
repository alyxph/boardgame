import { BOARD_TILES } from '../boardData';
import type { MonopolySanitizedState } from '../types';

interface AuctionModalProps {
  gameState: MonopolySanitizedState;
  onBid: (amount: number) => void;
  onPass: () => void;
}

export function AuctionModal({ gameState, onBid, onPass }: AuctionModalProps) {
  if (gameState.phase !== 'playing' || gameState.turnStage !== 'auction' || !gameState.auction) {
    return null;
  }

  const auction = gameState.auction;
  const tile = BOARD_TILES[auction.tileIndex];
  const currentBidderId = auction.activeBidderIds[auction.turnBidderIndex];
  const currentBidder = gameState.players.find((p) => p.id === currentBidderId);
  const highestBidder = auction.highestBidderId
    ? gameState.players.find((p) => p.id === auction.highestBidderId)
    : null;
  const myPlayer = gameState.players.find((p) => p.id === gameState.myPlayerId);
  const isMyBidTurn = currentBidderId === gameState.myPlayerId;
  const minBid = auction.highestBidderId ? auction.currentBid + 10 : 10;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnp-auction-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
        <div className="text-center">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-xs font-extrabold uppercase text-amber-800">
            Lelang Properti
          </span>
          <h2 id="mnp-auction-title" className="mt-1.5 text-xl font-black text-slate-900">
            {tile?.name}
          </h2>
          <p className="text-xs text-slate-500">Harga resmi: ${tile?.price}</p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
          <div className="text-xs text-slate-500">Tawaran Tertinggi Saat Ini</div>
          <div className="text-2xl font-black text-emerald-700">
            ${auction.currentBid}
          </div>
          <div className="text-xs font-bold text-slate-700 mt-0.5">
            {highestBidder ? `oleh ${highestBidder.name}` : 'Belum ada penawar'}
          </div>
        </div>

        {isMyBidTurn ? (
          <div className="space-y-2">
            <p className="text-xs font-bold text-center text-slate-700">
              Giliran Anda menawar (Kas: ${myPlayer?.cash ?? 0})
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[10, 50, 100].map((inc) => {
                const targetAmount = auction.highestBidderId
                  ? auction.currentBid + inc
                  : inc;
                const disabled = (myPlayer?.cash ?? 0) < targetAmount;
                return (
                  <button
                    key={inc}
                    type="button"
                    disabled={disabled}
                    onClick={() => onBid(targetAmount)}
                    className="min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Tawar ${targetAmount}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onPass}
              className="w-full min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700 cursor-pointer"
            >
              Mundur dari Lelang (Minimal ${minBid})
            </button>
          </div>
        ) : (
          <p className="text-center text-sm font-semibold text-slate-600 py-2">
            Menunggu penawaran dari <strong>{currentBidder?.name}</strong>...
          </p>
        )}
      </div>
    </div>
  );
}
