const SESSION_KEY_PREFIX = 'boardgame_session_v2_';
export const SESSION_TTL_MS = 30 * 60 * 1000;

export type GameKind =
  | 'sequence'
  | 'guesswho'
  | 'domino'
  | 'quoridor'
  | 'tacta'
  | 'trivia'
  | 'checkers'
  | 'uno'
  | 'monopoly';

export interface SavedClientSession {
  role: 'client';
  playerId: string;
  roomCode: string;
  playerName: string;
  savedAt: number;
}

export interface SavedHostSession<T> {
  role: 'host';
  playerId: string;
  roomCode: string;
  playerName: string;
  hostState: T;
  savedAt: number;
}

export type SavedGameSession<T> = SavedClientSession | SavedHostSession<T>;

export type SavedSessionInput<T> =
  | Omit<SavedClientSession, 'savedAt'>
  | Omit<SavedHostSession<T>, 'savedAt'>;

function getStorageSafe(kind: 'session' | 'local'): Storage | null {
  try {
    if (kind === 'session') {
      return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    }
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readFromStorage<T>(
  storage: Storage | null,
  key: string,
  now: number,
): SavedGameSession<T> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameSession<T> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.savedAt !== 'number' ||
      typeof parsed.playerId !== 'string' ||
      !parsed.playerId
    ) {
      storage.removeItem(key);
      return null;
    }
    if (now - parsed.savedAt > SESSION_TTL_MS) {
      storage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGameSession<T>(
  game: GameKind,
  session: SavedSessionInput<T>,
  now: number = Date.now(),
): void {
  const key = `${SESSION_KEY_PREFIX}${game}`;
  const payload = JSON.stringify({
    ...session,
    savedAt: now,
  } as SavedGameSession<T>);

  for (const kind of ['session', 'local'] as const) {
    const storage = getStorageSafe(kind);
    if (!storage) continue;
    try {
      storage.setItem(key, payload);
    } catch {
      // abaikan jika kuota storage penuh atau dibatasi
    }
  }
}

export function loadGameSession<T>(
  game: GameKind,
  now: number = Date.now(),
): SavedGameSession<T> | null {
  const key = `${SESSION_KEY_PREFIX}${game}`;
  const sessionStor = getStorageSafe('session');
  const localStor = getStorageSafe('local');

  const fromSession = readFromStorage<T>(sessionStor, key, now);
  if (fromSession) return fromSession;

  const fromLocal = readFromStorage<T>(localStor, key, now);
  if (fromLocal && sessionStor) {
    try {
      sessionStor.setItem(key, JSON.stringify(fromLocal));
    } catch {
      // abaikan
    }
  }
  return fromLocal;
}

export function clearGameSession(game: GameKind): void {
  const key = `${SESSION_KEY_PREFIX}${game}`;
  for (const kind of ['session', 'local'] as const) {
    const storage = getStorageSafe(kind);
    if (!storage) continue;
    try {
      storage.removeItem(key);
    } catch {
      // abaikan
    }
  }
}
