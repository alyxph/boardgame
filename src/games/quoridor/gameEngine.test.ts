import { describe, expect, it } from 'vitest';
import {
  addQuoridorBot,
  applyMovePawn,
  applyPlaceWall,
  createInitialQuoridorState,
  getLegalPawnMoves,
  startQuoridorGame,
  validateWallPlacement,
} from './gameEngine';
import { chooseQuoridorBotAction, getShortestPath } from './pathfinding';
import { hasWallCollision, isBlockedByWall } from './wallLogic';

describe('Quoridor engine & BFS rules', () => {
  it('menyiapkan posisi awal & jumlah tembok untuk mode 2P (10 tembok) dan 4P (5 tembok)', () => {
    let s2 = createInitialQuoridorState('QRD-1001', 'p1', 'P1', 2);
    s2 = addQuoridorBot(s2).state;
    const g2 = startQuoridorGame(s2).state;
    expect(g2.players).toHaveLength(2);
    expect(g2.players[0].pos).toEqual({ r: 8, c: 4 });
    expect(g2.players[0].goal).toEqual({ axis: 'r', value: 0 });
    expect(g2.players[0].wallsLeft).toBe(10);
    expect(g2.players[1].pos).toEqual({ r: 0, c: 4 });
    expect(g2.players[1].goal).toEqual({ axis: 'r', value: 8 });
    expect(g2.players[1].wallsLeft).toBe(10);

    let s4 = createInitialQuoridorState('QRD-1002', 'p1', 'P1', 4);
    s4 = addQuoridorBot(s4).state;
    s4 = addQuoridorBot(s4).state;
    s4 = addQuoridorBot(s4).state;
    const g4 = startQuoridorGame(s4).state;
    expect(g4.players).toHaveLength(4);
    expect(g4.players.every((p) => p.wallsLeft === 5)).toBe(true);
    expect(g4.players[1].pos).toEqual({ r: 4, c: 0 });
    expect(g4.players[1].goal).toEqual({ axis: 'c', value: 8 });
  });

  it('memvalidasi tabrakan, tumpang tindih, dan persilangan tembok 8x8', () => {
    const walls = [
      { id: 'w1', r: 3, c: 4, orientation: 'H' as const, placedByPlayerId: 'p1' },
    ];

    expect(hasWallCollision(walls, { r: 3, c: 4, orientation: 'H' })).toBe(true);
    expect(hasWallCollision(walls, { r: 3, c: 3, orientation: 'H' })).toBe(true);
    expect(hasWallCollision(walls, { r: 3, c: 5, orientation: 'H' })).toBe(true);
    expect(hasWallCollision(walls, { r: 3, c: 4, orientation: 'V' })).toBe(true); // silang!

    expect(hasWallCollision(walls, { r: 3, c: 6, orientation: 'H' })).toBe(false);
    expect(hasWallCollision(walls, { r: 3, c: 3, orientation: 'V' })).toBe(false);

    expect(isBlockedByWall(walls, 3, 4, 4, 4)).toBe(true);
    expect(isBlockedByWall(walls, 3, 5, 4, 5)).toBe(true);
    expect(isBlockedByWall(walls, 3, 6, 4, 6)).toBe(false);
  });

  it('menangani lompat lurus dan lompat diagonal ketika belakang lawan terhalang tembok atau bidak lain', () => {
    let s = createInitialQuoridorState('QRD-1003', 'p1', 'P1', 2);
    s = addQuoridorBot(s).state;
    const started = startQuoridorGame(s).state;

    // Hadapkan P1 (5,4) dan P2 (4,4) -> tanpa tembok, P1 boleh lompat lurus ke (3,4)
    const faceOff = {
      ...started,
      players: [
        { ...started.players[0], pos: { r: 5, c: 4 } },
        { ...started.players[1], pos: { r: 4, c: 4 } },
      ],
    };
    const straightMoves = getLegalPawnMoves(faceOff, 'p1');
    expect(straightMoves).toContainEqual({ r: 3, c: 4 });
    expect(straightMoves).not.toContainEqual({ r: 4, c: 3 });

    // Pasang tembok H tepat di belakang P2 (antara baris 3 dan 4) -> wajib bisa lompat diagonal ke (4,3) dan (4,5)
    const blockedBehind = {
      ...faceOff,
      walls: [{ id: 'w1', r: 3, c: 4, orientation: 'H' as const, placedByPlayerId: 'p2' }],
    };
    const diagMoves = getLegalPawnMoves(blockedBehind, 'p1');
    expect(diagMoves).not.toContainEqual({ r: 3, c: 4 });
    expect(diagMoves).toContainEqual({ r: 4, c: 3 });
    expect(diagMoves).toContainEqual({ r: 4, c: 5 });
  });

  it('menolak tembok yang mengurung total jalan ke finish via BFS dan mendeteksi kemenangan', () => {
    let s = createInitialQuoridorState('QRD-1004', 'p1', 'P1', 2);
    s = addQuoridorBot(s).state;
    const started = startQuoridorGame(s).state;

    // P2 berada di pojok (0, 0) dengan tembok V di (0, 0) memblokir ke kanan dari (0,0) & (1,0)
    // Lalu coba pasang tembok H di (0, 0) untuk mengurung P2 di kolom 0? Cek: jika H di (0,0) & V di (0,0) -> terkurung?
    // Tidak, V di (0,0) memblokir (0,0)<->(0,1) dan (1,0)<->(1,1). Jika tambah H di (0,0) memblokir (0,0)<->(1,0) dan (0,1)<->(1,1),
    // maka (0,0) benar-benar terkunci!
    const trappedSetup = {
      ...started,
      players: [
        { ...started.players[0], pos: { r: 1, c: 4 } },
        { ...started.players[1], pos: { r: 0, c: 0 } },
      ],
      walls: [{ id: 'w-v', r: 0, c: 0, orientation: 'V' as const, placedByPlayerId: 'p1' }],
    };

    const illegal = validateWallPlacement(trappedSetup, 'p1', 0, 0, 'H');
    // H di (0,0) ditolak karena menyilang V(0,0) DAN/ATAU cek jika V di (0,0) diganti V di (1,0) -> H(1,0)
    expect(illegal.ok).toBe(false);

    // Uji murni BFS enclosure (tanpa tabrakan tembok):
    // P2 di (0,0), V di (0,0) dan (0,1)? Tidak, V(0,0) memblokir c=0<->c=1 di r=0,1.
    // Jika ditambah H(1,0) memblokir r=1<->r=2 di c=0,1? Masih ada jalan lewat r=1->c=1? Terhalang V(0,0)!
    // Jadi V(0,0) + H(1,0) mengurung total { (0,0), (1,0) } tanpa bersilangan!
    const pureBfs = validateWallPlacement(trappedSetup, 'p1', 1, 0, 'H');
    expect(pureBfs.ok).toBe(false);
    expect(pureBfs.reason).toContain('jalan');

    // Uji menang saat mencapai baris finish (r=0 untuk P1)
    const winRes = applyMovePawn(trappedSetup, 'p1', { r: 0, c: 4 });
    expect(winRes.error).toBeUndefined();
    expect(winRes.state.phase).toBe('finished');
    expect(winRes.state.winnerId).toBe('p1');
  });

  it('Bot AI memilih aksi sah berdasarkan BFS terpendek', () => {
    let s = createInitialQuoridorState('QRD-1005', 'p1', 'P1', 2);
    s = addQuoridorBot(s).state;
    const g = startQuoridorGame(s).state;
    const botId = g.players[1].id;
    const botTurn = { ...g, currentTurnIndex: 1 };

    const shortest = getShortestPath(botTurn.walls, botTurn.players[1].pos, botTurn.players[1].goal);
    expect(shortest).not.toBeNull();

    const legal = getLegalPawnMoves(botTurn, botId);
    const decision = chooseQuoridorBotAction(botTurn, botId, legal, () => 0.9);
    expect(decision.type).toBe('move');
    if (decision.type === 'move') {
      const moved = applyMovePawn(botTurn, botId, { r: decision.r, c: decision.c });
      expect(moved.error).toBeUndefined();
    }

    const wallMove = applyPlaceWall(g, 'p1', 2, 3, 'H');
    expect(wallMove.error).toBeUndefined();
    expect(wallMove.state.walls).toHaveLength(1);
    expect(wallMove.state.players[0].wallsLeft).toBe(9);
  });
});
