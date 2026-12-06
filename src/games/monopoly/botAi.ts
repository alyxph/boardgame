import { BOARD_TILES, COLOR_GROUP_META } from './boardData';
import {
  calculateLiquidationValue,
  calculateRent,
  getMinNextUpgradeTarget,
  getTakeoverCost,
  getUpgradeCost,
  groupHasAnyHouses,
  ownsFullColorGroup,
} from './rules';
import type { MonopolyBotAction, MonopolyHostState, PropertyColorGroup } from './types';

function evaluateTradeForBot(state: MonopolyHostState, botId: string): boolean {
  const trade = state.pendingTrade;
  if (!trade || trade.toPlayerId !== botId) return false;

  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return false;

  let incomingValue = trade.offerCash;
  let outgoingValue = trade.requestCash;

  for (const idx of trade.offerTileIndices) {
    const tile = BOARD_TILES[idx];
    const own = state.properties[idx];
    if (!tile?.price) continue;
    incomingValue += own?.mortgaged ? tile.price * 0.5 : tile.price * 1.1;
    // Bonus besar jika properti ini melengkapi monopoli warna bot
    if (tile.group) {
      const groupTiles = COLOR_GROUP_META[tile.group].tiles;
      const ownedOrIncoming = groupTiles.filter(
        (gIdx) =>
          state.properties[gIdx]?.ownerId === botId ||
          trade.offerTileIndices.includes(gIdx),
      ).length;
      if (ownedOrIncoming === groupTiles.length) incomingValue += 180;
    }
  }

  for (const idx of trade.requestTileIndices) {
    const tile = BOARD_TILES[idx];
    const own = state.properties[idx];
    if (!tile?.price) continue;
    outgoingValue += own?.mortgaged ? tile.price * 0.55 : tile.price * 1.15;
    if (tile.group && ownsFullColorGroup(state, botId, tile.group)) {
      outgoingValue += 250; // jangan pecahkan monopoli sendiri dengan mudah
    }
  }

  return incomingValue >= outgoingValue * 1.05 && bot.cash - trade.requestCash >= 100;
}

