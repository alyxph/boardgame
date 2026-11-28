import { describe, expect, it } from 'vitest';
import { computeAssamPath, stepAssamOnce } from './boardTransitions';
import { chooseBotDirection, chooseBotRugPlacement } from './botAi';
import {
  addMarrakechBot,
  applyChooseDirection,
  applyPlaceRug,
  applyRollDice,
  computeConnectedCluster,
  computeStandings,
  createInitialMarrakechState,
  getStartingRugs,
  isLegalRugPlacement,
  joinMarrakechPlayer,
  startMarrakechGame,
} from './gameEngine';

describe('Marrakech board transitions & edge curves', () => {
  it('memetakan sudut kiri atas (0,0) UP <-> LEFT dan seluruh pasangan tepi atas/kiri dengan tepat', () => {
    expect(stepAssamOnce({ r: 0, c: 0, dir: 'UP' })).toEqual({ r: 0, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 0, c: 0, dir: 'LEFT' })).toEqual({ r: 0, c: 0, dir: 'DOWN' });

    expect(stepAssamOnce({ r: 0, c: 1, dir: 'UP' })).toEqual({ r: 0, c: 2, dir: 'DOWN' });
    expect(stepAssamOnce({ r: 0, c: 2, dir: 'UP' })).toEqual({ r: 0, c: 1, dir: 'DOWN' });
    expect(stepAssamOnce({ r: 0, c: 3, dir: 'UP' })).toEqual({ r: 0, c: 4, dir: 'DOWN' });
    expect(stepAssamOnce({ r: 0, c: 4, dir: 'UP' })).toEqual({ r: 0, c: 3, dir: 'DOWN' });
    expect(stepAssamOnce({ r: 0, c: 5, dir: 'UP' })).toEqual({ r: 0, c: 6, dir: 'DOWN' });
    expect(stepAssamOnce({ r: 0, c: 6, dir: 'UP' })).toEqual({ r: 0, c: 5, dir: 'DOWN' });

    expect(stepAssamOnce({ r: 1, c: 0, dir: 'LEFT' })).toEqual({ r: 2, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 2, c: 0, dir: 'LEFT' })).toEqual({ r: 1, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 3, c: 0, dir: 'LEFT' })).toEqual({ r: 4, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 4, c: 0, dir: 'LEFT' })).toEqual({ r: 3, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 5, c: 0, dir: 'LEFT' })).toEqual({ r: 6, c: 0, dir: 'RIGHT' });
    expect(stepAssamOnce({ r: 6, c: 0, dir: 'LEFT' })).toEqual({ r: 5, c: 0, dir: 'RIGHT' });
  });

  it('memetakan sudut kanan bawah (6,6) DOWN <-> RIGHT dan seluruh pasangan tepi bawah/kanan dengan tepat', () => {
    expect(stepAssamOnce({ r: 6, c: 6, dir: 'DOWN' })).toEqual({ r: 6, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 6, c: 6, dir: 'RIGHT' })).toEqual({ r: 6, c: 6, dir: 'UP' });

    expect(stepAssamOnce({ r: 6, c: 0, dir: 'DOWN' })).toEqual({ r: 6, c: 1, dir: 'UP' });
    expect(stepAssamOnce({ r: 6, c: 1, dir: 'DOWN' })).toEqual({ r: 6, c: 0, dir: 'UP' });
    expect(stepAssamOnce({ r: 6, c: 2, dir: 'DOWN' })).toEqual({ r: 6, c: 3, dir: 'UP' });
    expect(stepAssamOnce({ r: 6, c: 3, dir: 'DOWN' })).toEqual({ r: 6, c: 2, dir: 'UP' });
    expect(stepAssamOnce({ r: 6, c: 4, dir: 'DOWN' })).toEqual({ r: 6, c: 5, dir: 'UP' });
    expect(stepAssamOnce({ r: 6, c: 5, dir: 'DOWN' })).toEqual({ r: 6, c: 4, dir: 'UP' });

    expect(stepAssamOnce({ r: 0, c: 6, dir: 'RIGHT' })).toEqual({ r: 1, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 1, c: 6, dir: 'RIGHT' })).toEqual({ r: 0, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 2, c: 6, dir: 'RIGHT' })).toEqual({ r: 3, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 3, c: 6, dir: 'RIGHT' })).toEqual({ r: 2, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 4, c: 6, dir: 'RIGHT' })).toEqual({ r: 5, c: 6, dir: 'LEFT' });
    expect(stepAssamOnce({ r: 5, c: 6, dir: 'RIGHT' })).toEqual({ r: 4, c: 6, dir: 'LEFT' });
  });

  it('menghitung perpindahan multi-langkah di mana lengkungan tepi memakan 1 langkah dadu', () => {
    // Dari (0, 1) menghadap UP berjalan 3 langkah:
    // langkah 1 -> lengkungan tepi atas masuk (0, 2) DOWN
    // langkah 2 -> (1, 2) DOWN
    // langkah 3 -> (2, 2) DOWN
    const path = computeAssamPath({ r: 0, c: 1, dir: 'UP' }, 3);
    expect(path).toEqual([
      { r: 0, c: 2, dir: 'DOWN' },
      { r: 1, c: 2, dir: 'DOWN' },
      { r: 2, c: 2, dir: 'DOWN' },
    ]);
  });
});

