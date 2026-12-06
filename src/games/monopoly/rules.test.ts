import { describe, expect, it } from 'vitest';
import {
  BOARD_TILES,
  CHANCE_CARDS,
  COLOR_GROUP_META,
  COMMUNITY_CARDS,
  RAILROAD_INDICES,
  UTILITY_INDICES,
} from './boardData';
import { chooseMonopolyBotAction } from './botAi';
import {
  addMonopolyBot,
  addMonopolyPlayer,
  buildHouse,
  buyCurrentProperty,
  calculateRent,
  createWaitingMonopolyState,
  declareBankruptcy,
  declineCurrentProperty,
  drawPendingCard,
  endTurn,
  mortgageProperty,
  passAuction,
  payJailFine,
  payPendingDebt,
  placeAuctionBid,
  proposeTrade,
  respondToTrade,
  rollDice,
  sanitizeMonopolyState,
  selectFestivalTile,
  sellHouse,
  startMonopolyGame,
  takeoverCurrentProperty,
  unmortgageProperty,
  upgradeCurrentProperty,
  useJailFreeCard,
} from './rules';
import type { MonopolyHostState } from './types';

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

function makePlayingState(playerCount = 2, enableAuction = false): MonopolyHostState {
  let state = createWaitingMonopolyState('MNP-1000', 'p1', 'Raka', {
    enableAuction,
  });
  for (let i = 2; i <= playerCount; i++) {
    state = addMonopolyPlayer(state, `p${i}`, `Pemain ${i}`).state;
  }
  return startMonopolyGame(state, () => 0.25).state;
}