export function chooseMonopolyBotAction(
  state: MonopolyHostState,
  botId: string,
): MonopolyBotAction | null {
  if (state.phase !== 'playing') return null;

  // 1. Jika ada tawaran Trade ditujukan ke bot ini, respon segera
  if (state.pendingTrade && state.pendingTrade.toPlayerId === botId) {
    return {
      type: 'RESPOND_TRADE',
      accept: evaluateTradeForBot(state, botId),
    };
  }

  // 2. Jika sedang tahap Lelang & giliran bot ini menawar
  if (state.turnStage === 'auction' && state.auction) {
    const currentBidderId =
      state.auction.activeBidderIds[state.auction.turnBidderIndex];
    if (currentBidderId !== botId) return null;

    const bot = state.players.find((p) => p.id === botId);
    const tile = BOARD_TILES[state.auction.tileIndex];
    if (!bot || !tile?.price) return { type: 'AUCTION_PASS' };

    const nextBid = state.auction.highestBidderId
      ? state.auction.currentBid + 10
      : Math.min(tile.price, 20);
    const maxWilling = Math.floor(tile.price * 0.85);

    if (nextBid <= maxWilling && bot.cash - nextBid >= 150) {
      return { type: 'AUCTION_BID', amount: nextBid };
    }
    return { type: 'AUCTION_PASS' };
  }

  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== botId) return null;

  // 3. Jika sedang melunasi utang
  if (state.turnStage === 'resolve_debt' && state.pendingDebt?.playerId === botId) {
    const debt = state.pendingDebt;
    if (active.cash >= debt.amount) {
      return { type: 'PAY_DEBT' };
    }
    if (calculateLiquidationValue(state, botId) < debt.amount) {
      return { type: 'DECLARE_BANKRUPTCY' };
    }

    // Jual rumah tertinggi dulu mengikuti aturan jual merata
    const ownedIndices = Object.entries(state.properties)
      .filter(([, own]) => own.ownerId === botId)
      .map(([idx]) => Number(idx));

    for (const idx of ownedIndices) {
      const own = state.properties[idx];
      const tile = BOARD_TILES[idx];
      if (!own || own.houses <= 0 || !tile?.group) continue;
      const groupTiles = COLOR_GROUP_META[tile.group].tiles;
      const maxH = Math.max(
        ...groupTiles.map((gIdx) => state.properties[gIdx]?.houses ?? 0),
      );
      if (own.houses >= maxH) {
        return { type: 'SELL_HOUSE', tileIndex: idx };
      }
    }

    // Gadai properti yang grup warnanya bersih dari rumah
    for (const idx of ownedIndices) {
      const own = state.properties[idx];
      const tile = BOARD_TILES[idx];
      if (!own || own.mortgaged) continue;
      if (tile?.group && groupHasAnyHouses(state, tile.group)) continue;
      return { type: 'MORTGAGE_PROPERTY', tileIndex: idx };
    }

    return { type: 'DECLARE_BANKRUPTCY' };
  }

  // 4. Tahap ambil kartu Kesempatan / Dana Umum
  if (state.turnStage === 'draw_card') {
    return { type: 'DRAW_CARD' };
  }

  // 5. Tahap sebelum melempar dadu
  if (state.turnStage === 'await_roll') {
    if (active.inJail) {
      if (active.jailFreeCards > 0) {
        return { type: 'USE_JAIL_CARD' };
      }
      if (active.cash >= 300) {
        return { type: 'PAY_JAIL_FINE' };
      }
    }
    return { type: 'ROLL_DICE' };
  }

  // 5. Tahap beli / bangun bertahap properti (maksimal Tanah atau Villa di kunjungan pertama)
  if (state.turnStage === 'buy_or_pass') {
    const tile = BOARD_TILES[active.position];
    if (tile?.price && active.cash >= tile.price) {
      let completesGroup = false;
      if (tile.group) {
        const groupTiles = COLOR_GROUP_META[tile.group].tiles;
        const ownedBefore = groupTiles.filter(
          (idx) => state.properties[idx]?.ownerId === botId,
        ).length;
        completesGroup = ownedBefore === groupTiles.length - 1;
      }

      if (tile.kind === 'property') {
        const houseCost = tile.houseCost ?? 0;
        for (const lv of [1, 0]) {
          const totalCost = tile.price + lv * houseCost;
          const minBuffer = lv === 1 ? 180 : 100;
          if (active.cash - totalCost >= minBuffer || (lv === 0 && completesGroup)) {
            return { type: 'BUY_PROPERTY', buildLevel: lv };
          }
        }
      } else if (completesGroup || active.cash - tile.price >= 100) {
        return { type: 'BUY_PROPERTY', buildLevel: 0 };
      }
    }
    return { type: 'DECLINE_PROPERTY' };
  }

  // 5b. Tahap upgrade properti sendiri (1 tingkat bertahap: Villa -> Gedung -> Hotel -> Landmark)
  if (state.turnStage === 'upgrade_property') {
    const tile = BOARD_TILES[active.position];
    const own = state.properties[active.position];
    if (tile?.kind === 'property' && own && own.ownerId === botId && !own.mortgaged) {
      const nextTarget = getMinNextUpgradeTarget(own.houses);
      if (nextTarget !== null) {
        const upCost = getUpgradeCost(tile, own.houses, nextTarget);
        const minBuffer = nextTarget === 5 ? 100 : 200;
        if (active.cash - upCost >= minBuffer) {
          return { type: 'UPGRADE_PROPERTY', targetLevel: nextTarget };
        }
      }
    }
    return { type: 'SKIP_UPGRADE' };
  }

  // 5c. Tahap ambil alih kota lawan (Takeover)
  if (state.turnStage === 'takeover_or_pass') {
    const tile = BOARD_TILES[active.position];
    const own = state.properties[active.position];
    if (tile?.kind === 'property' && own && own.ownerId !== botId && own.houses < 5) {
      const cost = getTakeoverCost(tile, own);
      let completesGroup = false;
      if (tile.group) {
        const groupTiles = COLOR_GROUP_META[tile.group].tiles;
        const ownedBefore = groupTiles.filter(
          (idx) => state.properties[idx]?.ownerId === botId,
        ).length;
        completesGroup = ownedBefore === groupTiles.length - 1;
      }
      if ((completesGroup || (tile.price ?? 0) >= 160) && active.cash - cost >= 220) {
        return { type: 'TAKEOVER_PROPERTY' };
      }
    }
    return { type: 'DECLINE_TAKEOVER' };
  }

  // 5d. Tahap pilih kota untuk Festival Dunia (x2..x4)
  if (state.turnStage === 'select_festival') {
    let bestTile: number | null = null;
    let bestScore = -1;
    for (const [idxStr, own] of Object.entries(state.properties)) {
      const idx = Number(idxStr);
      const tile = BOARD_TILES[idx];
      if (!tile || tile.kind !== 'property' || own.ownerId !== botId || own.mortgaged) {
        continue;
      }
      const rent = calculateRent(state, idx, 7);
      if (rent > bestScore) {
        bestScore = rent;
        bestTile = idx;
      }
    }
    if (bestTile !== null) {
      return { type: 'SELECT_FESTIVAL', tileIndex: bestTile };
    }
    return { type: 'SKIP_FESTIVAL' };
  }

  // 6. Tahap akhir giliran: tebus gadai / bangun rumah merata jika kas longgar (>= $400)
  if (state.turnStage === 'turn_end') {
    if (active.cash >= 400) {
      // Tebus gadai lebih dulu jika ada
      for (const [idxStr, own] of Object.entries(state.properties)) {
        const idx = Number(idxStr);
        const tile = BOARD_TILES[idx];
        if (own.ownerId !== botId || !own.mortgaged || !tile?.price) continue;
        const cost = Math.ceil(tile.price * 0.55);
        if (active.cash - cost >= 250) {
          return { type: 'UNMORTGAGE_PROPERTY', tileIndex: idx };
        }
      }

      // Bangun rumah merata pada grup warna yang dimonopoli
      const groups = Object.keys(COLOR_GROUP_META) as PropertyColorGroup[];
      for (const group of groups) {
        if (!ownsFullColorGroup(state, botId, group)) continue;
        const groupTiles = COLOR_GROUP_META[group].tiles;
        const minH = Math.min(
          ...groupTiles.map((idx) => state.properties[idx]?.houses ?? 0),
        );
        if (minH >= 5) continue;
        const candidateIdx = groupTiles.find(
          (idx) => (state.properties[idx]?.houses ?? 0) === minH,
        );
        if (candidateIdx === undefined) continue;
        const tile = BOARD_TILES[candidateIdx];
        if (tile?.houseCost && active.cash - tile.houseCost >= 250) {
          return { type: 'BUILD_HOUSE', tileIndex: candidateIdx };
        }
      }
    }

    return { type: 'END_TURN' };
  }

  return null;
}