describe('Marrakech game engine', () => {
  it('memberikan modal 30 Dirham dan karpet awal sesuai jumlah pemain', () => {
    expect(getStartingRugs(2, false)).toBe(24);
    expect(getStartingRugs(2, true)).toBe(15);
    expect(getStartingRugs(3)).toBe(15);
    expect(getStartingRugs(4)).toBe(12);

    let s = createInitialMarrakechState('MRK-1001', 'p1', 'Host');
    s = joinMarrakechPlayer(s, 'p2', 'P2').state;
    const started = startMarrakechGame(s).state;
    expect(started.players[0].dirhams).toBe(30);
    expect(started.players[0].rugsLeft).toBe(24);
    expect(started.assam).toEqual({ r: 3, c: 3, dir: 'UP' });
  });

  it('menolak putar balik 180 derajat dan menerima 90 derajat/lurus', () => {
    let s = createInitialMarrakechState('MRK-1002', 'p1', 'Host');
    s = addMarrakechBot(s).state;
    s = startMarrakechGame(s).state;

    const bad = applyChooseDirection(s, 'p1', 'DOWN');
    expect(bad.error).toBeDefined();

    const good = applyChooseDirection(s, 'p1', 'LEFT');
    expect(good.error).toBeUndefined();
    expect(good.state.assam.dir).toBe('LEFT');
    expect(good.state.turnPhase).toBe('ROLL_DICE');
  });

  it('menghitung sewa BFS ortogonal (tidak menghitung diagonal) dan menangani kebangkrutan', () => {
    let s = createInitialMarrakechState('MRK-1003', 'p1', 'P1');
    s = joinMarrakechPlayer(s, 'p2', 'P2').state;
    s = startMarrakechGame(s).state;

    // Tempatkan klaster karpet p2 terhubung ortogonal ukuran 3 di (2,3),(2,4),(1,4)
    // plus 1 petak diagonal di (3,5) yang TIDAK boleh dihitung
    const board = s.board.map((r) => [...r]);
    board[2][3] = { ownerId: 'p2', rugId: 'rug-1' };
    board[2][4] = { ownerId: 'p2', rugId: 'rug-1' };
    board[1][4] = { ownerId: 'p2', rugId: 'rug-2' };
    board[3][5] = { ownerId: 'p2', rugId: 'rug-3' };

    const cluster = computeConnectedCluster(board, { r: 2, c: 3 }, 'p2');
    expect(cluster).toHaveLength(3);

    const ready = {
      ...s,
      board,
      turnPhase: 'ROLL_DICE' as const,
      assam: { r: 3, c: 3, dir: 'UP' as const },
      players: [
        { ...s.players[0], dirhams: 2 }, // kurang dari sewa 3 -> bangkrut!
        { ...s.players[1], dirhams: 30 },
      ],
    };

    const rolled = applyRollDice(ready, 'p1', 1).state; // mendarat di (2,3) milik p2
    expect(rolled.lastRentEvent?.amountDue).toBe(3);
    expect(rolled.lastRentEvent?.amountPaid).toBe(2);
    expect(rolled.lastRentEvent?.bankrupted).toBe(true);
    expect(rolled.players[0].eliminated).toBe(true);
    expect(rolled.players[0].dirhams).toBe(0);
    expect(rolled.players[1].dirhams).toBe(32);
    expect(rolled.phase).toBe('finished'); // tersisa 1 pemain aktif -> langsung menang
    expect(rolled.winnerId).toBe('p2');
  });

  it('melarang menimpa kedua petak milik satu rugId sekaligus dan mengizinkan menimpa sebagian', () => {
    let s = createInitialMarrakechState('MRK-1004', 'p1', 'P1');
    s = joinMarrakechPlayer(s, 'p2', 'P2').state;
    s = startMarrakechGame(s).state;

    const board = s.board.map((r) => [...r]);
    board[2][3] = { ownerId: 'p2', rugId: 'rug-99' };
    board[2][4] = { ownerId: 'p2', rugId: 'rug-99' };

    const assam = { r: 3, c: 3, dir: 'UP' as const };

    // Menutupi kedua petak rug-99 -> DITOLAK
    expect(
      isLegalRugPlacement(board, assam, { r: 2, c: 3 }, { r: 2, c: 4 }).ok,
    ).toBe(false);

    // Menimpa 1 petak rug-99 + 1 petak kosong -> SAH
    expect(
      isLegalRugPlacement(board, assam, { r: 2, c: 3 }, { r: 2, c: 2 }).ok,
    ).toBe(true);

    // Menimpa Assam -> DITOLAK
    expect(
      isLegalRugPlacement(board, assam, { r: 3, c: 3 }, { r: 2, c: 3 }).ok,
    ).toBe(false);

    // Terapkan penempatan sah dan cek akhir permainan jika karpet habis semua
    const placeReady = {
      ...s,
      board,
      assam,
      turnPhase: 'PLACE_RUG' as const,
      players: [
        { ...s.players[0], dirhams: 15, rugsLeft: 1 },
        { ...s.players[1], dirhams: 14, rugsLeft: 0 },
      ],
    };

    const placed = applyPlaceRug(placeReady, 'p1', { r: 2, c: 3 }, { r: 2, c: 2 }).state;
    expect(placed.phase).toBe('finished');
    const standings = computeStandings(placed);
    expect(standings[0].playerId).toBe('p1');
    // p1 punya 15 Dirham + 2 petak di atas papan = 17 poin
    expect(standings[0].totalScore).toBe(17);
  });

  it('Bot AI selalu memilih arah & pemasangan karpet yang sah', () => {
    let s = createInitialMarrakechState('MRK-1005', 'p1', 'Host');
    s = addMarrakechBot(s).state;
    s = startMarrakechGame(s).state;

    const botDir = chooseBotDirection(s, s.players[1].id);
    expect(['UP', 'LEFT', 'RIGHT']).toContain(botDir);

    const rug = chooseBotRugPlacement(s, s.players[1].id);
    expect(rug).not.toBeNull();
    if (rug) {
      expect(isLegalRugPlacement(s.board, s.assam, rug.cell1, rug.cell2).ok).toBe(true);
    }
  });
});
