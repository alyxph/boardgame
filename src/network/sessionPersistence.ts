const SESSION_KEY_PREFIX = 'boardgame_session_v1_';
export const SESSION_TTL_MS = 30 * 60 * 1000;

export type GameKind = 'sequence' | 'guesswho';

export interface SavedClientSession {
  role: 'client';
  roomCode: string;
  playerName: string;
  savedAt: number;
}

export interface SavedHostSession<T> {
  role: 'host';
  roomCode: string;
  playerName: string;
  hostState: T;
  savedAt: number;
}

export type SavedGameSession<T> = SavedClientSession | SavedHostSession<T>;

export type SavedSessionInput<T> =
  | Omit<SavedClientSession, 'savedAt'>
  | Omit<SavedHostSession<T>, 'savedAt'>;

export function saveGameSession<T>(
  game: GameKind,
  session: SavedSessionInput<T>,
  now: number = Date.now(),
): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const payload: SavedGameSession<T> = {
      ...session,
      savedAt: now,
    } as SavedGameSession<T>;
    sessionStorage.setItem(`${SESSION_KEY_PREFIX}${game}`, JSON.stringify(payload));
  } catch {
    // abaikan jika sessionStorage tidak tersedia
  }
}

export function loadGameSession<T>(
  game: GameKind,
  now: number = Date.now(),
): SavedGameSession<T> | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const key = `${SESSION_KEY_PREFIX}${game}`;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as SavedGameSession<T> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.savedAt !== 'number') {
      sessionStorage.removeItem(key);
      return null;
    }

    if (now - parsed.savedAt > SESSION_TTL_MS) {
      sessionStorage.removeItem(key);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function clearGameSession(game: GameKind): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(`${SESSION_KEY_PREFIX}${game}`);
  } catch {
    // abaikan
  }
}