describe('Monopoli — Papan 40 Petak, Engine Aturan, & Bot AI', () => {
  it('memvalidasi 40 petak unik, 8 grup warna, 4 stasiun, 2 utilitas, serta 12 Kesempatan & 12 Dana Umum', () => {
    expect(BOARD_TILES).toHaveLength(40);
    expect(new Set(BOARD_TILES.map((t) => t.index)).size).toBe(40);
    expect(Object.keys(COLOR_GROUP_META)).toHaveLength(8);
    expect(RAILROAD_INDICES).toHaveLength(4);
    expect(UTILITY_INDICES).toHaveLength(2);
    expect(CHANCE_CARDS).toHaveLength(12);
    expect(COMMUNITY_CARDS).toHaveLength(12);
  });

  it('menghitung gaji START, dadu kembar dapat giliran ulang, dan 3x kembar berturut-turut masuk Penjara', () => {
    let state = makePlayingState(2);

    // Posisi 38 + lempar [1,3] = 42 -> pos 2 (+200 START) -> Dana Umum
    state = {
      ...state,
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, position: 38, cash: 500 } : p,
      ),
      // Pastikan kartu Dana Umum pertama tidak memindahkan posisi
      communityDeck: ['cm-taxrefund'],
    };
    // d1=1 -> 0.0, d2=3 -> 0.4 -> berhenti di Dana Umum dulu (menunggu ambil kartu)
    const afterPassGo = rollDice(state, 'p1', seqRng([0.0, 0.4])).state;
    expect(afterPassGo.players[0].position).toBe(2);
    expect(afterPassGo.players[0].cash).toBe(700); // +200 START
    expect(afterPassGo.turnStage).toBe('draw_card');
    expect(afterPassGo.pendingCardDeck).toBe('community');

    const afterDrawCard = drawPendingCard(afterPassGo, 'p1').state;
    expect(afterDrawCard.players[0].cash).toBe(720); // +20 refund Dana Umum
    expect(afterDrawCard.pendingCardDeck).toBeNull();
    expect(afterDrawCard.turnStage).toBe('turn_end');

    // Dadu kembar [2,2] -> canRollAgain = true, tetap await_roll jika di petak biasa
    let streakState = makePlayingState(2);
    streakState = {
      ...streakState,
      players: streakState.players.map((p, i) =>
        i === 0 ? { ...p, position: 16 } : p,
      ), // +4 = 20 (Parkir Bebas)
    };
    const double1 = rollDice(streakState, 'p1', seqRng([0.2, 0.2])).state; // [2,2]
    expect(double1.doublesStreak).toBe(1);
    expect(double1.canRollAgain).toBe(true);
    expect(double1.turnStage).toBe('await_roll');

    // Simulasi sudah 2x kembar lalu melempar kembar ke-3 -> langsung Penjara
    const beforeTriple: MonopolyHostState = {
      ...double1,
      doublesStreak: 2,
      turnStage: 'await_roll',
    };
    const triple = rollDice(beforeTriple, 'p1', seqRng([0.2, 0.2])).state;
    expect(triple.players[0].inJail).toBe(true);
    expect(triple.players[0].position).toBe(10);
    expect(triple.turnStage).toBe('turn_end');
    expect(triple.canRollAgain).toBe(false);
  });

  it('menangani Penjara: bayar $50, Kartu Bebas Penjara, lempar kembar, dan paksa bayar ke-3', () => {
    const base = makePlayingState(2);
    const jailed: MonopolyHostState = {
      ...base,
      players: base.players.map((p, i) =>
        i === 0
          ? { ...p, position: 10, inJail: true, jailTurns: 0, jailFreeCards: 1, cash: 500 }
          : p,
      ),
    };

    // 1. Bayar denda $50
    const paidFine = payJailFine(jailed, 'p1').state;
    expect(paidFine.players[0].inJail).toBe(false);
    expect(paidFine.players[0].cash).toBe(450);

    // 2. Pakai Kartu Bebas Penjara
    const usedCard = useJailFreeCard(jailed, 'p1').state;
    expect(usedCard.players[0].inJail).toBe(false);
    expect(usedCard.players[0].jailFreeCards).toBe(0);

    // 3. Lempar dadu kembar [3,3] -> bebas dan pindah ke pos 16
    const rolledDouble = rollDice(jailed, 'p1', seqRng([0.4, 0.4])).state;
    expect(rolledDouble.players[0].inJail).toBe(false);
    expect(rolledDouble.players[0].position).toBe(16);

    // 4. Gagal ke-3 [1,2] -> wajib bayar $50 dan maju ke pos 13
    const thirdTry = {
      ...jailed,
      players: jailed.players.map((p, i) => (i === 0 ? { ...p, jailTurns: 2 } : p)),
    };
    const forced = rollDice(thirdTry, 'p1', seqRng([0.0, 0.2])).state;
    expect(forced.players[0].inJail).toBe(false);
    expect(forced.players[0].cash).toBe(450);
    expect(forced.players[0].position).toBe(13);
  });

  it('menghitung sewa properti normal, monopoli 2x, transportasi, dan utilitas dengan akurat', () => {
    let state = makePlayingState(2);
    // p2 memiliki Garut (1) saja
    state.properties = {
      1: { ownerId: 'p2', houses: 0, mortgaged: false },
    };
    expect(calculateRent(state, 1, 7)).toBe(2);

    // p2 memiliki Garut (1) & Cirebon (3) -> monopoli cokelat -> sewa 2x!
    state.properties[3] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 1, 7)).toBe(4);
    expect(calculateRent(state, 3, 7)).toBe(8);

    // Transportasi 1..4
    state.properties[5] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 5, 7)).toBe(25);
    state.properties[15] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 5, 7)).toBe(50);
    state.properties[25] = { ownerId: 'p2', houses: 0, mortgaged: false };
    state.properties[35] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 5, 7)).toBe(200);

    // Utilitas 1 (4x) & 2 (10x)
    state.properties[12] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 12, 8)).toBe(32);
    state.properties[28] = { ownerId: 'p2', houses: 0, mortgaged: false };
    expect(calculateRent(state, 12, 8)).toBe(80);
  });

  it('menerapkan aturan bangun/jual rumah merata, gadai (sewa 0), dan tebus gadai (+10%)', () => {
    let state = makePlayingState(2);
    state.properties = {
      1: { ownerId: 'p1', houses: 0, mortgaged: false },
      3: { ownerId: 'p1', houses: 0, mortgaged: false },
    };
    state.turnStage = 'turn_end';

    // Bangun di 1 sukses
    state = buildHouse(state, 'p1', 1).state;
    expect(state.properties[1].houses).toBe(1);

    // Bangun lagi di 1 sementara 3 masih 0 -> ditolak oleh aturan merata!
    const unevenBuild = buildHouse(state, 'p1', 1);
    expect(unevenBuild.error).toBeDefined();

    // Bangun di 3 dulu baru 1 boleh naik ke 2
    state = buildHouse(state, 'p1', 3).state;
    state = buildHouse(state, 'p1', 1).state;
    expect(state.properties[1].houses).toBe(2);

    // Jual di 3 sementara 1 punya 2 -> ditolak aturan jual merata
    expect(sellHouse(state, 'p1', 3).error).toBeDefined();
    state = sellHouse(state, 'p1', 1).state;
    state = sellHouse(state, 'p1', 1).state;
    state = sellHouse(state, 'p1', 3).state;
    expect(state.properties[1].houses).toBe(0);
    expect(state.properties[3].houses).toBe(0);

    // Gadai petak 1 ($60 -> +$30) -> sewa jadi 0; tebus gadai bayar $33
    const cashBeforeMortgage = state.players[0].cash;
    state = mortgageProperty(state, 'p1', 1).state;
    expect(state.properties[1].mortgaged).toBe(true);
    expect(state.players[0].cash).toBe(cashBeforeMortgage + 30);
    expect(calculateRent(state, 1, 7)).toBe(0);

    state = unmortgageProperty(state, 'p1', 1).state;
    expect(state.properties[1].mortgaged).toBe(false);
    expect(state.players[0].cash).toBe(cashBeforeMortgage - 3);
  });

  it('menjalankan Lelang Properti ketika enableAuction aktif dan properti dilewati', () => {
    let state = makePlayingState(2, true);
    state = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, position: 1 } : p)),
      turnStage: 'buy_or_pass',
    };

    const auctionStarted = declineCurrentProperty(state, 'p1').state;
    expect(auctionStarted.turnStage).toBe('auction');
    expect(auctionStarted.auction?.tileIndex).toBe(1);

    // Giliran bid pertama dimulai dari p2
    const bidP2 = placeAuctionBid(auctionStarted, 'p2', 40).state;
    expect(bidP2.auction?.currentBid).toBe(40);
    expect(bidP2.auction?.highestBidderId).toBe('p2');

    // p1 mundur -> p2 langsung memenangkan lelang seharga $40
    const won = passAuction(bidP2, 'p1').state;
    expect(won.auction).toBeNull();
    expect(won.properties[1]?.ownerId).toBe('p2');
    expect(won.players[1].cash).toBe(1500 - 40);
  });

  it('mengelola utang sewa via gadai, dan kebangkrutan menyerahkan aset ke kreditor hingga game selesai', () => {
    let state = makePlayingState(2);
    state.properties = {
      1: { ownerId: 'p1', houses: 0, mortgaged: false }, // harga 60 -> gadai +30
      39: { ownerId: 'p2', houses: 0, mortgaged: false },
    };
    state.players = state.players.map((p, i) =>
      i === 0 ? { ...p, position: 39, cash: 30 } : p,
    );
    state.pendingDebt = {
      playerId: 'p1',
      amount: 50,
      creditorId: 'p2',
      reason: 'sewa Menteng',
    };
    state.turnStage = 'resolve_debt';

    // Kas belum cukup -> tidak bisa bayar
    expect(payPendingDebt(state, 'p1').error).toBeDefined();

    // Gadai petak 1 (+$30 -> kas $60) lalu bayar $50 -> lunas!
    state = mortgageProperty(state, 'p1', 1).state;
    const paid = payPendingDebt(state, 'p1').state;
    expect(paid.pendingDebt).toBeNull();
    expect(paid.players[0].cash).toBe(10);
    expect(paid.players[1].cash).toBe(1550);

    // Uji kebangkrutan di mode 2 pemain -> p2 langsung menang
    const insolvent = {
      ...paid,
      pendingDebt: { playerId: 'p1', amount: 500, creditorId: 'p2' as const, reason: 'sewa' },
      turnStage: 'resolve_debt' as const,
    };
    const finished = declareBankruptcy(insolvent, 'p1').state;
    expect(finished.phase).toBe('finished');
    expect(finished.winnerId).toBe('p2');
    expect(finished.properties[1]?.ownerId).toBe('p2');
  });

  it('mendukung tukar properti & kas antar pemain (Trade)', () => {
    let state = makePlayingState(2);
    state.properties = {
      1: { ownerId: 'p1', houses: 0, mortgaged: false },
      6: { ownerId: 'p2', houses: 0, mortgaged: false },
    };

    const proposed = proposeTrade(state, 'p1', {
      toPlayerId: 'p2',
      offerCash: 100,
      requestCash: 0,
      offerTileIndices: [1],
      requestTileIndices: [6],
    }).state;
    expect(proposed.pendingTrade).not.toBeNull();

    const accepted = respondToTrade(proposed, 'p2', true).state;
    expect(accepted.pendingTrade).toBeNull();
    expect(accepted.properties[1]?.ownerId).toBe('p2');
    expect(accepted.properties[6]?.ownerId).toBe('p1');
    expect(accepted.players[0].cash).toBe(1400);
    expect(accepted.players[1].cash).toBe(1600);
  });

  it('menyembunyikan urutan dek saat sanitasi dan Bot AI selalu menghasilkan aksi legal', () => {
    let state = createWaitingMonopolyState('MODE-BOT', 'p1', 'Raka');
    state = addMonopolyBot(state).state;
    state = startMonopolyGame(state, () => 0.3).state;

    const sanitized = sanitizeMonopolyState(state, 'p1');
    expect('chanceDeck' in sanitized).toBe(false);
    expect('communityDeck' in sanitized).toBe(false);
    expect(sanitized.chanceRemaining).toBe(12);
    expect(sanitized.communityRemaining).toBe(12);

    // Bot pada tahap beli properti yang terjangkau -> maksimal Villa (lv 1) di kunjungan #1
    const botId = state.players[1].id;
    const botBuyState: MonopolyHostState = {
      ...state,
      currentTurnIndex: 1,
      turnStage: 'buy_or_pass',
      players: state.players.map((p, i) => (i === 1 ? { ...p, position: 3 } : p)),
    };
    const buyAction = chooseMonopolyBotAction(botBuyState, botId);
    expect(buyAction).toEqual({ type: 'BUY_PROPERTY', buildLevel: 1 });
    const bought = buyCurrentProperty(
      botBuyState,
      botId,
      buyAction?.type === 'BUY_PROPERTY' ? buyAction.buildLevel : 0,
    );
    expect(bought.error).toBeUndefined();
    expect(bought.state.properties[3]?.houses).toBe(1);

    // Bot pada tahap ambil kartu -> DRAW_CARD
    const botDrawState: MonopolyHostState = {
      ...state,
      currentTurnIndex: 1,
      turnStage: 'draw_card',
      pendingCardDeck: 'chance',
      pendingCardDiceTotal: 7,
      chanceDeck: ['ch-div'],
    };
    expect(chooseMonopolyBotAction(botDrawState, botId)).toEqual({ type: 'DRAW_CARD' });
    const botDrawn = drawPendingCard(botDrawState, botId);
    expect(botDrawn.error).toBeUndefined();
    expect(botDrawn.state.pendingCardDeck).toBeNull();
    expect(botDrawn.state.players[1].cash).toBe(1550); // +50 dividen Kesempatan

    // Bot pada tahap upgrade lv 1 -> lv 2 (Gedung), dan saat lv 3 -> bangun Landmark (lv 5)
    const botUpgradeStepState: MonopolyHostState = {
      ...bought.state,
      turnStage: 'upgrade_property',
      players: bought.state.players.map((p, i) => (i === 1 ? { ...p, position: 3 } : p)),
    };
    expect(chooseMonopolyBotAction(botUpgradeStepState, botId)).toEqual({
      type: 'UPGRADE_PROPERTY',
      targetLevel: 2,
    });

    const botHotelState: MonopolyHostState = {
      ...botUpgradeStepState,
      properties: {
        ...botUpgradeStepState.properties,
        3: { ownerId: botId, houses: 3, mortgaged: false },
      },
    };
    expect(chooseMonopolyBotAction(botHotelState, botId)).toEqual({
      type: 'UPGRADE_PROPERTY',
      targetLevel: 5,
    });
    const botUpgraded = upgradeCurrentProperty(botHotelState, botId, 5);
    expect(botUpgraded.error).toBeUndefined();
    expect(botUpgraded.state.properties[3]?.houses).toBe(5);

    // Bot pada tahap select_festival -> pilih kota terbaik
    const botFestivalState: MonopolyHostState = {
      ...botUpgraded.state,
      turnStage: 'select_festival',
      players: botUpgraded.state.players.map((p, i) => (i === 1 ? { ...p, position: 20 } : p)),
    };
    expect(chooseMonopolyBotAction(botFestivalState, botId)).toEqual({
      type: 'SELECT_FESTIVAL',
      tileIndex: 3,
    });

    // Bot pada turn_end -> endTurn
    const endAction = chooseMonopolyBotAction(bought.state, botId);
    expect(endAction).toEqual({ type: 'END_TURN' });
    expect(endTurn(bought.state, botId).error).toBeUndefined();
  });

  it('menerapkan bangun bertahap (Tanah->Villa->Gedung->Hotel->Landmark), Takeover, dan Festival Dunia', () => {
    let state = makePlayingState(2);
    state = {
      ...state,
      turnStage: 'buy_or_pass',
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, position: 1, cash: 1500 } : { ...p, position: 0, cash: 1500 },
      ),
    };

    // Pembelian pertama tidak boleh loncat langsung ke Hotel (lv 3)!
    expect(buyCurrentProperty(state, 'p1', 3).error).toBeDefined();

    // p1 beli Bangkok (petak 1, harga $60 + 1*50 = $110) tingkat Villa (lv 1)
    state = buyCurrentProperty(state, 'p1', 1).state;
    expect(state.properties[1]?.houses).toBe(1);
    expect(state.players[0].cash).toBe(1390);

    // Singgah lagi -> tidak boleh lompat langsung lv 1 -> lv 3; harus lv 1 -> lv 2 (Gedung) -> lv 3 (Hotel)
    const beforeStepUpgrade: MonopolyHostState = { ...state, turnStage: 'upgrade_property' };
    expect(upgradeCurrentProperty(beforeStepUpgrade, 'p1', 3).error).toBeDefined();
    state = upgradeCurrentProperty(beforeStepUpgrade, 'p1', 2).state; // Gedung
    expect(state.properties[1]?.houses).toBe(2);
    state = upgradeCurrentProperty({ ...state, turnStage: 'upgrade_property' }, 'p1', 3).state; // Hotel
    expect(state.properties[1]?.houses).toBe(3);

    // Giliran p2 mendarat di Bangkok (Hotel, belum Landmark) -> bayar sewa $90 lalu bisa Ambil Alih!
    let p2Land: MonopolyHostState = {
      ...state,
      currentTurnIndex: 1,
      turnStage: 'await_roll',
      doublesStreak: 0,
      canRollAgain: false,
      players: state.players.map((p, i) =>
        i === 1 ? { ...p, position: 38, cash: 1000 } : p,
      ),
    };
    // p2 lempar [1,2] = 3 -> dari 38 melewati START (+200 -> 1200) -> petak 1
    p2Land = rollDice(p2Land, 'p2', seqRng([0.0, 0.2])).state;
    expect(p2Land.players[1].position).toBe(1);
    expect(p2Land.turnStage).toBe('takeover_or_pass');

    // p2 melakukan Ambil Alih (cost = floor((60 + 3*50) * 1.5) = 315), lalu langsung ditawarkan upgrade Landmark!
    const taken = takeoverCurrentProperty(p2Land, 'p2').state;
    expect(taken.properties[1]?.ownerId).toBe('p2');
    expect(taken.turnStage).toBe('upgrade_property');

    // p2 upgrade Bangkok menjadi Landmark (houses = 5)
    const landmarked = upgradeCurrentProperty(taken, 'p2', 5).state;
    expect(landmarked.properties[1]?.houses).toBe(5);

    // Sekarang p1 mendarat di Landmark milik p2 -> bayar sewa $250, TIDAK bisa ambil alih (turn_end)!
    let p1OnLandmark: MonopolyHostState = {
      ...landmarked,
      currentTurnIndex: 0,
      turnStage: 'await_roll',
      doublesStreak: 0,
      canRollAgain: false,
      players: landmarked.players.map((p, i) =>
        i === 0 ? { ...p, position: 38, cash: 2000 } : p,
      ),
    };
    p1OnLandmark = rollDice(p1OnLandmark, 'p1', seqRng([0.0, 0.2])).state;
    expect(p1OnLandmark.turnStage).toBe('turn_end');
    expect(p1OnLandmark.properties[1]?.ownerId).toBe('p2');

    // p2 mendarat di Festival Dunia (petak 20) -> pilih petak 1 jadi Festival x2 ($500)!
    let p2Festival: MonopolyHostState = {
      ...p1OnLandmark,
      currentTurnIndex: 1,
      turnStage: 'await_roll',
      players: p1OnLandmark.players.map((p, i) => (i === 1 ? { ...p, position: 17 } : p)),
    };
    p2Festival = rollDice(p2Festival, 'p2', seqRng([0.0, 0.2])).state; // 17 + 3 = 20
    expect(p2Festival.turnStage).toBe('select_festival');
    const boosted = selectFestivalTile(p2Festival, 'p2', 1).state;
    expect(boosted.festivalTileIndex).toBe(1);
    expect(boosted.festivalMultiplier).toBe(2);
    expect(calculateRent(boosted, 1, 7)).toBe(500);
  });

  it('mengakhiri game otomatis saat Triple Color Monopoly atau Monopoli 4 Pulau Wisata', () => {
    // 1. Triple Color Monopoly (Brown [1,3], LightBlue [6,8,9], Pink [11,13,14])
    let state = makePlayingState(2);
    state.properties = {
      1: { ownerId: 'p1', houses: 0, mortgaged: false },
      3: { ownerId: 'p1', houses: 0, mortgaged: false },
      6: { ownerId: 'p1', houses: 0, mortgaged: false },
      8: { ownerId: 'p1', houses: 0, mortgaged: false },
      11: { ownerId: 'p1', houses: 0, mortgaged: false },
      13: { ownerId: 'p1', houses: 0, mortgaged: false },
      14: { ownerId: 'p1', houses: 0, mortgaged: false },
    };
    state.turnStage = 'buy_or_pass';
    state.players = state.players.map((p, i) => (i === 0 ? { ...p, position: 9 } : p));
    const colorWin = buyCurrentProperty(state, 'p1', 0).state;
    expect(colorWin.phase).toBe('finished');
    expect(colorWin.winnerId).toBe('p1');
    expect(colorWin.winReason).toContain('Triple Color');

    // 2. Monopoli 4 Pulau Wisata [5, 15, 25, 35]
    let islandState = makePlayingState(2);
    islandState.properties = {
      5: { ownerId: 'p1', houses: 0, mortgaged: false },
      15: { ownerId: 'p1', houses: 0, mortgaged: false },
      25: { ownerId: 'p1', houses: 0, mortgaged: false },
    };
    islandState.turnStage = 'buy_or_pass';
    islandState.players = islandState.players.map((p, i) =>
      i === 0 ? { ...p, position: 35 } : p,
    );
    const islandWin = buyCurrentProperty(islandState, 'p1', 0).state;
    expect(islandWin.phase).toBe('finished');
    expect(islandWin.winnerId).toBe('p1');
    expect(islandWin.winReason).toContain('4 Pulau Wisata');
  });
});
