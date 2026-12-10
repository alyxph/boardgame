import { useEffect, useState } from 'react';
import { BOARD_TILES, COLOR_GROUP_META } from '../boardData';
import {
  JAIL_FINE,
  calculateRent,
  getBuildingLabel,
  getMinNextUpgradeTarget,
  getTakeoverCost,
  getUpgradeCost,
} from '../rules';
import type { MonopolySanitizedState } from '../types';
import { FestivalIcon, LandmarkIcon, LockIcon } from './MonopolyIcons';
import { TileIllustrationSvg } from './TileIllustrationSvg';

interface LandingEventCardModalProps {
  open: boolean;
  gameState: MonopolySanitizedState;
  onClose: () => void;
  onRollDice: () => void;
  onBuyProperty: (buildLevel?: number) => void;
  onDeclineProperty: () => void;
  onUpgradeProperty: (targetLevel: number) => void;
  onSkipUpgrade: () => void;
  onTakeoverProperty: () => void;
  onDeclineTakeover: () => void;
  onSelectFestival: (tileIndex: number) => void;
  onSkipFestival: () => void;
  onPayJailFine: () => void;
  onUseJailCard: () => void;
  onPayDebt: () => void;
  onDeclareBankruptcy: () => void;
  onOpenProperties: () => void;
  onEndTurn: () => void;
}

