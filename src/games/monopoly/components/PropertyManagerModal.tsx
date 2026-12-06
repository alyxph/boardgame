import { BOARD_TILES, COLOR_GROUP_META } from '../boardData';
import { getBuildingLabel, ownsFullColorGroup } from '../rules';
import type { MonopolySanitizedState } from '../types';

interface PropertyManagerModalProps {
  open: boolean;
  gameState: MonopolySanitizedState;
  isMyTurn: boolean;
  onClose: () => void;
  onBuildHouse: (tileIndex: number) => void;
  onSellHouse: (tileIndex: number) => void;
  onMortgage: (tileIndex: number) => void;
  onUnmortgage: (tileIndex: number) => void;
}

export function PropertyManagerModal({
  open,
  gameState,
  isMyTurn,
  onClose,
  onBuildHouse,
  onSellHouse,
  onMortgage,
  onUnmortgage,
}: PropertyManagerModalProps) {
  if (!open) return null;

  const myProps = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === gameState.myPlayerId)
    .map(([idxStr, own]) => ({
      index: Number(idxStr),
      tile: BOARD_TILES[Number(idxStr)],
      own,
    }))
    .sort((a, b) => a.index - b.index);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnp-props-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 max-h-[88dvh] flex flex-col">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 id="mnp-props-title" className="text-lg font-black text-slate-900">
              Kelola Properti Anda ({myProps.length})
            </h2>
            <p className="text-xs text-slate-500">
              {isMyTurn
                ? 'Bangun/jual rumah merata atau gadai properti untuk mencari dana.'
                : 'Aksi bangun, jual, atau gadai hanya aktif saat giliran Anda.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1">
          {myProps.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Anda belum memiliki properti apa pun.
            </p>
          ) : (
            myProps.map(({ index, tile, own }) => {
              const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
              const hasMonopoly = Boolean(
                tile.group &&
                  ownsFullColorGroup(gameState, gameState.myPlayerId, tile.group),
              );
              return (
                <div
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      style={{ backgroundColor: groupMeta?.color ?? '#334155' }}
                      className="h-8 w-2.5 rounded-full shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate">
                        {tile.name}
                        {gameState.festivalTileIndex === index && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                            Festival ×{gameState.festivalMultiplier}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        {own.mortgaged
                          ? 'Tergadai'
                          : tile.kind === 'property'
                            ? own.houses === 5
                              ? `🏛️ Landmark (${tile.landmarkName ?? tile.name})`
                              : getBuildingLabel(own.houses)
                            : tile.kind === 'railroad'
                              ? 'Pulau Wisata'
                              : 'Utilitas'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isMyTurn && tile.kind === 'property' && hasMonopoly && own.houses < 5 && (
                      <button
                        type="button"
                        onClick={() => onBuildHouse(index)}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-xs font-extrabold text-white cursor-pointer"
                      >
                        +Bangun (${tile.houseCost})
                      </button>
                    )}
                    {isMyTurn && tile.kind === 'property' && own.houses > 0 && (
                      <button
                        type="button"
                        onClick={() => onSellHouse(index)}
                        className="rounded-lg bg-amber-400 hover:bg-amber-300 px-2.5 py-1 text-xs font-extrabold text-slate-950 cursor-pointer"
                      >
                        Jual (+${Math.floor((tile.houseCost ?? 0) / 2)})
                      </button>
                    )}
                    {isMyTurn &&
                      (!own.mortgaged ? (
                        <button
                          type="button"
                          onClick={() => onMortgage(index)}
                          className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Gadai (+${Math.floor((tile.price ?? 0) / 2)})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUnmortgage(index)}
                          className="rounded-lg bg-sky-600 hover:bg-sky-700 px-2.5 py-1 text-xs font-extrabold text-white cursor-pointer"
                        >
                          Tebus (${Math.ceil((tile.price ?? 0) * 0.55)})
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          Selesai
        </button>
      </div>
    </div>
  );
}
