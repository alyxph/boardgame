import { BOARD_TILES, COLOR_GROUP_META } from '../boardData';
import {
  calculateRent,
  getBuildingLabel,
  getTakeoverCost,
  ownsFullColorGroup,
} from '../rules';
import type { MonopolySanitizedState } from '../types';
import { LandmarkIcon } from './MonopolyIcons';
import { TileIllustrationSvg } from './TileIllustrationSvg';

interface TileDetailModalProps {
  tileIndex: number | null;
  gameState: MonopolySanitizedState;
  isMyTurn: boolean;
  onClose: () => void;
  onBuildHouse: (tileIndex: number) => void;
  onSellHouse: (tileIndex: number) => void;
  onMortgage: (tileIndex: number) => void;
  onUnmortgage: (tileIndex: number) => void;
}

export function TileDetailModal({
  tileIndex,
  gameState,
  isMyTurn,
  onClose,
  onBuildHouse,
  onSellHouse,
  onMortgage,
  onUnmortgage,
}: TileDetailModalProps) {
  if (tileIndex === null) return null;
  const tile = BOARD_TILES[tileIndex];
  if (!tile) return null;

  const own = gameState.properties[tileIndex] ?? null;
  const owner = own
    ? gameState.players.find((p) => p.id === own.ownerId) ?? null
    : null;
  const isMine = own?.ownerId === gameState.myPlayerId;
  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  const hasMonopoly = Boolean(
    tile.group && isMine && ownsFullColorGroup(gameState, gameState.myPlayerId, tile.group),
  );
  const canManage = isMyTurn && isMine && gameState.phase === 'playing';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnp-tile-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white overflow-hidden shadow-2xl border border-slate-200">
        {groupMeta ? (
          <div
            style={{ backgroundColor: groupMeta.color, color: groupMeta.textColor }}
            className="px-5 py-3 flex items-center justify-between"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                Grup {groupMeta.label}
              </div>
              <h2 id="mnp-tile-title" className="text-xl font-black">
                {tile.name}
              </h2>
              {tile.landmarkName && (
                <div className="text-[11px] font-bold opacity-90 inline-flex items-center gap-1">
                  <LandmarkIcon className="w-3 h-3" />
                  <span>Landmark: {tile.landmarkName}</span>
                </div>
              )}
            </div>
            {tile.price && <span className="text-lg font-black">${tile.price}</span>}
          </div>
        ) : (
          <div className="px-5 py-3 bg-[#14352A] text-white flex items-center justify-between">
            <h2 id="mnp-tile-title" className="text-xl font-black">
              {tile.name}
            </h2>
            {tile.price && <span className="text-lg font-black">${tile.price}</span>}
          </div>
        )}

        <div className="p-5 space-y-4 text-sm text-slate-700">
          <TileIllustrationSvg
            tile={tile}
            houses={own?.houses ?? 0}
            className="w-full h-28 rounded-xl border border-slate-200"
          />

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 border border-slate-200">
            <span className="font-semibold text-slate-600">Status Kepemilikan</span>
            <span className="font-extrabold text-slate-900">
              {owner
                ? `${owner.name}${own?.mortgaged ? ' (Digadai)' : ''}`
                : tile.price
                  ? 'Belum Dimiliki'
                  : 'Petak Umum'}
            </span>
          </div>

          {tile.kind === 'property' && tile.rents && (
            <div className="space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span>Tanah Kosong / Monopoli</span>
                <span className="font-bold">
                  ${tile.rents[0]} / ${tile.rents[0] * 2}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Villa / Gedung</span>
                <span className="font-bold">
                  ${tile.rents[1]} / ${tile.rents[2]}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Hotel / Grand Hotel</span>
                <span className="font-bold">
                  ${tile.rents[3]} / ${tile.rents[4]}
                </span>
              </div>
              <div className="flex justify-between text-amber-700 font-extrabold">
                <span className="inline-flex items-center gap-1">
                  <LandmarkIcon className="w-3.5 h-3.5" />
                  <span>Sewa Landmark</span>
                </span>
                <span>${tile.rents[5]}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200">
                <span>Biaya per Tingkat Bangunan</span>
                <span className="font-bold">${tile.houseCost}</span>
              </div>
              {own && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Status Bangunan</span>
                  <span>
                    {own.houses === 5
                      ? `Landmark (${tile.landmarkName ?? 'Kebal Ambil Alih'})`
                      : getBuildingLabel(own.houses)}
                  </span>
                </div>
              )}
              {own && !own.mortgaged && (
                <div className="flex justify-between text-slate-700 font-semibold">
                  <span>Sewa Aktif Saat Ini</span>
                  <span className="font-extrabold text-emerald-700">
                    ${calculateRent(gameState, tile.index, 7)}
                    {gameState.festivalTileIndex === tile.index
                      ? ` (Festival ×${gameState.festivalMultiplier})`
                      : ''}
                  </span>
                </div>
              )}
              {own && !own.mortgaged && own.houses < 5 && (
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>Biaya Ambil Alih Lawan</span>
                  <span className="font-bold">${getTakeoverCost(tile, own)}</span>
                </div>
              )}
            </div>
          )}

          {tile.kind === 'railroad' && (
            <div className="space-y-1 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span>1 Pulau Wisata</span>
                <span className="font-bold">$25</span>
              </div>
              <div className="flex justify-between">
                <span>2 / 3 / 4 Pulau Wisata</span>
                <span className="font-bold">$50 / $100 / $200</span>
              </div>
            </div>
          )}

          {tile.kind === 'utility' && (
            <p className="text-xs sm:text-sm text-slate-600">
              Sewa sebesar <strong>4× angka dadu</strong> (jika memiliki 1 utilitas) atau{' '}
              <strong>10× angka dadu</strong> (jika memiliki PLN & PDAM).
            </p>
          )}

          {tile.price && (
            <div className="flex justify-between text-xs text-slate-500 pt-1 border-t border-slate-200">
              <span>Nilai Gadai (+kas)</span>
              <span>${Math.floor(tile.price / 2)} · Tebus ${Math.ceil(tile.price * 0.55)}</span>
            </div>
          )}

          {canManage && own && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              {tile.kind === 'property' && hasMonopoly && own.houses < 5 && (
                <button
                  type="button"
                  onClick={() => onBuildHouse(tileIndex)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2 px-3 text-xs font-extrabold text-white cursor-pointer"
                >
                  + Bangun (${tile.houseCost})
                </button>
              )}
              {tile.kind === 'property' && own.houses > 0 && (
                <button
                  type="button"
                  onClick={() => onSellHouse(tileIndex)}
                  className="rounded-xl bg-amber-500 hover:bg-amber-600 py-2 px-3 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  Jual Bangunan (+${Math.floor((tile.houseCost ?? 0) / 2)})
                </button>
              )}
              {!own.mortgaged ? (
                <button
                  type="button"
                  onClick={() => onMortgage(tileIndex)}
                  className="rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 py-2 px-3 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Gadai (+${Math.floor((tile.price ?? 0) / 2)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUnmortgage(tileIndex)}
                  className="rounded-xl bg-sky-600 hover:bg-sky-700 py-2 px-3 text-xs font-extrabold text-white cursor-pointer"
                >
                  Tebus (${Math.ceil((tile.price ?? 0) * 0.55)})
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