export function LandingEventCardModal({
  open,
  gameState,
  onClose,
  onRollDice,
  onBuyProperty,
  onDeclineProperty,
  onUpgradeProperty,
  onSkipUpgrade,
  onTakeoverProperty,
  onDeclineTakeover,
  onSelectFestival,
  onSkipFestival,
  onPayJailFine,
  onUseJailCard,
  onPayDebt,
  onDeclareBankruptcy,
  onOpenProperties,
  onEndTurn,
}: LandingEventCardModalProps) {
  const [buyBuildLevel, setBuyBuildLevel] = useState(0);

  const activePlayer = gameState.players[gameState.currentTurnIndex] ?? null;
  const tile = activePlayer ? BOARD_TILES[activePlayer.position] ?? null : null;

  useEffect(() => {
    setBuyBuildLevel(0);
  }, [open, tile?.index, gameState.turnStage]);

  if (!open || gameState.phase !== 'playing') return null;
  if (!activePlayer || activePlayer.id !== gameState.myPlayerId) return null;
  if (!tile) return null;

  const own = gameState.properties[tile.index] ?? null;
  const owner = own
    ? gameState.players.find((p) => p.id === own.ownerId) ?? null
    : null;
  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  const diceTotal = gameState.lastDice
    ? gameState.lastDice[0] + gameState.lastDice[1]
    : 7;

  // Tentukan warna pita header, judul, dan penjelasan di bawah gambar
  let headerBg = '#14352A';
  let headerText = '#FFFFFF';
  let badge = 'Petak Papan';
  let title = tile.name;
  let description = '';

  if (activePlayer.inJail && tile.index === 10) {
    headerBg = '#991B1B';
    badge = 'Pulau Terpencil';
    title = 'Terjebak di Pulau Terpencil!';
    if (gameState.turnStage === 'await_roll') {
      description = `Kamu terdampar di Pulau Terpencil dan tidak bisa melangkah bebas. Bayar denda $${JAIL_FINE}, pakai Kartu Bebas, atau coba lempar dadu kembar untuk berlayar keluar (percobaan ${activePlayer.jailTurns + 1}/3).`;
    } else {
      description = `Kamu masih tertahan di Pulau Terpencil (${activePlayer.jailTurns}/3). Coba lagi di giliran berikutnya!`;
    }
  } else if (tile.kind === 'jail') {
    headerBg = '#0284C7';
    badge = 'Sudut Wisata';
    title = 'Singgah Pulau Terpencil';
    description = 'Tenang! Kamu hanya berlabuh sebentar melihat pemandangan pantai — aman bebas tanpa denda apa pun.';
  } else if (tile.kind === 'go') {
    headerBg = '#14352A';
    badge = 'Titik Awal';
    title = 'Petak START';
    description = 'Selamat datang di START! Setiap kali melintas atau mendarat di sini, kamu menerima gaji $200.';
  } else if (tile.kind === 'free_parking') {
    headerBg = '#D97706';
    badge = 'Festival Dunia';
    title = 'Festival Dunia!';
    description =
      gameState.turnStage === 'select_festival'
        ? 'Pilih salah satu kota milikmu untuk menggelar Festival Dunia! Biaya sewa kota tersebut berlipat ×2 (bisa naik hingga ×4).'
        : gameState.settings.freeParkingJackpot
          ? 'Mendarat di Festival Dunia memberi seluruh dana Jackpot Pajak & Denda di atas meja!'
          : 'Meriahkan Festival Dunia! Miliki minimal 1 kota untuk melipatgandakan sewanya saat mendarat di sini.';
  } else if (tile.kind === 'tax') {
    headerBg = '#B91C1C';
    badge = 'Kewajiban Pajak';
    title = tile.name;
    description = `Kamu wajib membayar ${tile.name} sebesar $${tile.taxAmount ?? 100}${
      gameState.settings.freeParkingJackpot ? ' (masuk ke Jackpot Parkir Bebas).' : '.'
    }`;
  } else if (tile.kind === 'chance' || tile.kind === 'community') {
    const card = gameState.lastDrawnCard;
    headerBg = tile.kind === 'chance' ? '#D97706' : '#0284C7';
    badge = tile.kind === 'chance' ? 'Kartu Kesempatan' : 'Kartu Dana Umum';
    title = card?.title ?? tile.name;
    description = card?.description ?? 'Ambil 1 kartu dari tumpukan dan ikuti perintahnya.';
  } else if (
    tile.kind === 'property' ||
    tile.kind === 'railroad' ||
    tile.kind === 'utility'
  ) {
    if (groupMeta) {
      headerBg = groupMeta.color;
      headerText = groupMeta.textColor;
      badge = `Kota · Grup ${groupMeta.label}`;
    } else if (tile.kind === 'railroad') {
      headerBg = '#0284C7';
      badge = 'Pulau Wisata';
    } else {
      headerBg = tile.index === 12 ? '#1D4ED8' : '#0284C7';
      badge = tile.index === 12 ? 'Utilitas Listrik' : 'Utilitas Air Bersih';
    }

    if (!own) {
      description =
        tile.kind === 'property'
          ? `Kota ${tile.name} masih bebas! Beli Tanah atau langsung bangun Villa (Gedung, Hotel, hingga Landmark dibuka bertahap saat singgah lagi).`
          : `Petak ${tile.name} belum dimiliki siapa pun! Beli seharga $${tile.price} untuk mulai memungut sewa.`;
    } else if (own.ownerId === activePlayer.id) {
      description = own.mortgaged
        ? `Ini aset milikmu sendiri (${tile.name}) yang sedang digadai. Tebus gadai untuk mengaktifkan kembali sewanya.`
        : gameState.turnStage === 'upgrade_property'
          ? own.houses >= 3
            ? `${tile.name} siap ditingkatkan menjadi LANDMARK (${tile.landmarkName ?? tile.name})! Landmark kebal dari ambil alih lawan.`
            : `Kamu kembali singgah di ${tile.name} (${getBuildingLabel(own.houses)})! Tingkatkan bangunan untuk menaikkan tarif sewa.`
          : own.houses === 5
            ? `Selamat datang di Landmark ${tile.landmarkName ?? tile.name} milikmu sendiri!`
            : `Selamat datang di ${tile.name} (${getBuildingLabel(own.houses)}) milikmu sendiri!`;
    } else if (own.mortgaged) {
      description = `${tile.name} milik ${owner?.name ?? 'lawan'} sedang digadaikan, sehingga kamu tidak perlu membayar sewa.`;
    } else {
      const rent = calculateRent(gameState, tile.index, diceTotal);
      description =
        gameState.turnStage === 'resolve_debt' && gameState.pendingDebt
          ? `Kamu mendarat di ${tile.name} milik ${owner?.name ?? 'lawan'} dan terkena sewa $${gameState.pendingDebt.amount}, tetapi kasmu belum cukup!`
          : gameState.turnStage === 'takeover_or_pass'
            ? `Kamu membayar sewa $${rent} ke ${owner?.name ?? 'lawan'}. Karena belum berstatus Landmark, kamu bisa mengambil alih ${tile.name} sekarang!`
            : own.houses === 5
              ? `Kamu mendarat di Landmark ${tile.landmarkName ?? tile.name} milik ${owner?.name ?? 'lawan'} dan membayar sewa $${rent}. Landmark kebal ambil alih!`
              : `Kamu mendarat di ${tile.name} milik ${owner?.name ?? 'lawan'} dan membayar sewa sebesar $${rent}.`;
    }
  }

  const takeoverCost =
    own && tile.kind === 'property' ? getTakeoverCost(tile, own) : 0;
  const minUpgradeTarget =
    own && tile.kind === 'property' ? getMinNextUpgradeTarget(own.houses) : null;
  const ownedFestivalTargets =
    gameState.turnStage === 'select_festival'
      ? Object.entries(gameState.properties)
          .filter(([idxStr, propOwn]) => {
            const t = BOARD_TILES[Number(idxStr)];
            return (
              propOwn.ownerId === activePlayer.id &&
              !propOwn.mortgaged &&
              t?.kind === 'property'
            );
          })
          .map(([idxStr]) => Number(idxStr))
          .sort(
            (a, b) => calculateRent(gameState, b, 7) - calculateRent(gameState, a, 7),
          )
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnp-landing-title"
    >
      <div className="card-flip-in w-full max-w-sm rounded-2xl bg-white overflow-hidden shadow-2xl border border-slate-200">
        <div
          style={{ backgroundColor: headerBg, color: headerText }}
          className="px-4 py-3 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider opacity-85">
              {badge}
            </div>
            <h2 id="mnp-landing-title" className="text-lg sm:text-xl font-black truncate">
              {title}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {tile.price && (
              <span className="rounded-lg bg-black/20 px-2.5 py-1 text-xs font-black">
                ${tile.price}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kartu dan lihat papan"
              title="Lihat papan dulu"
              className="rounded-lg bg-black/15 hover:bg-black/25 px-2 py-1 text-xs font-black cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <TileIllustrationSvg
            tile={tile}
            inJail={activePlayer.inJail}
            houses={own?.houses ?? 0}
            className="w-full h-32 rounded-xl border border-slate-200 shadow-xs"
          />

          <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-700 bg-slate-50 rounded-xl border border-slate-200 p-3">
            {description}
          </p>

          {gameState.turnStage === 'buy_or_pass' && tile.kind === 'property' && tile.rents && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600 px-0.5">
                Beli Bertahap (Kunjungan #1 maksimal Villa):
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                {[0, 1, 2, 3].map((lv) => {
                  const locked = lv > 1;
                  const totalCost = (tile.price ?? 0) + lv * (tile.houseCost ?? 0);
                  const canAfford = !locked && activePlayer.cash >= totalCost;
                  const selected = !locked && buyBuildLevel === lv;
                  return (
                    <button
                      key={lv}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        if (!locked) setBuyBuildLevel(lv);
                      }}
                      className={`rounded-xl border px-1.5 py-1.5 cursor-pointer disabled:cursor-not-allowed ${
                        locked
                          ? 'border-slate-200 bg-slate-100 text-slate-400 opacity-75'
                          : selected
                            ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500 text-emerald-950'
                            : canAfford
                              ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                              : 'border-slate-200 bg-white text-slate-400 opacity-50'
                      }`}
                    >
                      <div className="text-[10px] font-black">{getBuildingLabel(lv)}</div>
                      {locked ? (
                        <div className="inline-flex items-center justify-center gap-0.5 text-[9px] font-bold text-slate-500 mt-0.5">
                          <LockIcon className="w-2.5 h-2.5" />
                          <span>Singgah</span>
                        </div>
                      ) : (
                        <div className="text-[10px] font-extrabold text-emerald-700">
                          ${totalCost}
                        </div>
                      )}
                      <div className="text-[9px] text-slate-500">
                        Sewa ${tile.rents?.[lv]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {gameState.turnStage === 'buy_or_pass' && tile.price && (
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 px-1">
              <span>Kas Anda: ${activePlayer.cash}</span>
              <span>
                {(() => {
                  const total =
                    tile.price +
                    (tile.kind === 'property'
                      ? buyBuildLevel * (tile.houseCost ?? 0)
                      : 0);
                  return activePlayer.cash >= total
                    ? `Sisa setelah beli: $${activePlayer.cash - total}`
                    : 'Kas belum cukup';
                })()}
              </span>
            </div>
          )}

          {gameState.turnStage === 'upgrade_property' &&
            tile.kind === 'property' &&
            own &&
            tile.rents && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                  {[1, 2, 3, 5].map((lv) => {
                    const isBuilt = own.houses >= lv;
                    const isNext = minUpgradeTarget === lv;
                    const cost = isNext ? getUpgradeCost(tile, own.houses, lv) : 0;
                    return (
                      <div
                        key={lv}
                        className={`rounded-xl border px-1 py-1.5 ${
                          isBuilt
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : isNext
                              ? lv === 5
                                ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400 text-amber-950'
                                : 'border-sky-500 bg-sky-50 ring-2 ring-sky-400 text-sky-950'
                              : 'border-slate-200 bg-slate-100 text-slate-400'
                        }`}
                      >
                        <div className="font-black inline-flex items-center justify-center gap-0.5">
                          {lv === 5 ? (
                            <>
                              <LandmarkIcon className="w-2.5 h-2.5" />
                              <span>LM</span>
                            </>
                          ) : (
                            getBuildingLabel(lv)
                          )}
                        </div>
                        <div className="text-[9px] font-bold inline-flex items-center justify-center gap-0.5">
                          {isBuilt ? (
                            '✓ Jadi'
                          ) : isNext ? (
                            `+$${cost}`
                          ) : (
                            <LockIcon className="w-2.5 h-2.5" />
                          )}
                        </div>
                        <div className="text-[8.5px]">Sewa ${tile.rents?.[lv]}</div>
                      </div>
                    );
                  })}
                </div>
                {own.houses >= 3 && (
                  <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-2 text-center space-y-0.5">
                    <div className="text-xs font-black text-amber-900 inline-flex items-center justify-center gap-1">
                      <LandmarkIcon className="w-3.5 h-3.5" />
                      <span>LANDMARK: {tile.landmarkName ?? tile.name}</span>
                    </div>
                    <div className="text-[11px] text-amber-800">
                      Sewa melonjak ${tile.rents[own.houses]} →{' '}
                      <strong>${tile.rents[5]}</strong> · Kebal Ambil Alih Lawan!
                    </div>
                  </div>
                )}
              </div>
            )}

          {gameState.turnStage === 'select_festival' && ownedFestivalTargets.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
              {ownedFestivalTargets.map((idx) => {
                const t = BOARD_TILES[idx];
                const currentRent = calculateRent(gameState, idx, 7);
                const nextMult =
                  gameState.festivalTileIndex === idx
                    ? Math.min(4, Math.max(2, gameState.festivalMultiplier + 1))
                    : 2;
                const boostedRent =
                  gameState.festivalTileIndex === idx
                    ? Math.round((currentRent / Math.max(1, gameState.festivalMultiplier)) * nextMult)
                    : currentRent * 2;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectFestival(idx);
                    }}
                    className="w-full flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-left text-xs cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
                      <FestivalIcon className="w-3.5 h-3.5 text-amber-600" />
                      <span>{t.name}</span>
                    </span>
                    <span className="font-black text-amber-800">
                      ${currentRent} → ${boostedRent} (×{nextMult})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tombol Aksi Langsung */}
          <div className="flex flex-col gap-2 pt-1">
            {activePlayer.inJail && gameState.turnStage === 'await_roll' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRollDice();
                  }}
                  className="min-h-11 rounded-xl bg-[#14352A] hover:bg-[#0f2920] text-xs sm:text-sm font-extrabold text-white cursor-pointer"
                >
                  Lempar Dadu (Coba Kembar)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={activePlayer.cash < JAIL_FINE}
                    onClick={() => {
                      onClose();
                      onPayJailFine();
                    }}
                    className="min-h-10 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-200 disabled:text-slate-400 text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    Bayar Denda (${JAIL_FINE})
                  </button>
                  <button
                    type="button"
                    disabled={activePlayer.jailFreeCards <= 0}
                    onClick={() => {
                      onClose();
                      onUseJailCard();
                    }}
                    className="min-h-10 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Kartu Bebas ({activePlayer.jailFreeCards})
                  </button>
                </div>
              </>
            )}

            {gameState.turnStage === 'buy_or_pass' && tile.price && (
              <div className="grid grid-cols-2 gap-2">
                {(() => {
                  const chosenLv = tile.kind === 'property' ? buyBuildLevel : 0;
                  const totalCost = tile.price + chosenLv * (tile.houseCost ?? 0);
                  return (
                    <button
                      type="button"
                      disabled={activePlayer.cash < totalCost}
                      onClick={() => {
                        onClose();
                        onBuyProperty(chosenLv);
                      }}
                      className="min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-xs sm:text-sm font-black text-white cursor-pointer"
                    >
                      {tile.kind === 'property'
                        ? `Beli ${getBuildingLabel(chosenLv)} ($${totalCost})`
                        : `Beli ($${totalCost})`}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeclineProperty();
                  }}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
                >
                  {gameState.settings.enableAuction ? 'Lelang' : 'Lewati'}
                </button>
              </div>
            )}

            {gameState.turnStage === 'upgrade_property' &&
              tile.kind === 'property' &&
              own &&
              minUpgradeTarget !== null && (
                <div className="grid grid-cols-2 gap-2">
                  {own.houses >= 3 ? (
                    <button
                      type="button"
                      disabled={
                        activePlayer.cash < getUpgradeCost(tile, own.houses, 5)
                      }
                      onClick={() => {
                        onClose();
                        onUpgradeProperty(5);
                      }}
                      className="min-h-11 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-700 disabled:bg-slate-300 text-xs sm:text-sm font-black text-amber-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LandmarkIcon className="w-3.5 h-3.5" />
                      <span>Landmark (${getUpgradeCost(tile, own.houses, 5)})</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        activePlayer.cash <
                        getUpgradeCost(tile, own.houses, minUpgradeTarget)
                      }
                      onClick={() => {
                        onClose();
                        onUpgradeProperty(minUpgradeTarget);
                      }}
                      className="min-h-11 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-xs sm:text-sm font-black text-white cursor-pointer"
                    >
                      + {getBuildingLabel(minUpgradeTarget)} ($
                      {getUpgradeCost(tile, own.houses, minUpgradeTarget)})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSkipUpgrade();
                    }}
                    className="min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
                  >
                    Lewati
                  </button>
                </div>
              )}

            {gameState.turnStage === 'takeover_or_pass' && tile.kind === 'property' && own && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={activePlayer.cash < takeoverCost}
                  onClick={() => {
                    onClose();
                    onTakeoverProperty();
                  }}
                  className="min-h-11 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-300 text-xs sm:text-sm font-black text-white cursor-pointer"
                >
                  Ambil Alih (${takeoverCost})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeclineTakeover();
                  }}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
                >
                  Lewati
                </button>
              </div>
            )}

            {gameState.turnStage === 'select_festival' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSkipFestival();
                }}
                className="min-h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
              >
                Lewati Festival
              </button>
            )}

            {gameState.turnStage === 'resolve_debt' && gameState.pendingDebt && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProperties();
                    }}
                    className="min-h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    Kelola Properti
                  </button>
                  <button
                    type="button"
                    disabled={activePlayer.cash < gameState.pendingDebt.amount}
                    onClick={() => {
                      onClose();
                      onPayDebt();
                    }}
                    className="min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Bayar (${gameState.pendingDebt.amount})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeclareBankruptcy();
                  }}
                  className="w-full min-h-10 rounded-xl bg-red-700 hover:bg-red-800 text-xs font-extrabold text-white cursor-pointer"
                >
                  Nyatakan Bangkrut
                </button>
              </div>
            )}

            {!activePlayer.inJail &&
              gameState.canRollAgain &&
              gameState.turnStage === 'await_roll' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRollDice();
                  }}
                  className="min-h-11 rounded-xl bg-[#14352A] hover:bg-[#0f2920] text-xs sm:text-sm font-extrabold text-white cursor-pointer"
                >
                  Lempar Dadu Lagi (Kembar!)
                </button>
              )}

            {gameState.turnStage === 'turn_end' ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEndTurn();
                }}
                className="min-h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs sm:text-sm font-black text-slate-950 cursor-pointer"
              >
                Tutup
              </button>
            ) : (
              !(
                (activePlayer.inJail && gameState.turnStage === 'await_roll') ||
                (gameState.turnStage === 'buy_or_pass' && tile.price) ||
                (gameState.turnStage === 'upgrade_property' &&
                  tile.kind === 'property' &&
                  own &&
                  minUpgradeTarget !== null) ||
                (gameState.turnStage === 'takeover_or_pass' &&
                  tile.kind === 'property' &&
                  own) ||
                gameState.turnStage === 'select_festival' ||
                (gameState.turnStage === 'resolve_debt' && gameState.pendingDebt) ||
                (!activePlayer.inJail &&
                  gameState.canRollAgain &&
                  gameState.turnStage === 'await_roll')
              ) && (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
                >
                  Tutup
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
