const PEER_PREFIX = 'sequence-p2p-';
const PLAYER_ID_STORAGE_KEY = 'sequence_p2p_player_id';

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [];

  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  if (env?.VITE_TURN_URL) {
    servers.push({
      urls: env.VITE_TURN_URL,
      username: env.VITE_TURN_USERNAME || undefined,
      credential: env.VITE_TURN_CREDENTIAL || undefined,
    });
  }

  servers.push(
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:openrelay.metered.ca:80' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turns:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  );

  return servers;
}

export const PEER_CONFIG: RTCConfiguration = {
  iceServers: buildIceServers(),
  iceCandidatePoolSize: 4,
};

export function generateRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SEQ-${num}`;
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\d{4}$/.test(cleaned)) {
    return `SEQ-${cleaned}`;
  }
  if (/^SEQ\d{4}$/.test(cleaned)) {
    return `SEQ-${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function roomCodeToPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(roomCode)}`;
}

export function getOrCreatePlayerId(): string {
  try {
    const existing = sessionStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `player-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(PLAYER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `player-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function setSessionPlayerId(playerId: string): void {
  try {
    if (typeof sessionStorage !== 'undefined' && playerId) {
      sessionStorage.setItem(PLAYER_ID_STORAGE_KEY, playerId);
    }
  } catch {
    // abaikan
  }
}

export function getRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  return room ? normalizeRoomCode(room) : '';
}

export function buildShareableRoomUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}
