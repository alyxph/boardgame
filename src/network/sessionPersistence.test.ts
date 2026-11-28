import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearGameSession,
  loadGameSession,
  saveGameSession,
  SESSION_TTL_MS,
} from './sessionPersistence';
import {
  addOrReconnectPlayer,
  createInitialHostState,
  markPlayerDisconnected,
  sanitizeStateForPlayer,
  startGame,
} from '../game/rules';
import {
  createInitialGWHostState,
  joinGWPlayer,
  markGWPlayerDisconnected,
  sanitizeGWStateForPlayer,
  selectGWSecretCharacter,
  startGWGame,
} from '../games/guessWho/rules';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('Session Persistence & Reconnect State Recovery', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('menyimpan, memuat, kedaluwarsa (TTL), dan fallback ke localStorage saat sessionStorage terhapus', () => {
    const t0 = 1_000_000;
    saveGameSession(
      'sequence',
      {
        role: 'client',
        playerId: 'uuid-budi',
        roomCode: 'SEQ-4821',
        playerName: 'Budi',
      },
      t0,
    );

    // Simulasikan OS HP mematikan tab/PWA (sessionStorage kosong, localStorage tetap ada)
    globalThis.sessionStorage.clear();

    const loadedFromLocal = loadGameSession('sequence', t0 + 60_000);
    expect(loadedFromLocal).toEqual({
      role: 'client',
      playerId: 'uuid-budi',
      roomCode: 'SEQ-4821',
      playerName: 'Budi',
      savedAt: t0,
    });

    // Setelah melewati TTL 30 menit, sesi otomatis dihapus dari kedua storage
    const loadedExpired = loadGameSession('sequence', t0 + SESSION_TTL_MS + 1);
    expect(loadedExpired).toBeNull();
    expect(loadGameSession('sequence', t0 + 100)).toBeNull();

    // Uji clearGameSession membersihkan sessionStorage & localStorage
    saveGameSession(
      'guesswho',
      {
        role: 'host',
        playerId: 'uuid-sari',
        roomCode: 'GW-7777',
        playerName: 'Sari',
        hostState: createInitialGWHostState('GW-7777', { id: 'uuid-sari', name: 'Sari' }, false),
      },
      t0,
    );
    clearGameSession('guesswho');
    expect(loadGameSession('guesswho', t0 + 100)).toBeNull();
  });

  it('memulihkan kartu tangan yang sama persis saat pemain Sequence reconnect di tengah permainan', () => {
    let state = createInitialHostState('SEQ-5555', { id: 'host', name: 'Host' });
    state = addOrReconnectPlayer(state, 'p2', 'Budi').state;
    state = startGame(state, () => 0.4).state;
    const originalHandP2 = [...state.hands['p2']];

    state = markPlayerDisconnected(state, 'p2');
    expect(state.players.find((p) => p.id === 'p2')?.connected).toBe(false);

    const reconnected = addOrReconnectPlayer(state, 'p2', 'Budi');
    expect(reconnected.error).toBeUndefined();
    expect(reconnected.state.players.find((p) => p.id === 'p2')?.connected).toBe(true);

    const sanitizedP2 = sanitizeStateForPlayer(reconnected.state, 'p2');
    expect(sanitizedP2.myHand).toEqual(originalHandP2);
  });

  it('memulihkan kartu rahasia & papan tertutup saat pemain Tebak Siapa reconnect', () => {
    let state = createInitialGWHostState('GW-5555', { id: 'host', name: 'Host' }, false);
    state = joinGWPlayer(state, 'p2', 'Sari').state;
    state = startGWGame(state).state;
    state = selectGWSecretCharacter(state, 'host', 'alex').state;
    state = selectGWSecretCharacter(state, 'p2', 'susan').state;
    state.flippedByPlayer['p2'] = ['bill', 'max'];

    state = markGWPlayerDisconnected(state, 'p2');
    expect(state.players.find((p) => p.id === 'p2')?.connected).toBe(false);

    const reconnected = joinGWPlayer(state, 'p2', 'Sari');
    expect(reconnected.error).toBeUndefined();
    expect(reconnected.state.players.find((p) => p.id === 'p2')?.connected).toBe(true);

    const sanitizedP2 = sanitizeGWStateForPlayer(reconnected.state, 'p2');
    expect(sanitizedP2.mySecretCharacterId).toBe('susan');
    expect(sanitizedP2.myFlippedIds).toEqual(['bill', 'max']);
  });
});
