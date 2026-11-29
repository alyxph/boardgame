import { describe, expect, it } from 'vitest';
import { dominoRoomCodeToPeerId } from '../games/domino/peerHost';
import { gwRoomCodeToPeerId } from '../games/guessWho/peerHost';
import { qrdRoomCodeToPeerId } from '../games/quoridor/p2pManager';
import { tactaRoomCodeToPeerId } from '../games/tacta/p2pManager';
import { triviaRoomCodeToPeerId } from './p2pManager';
import { generateRoomCode, normalizeRoomCode, roomCodeToPeerId } from './roomCode';

describe('roomCode helpers', () => {
  it('generates plain 4-digit numeric room codes', () => {
    for (let i = 0; i < 20; i++) {
      expect(generateRoomCode()).toMatch(/^\d{4}$/);
    }
  });

  it('normalizes 4-digit numeric room codes and rejects prefixed or invalid input', () => {
    expect(normalizeRoomCode('4821')).toBe('4821');
    expect(normalizeRoomCode(' 48 21 ')).toBe('4821');
    expect(normalizeRoomCode('SEQ-4821')).toBe('');
    expect(normalizeRoomCode('DOM-4821')).toBe('');
    expect(normalizeRoomCode('123')).toBe('');
    expect(normalizeRoomCode('12345')).toBe('');
    expect(normalizeRoomCode('abcd')).toBe('');
  });

  it('produces 6 distinct PeerJS IDs across all games for the same numeric code', () => {
    const peerIds = [
      roomCodeToPeerId('4821'),
      dominoRoomCodeToPeerId('4821'),
      gwRoomCodeToPeerId('4821'),
      qrdRoomCodeToPeerId('4821'),
      tactaRoomCodeToPeerId('4821'),
      triviaRoomCodeToPeerId('4821'),
    ];
    expect(new Set(peerIds).size).toBe(6);
  });
});

