import { describe, expect, it } from 'vitest';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  decodeRemainingLength,
  encodeRemainingLength,
  parseMqttPackets,
} from './mqttRelay';

describe('MQTT over WSS Binary Codec (mqttRelay)', () => {
  it('meng-encode dan men-decode Remaining Length untuk ukuran kecil, sedang, dan besar', () => {
    for (const size of [0, 12, 127, 128, 16383, 16384, 65535]) {
      const encoded = encodeRemainingLength(size);
      const decoded = decodeRemainingLength(new Uint8Array(encoded), 0);
      expect(decoded).not.toBeNull();
      expect(decoded!.value).toBe(size);
      expect(decoded!.bytesUsed).toBe(encoded.length);
    }
  });

  it('membuat paket CONNECT dan SUBSCRIBE MQTT 3.1.1 yang valid', () => {
    const connPkt = buildConnectPacket('client-test-1', 25);
    expect(connPkt[0]).toBe(0x10);

    const subPkt = buildSubscribePacket(7, 'bg-relay-v1/sequence/SEQ-1234/to-host');
    expect(subPkt[0]).toBe(0x82);
  });

  it('mem-parse paket PUBLISH besar (>5KB), paket tergabung, dan buffer terpotong secara akurat', () => {
    const bigPayload = JSON.stringify({
      type: 'STATE_UPDATE',
      board: Array.from({ length: 100 }, (_, i) => ({ idx: i, card: 'AS', chip: 'blue' })),
    });
    expect(bigPayload.length).toBeGreaterThan(3000);

    const pub1 = buildPublishPacket('bg-relay-v1/sequence/SEQ-1/to-client/c1', bigPayload);
    const pub2 = buildPublishPacket('bg-relay-v1/sequence/SEQ-1/to-client/c1', '{"type":"PONG"}');
    const connack = new Uint8Array([0x20, 0x02, 0x00, 0x00]);
    const pingresp = new Uint8Array([0xd0, 0x00]);

    // Gabungkan 4 paket dalam 1 stream lalu pecah di tengah-tengah
    const combined = new Uint8Array(connack.length + pub1.length + pub2.length + pingresp.length);
    let pos = 0;
    for (const part of [connack, pub1, pub2, pingresp]) {
      combined.set(part, pos);
      pos += part.length;
    }

    const splitPoint = Math.floor(combined.length / 2);
    const firstHalf = combined.subarray(0, splitPoint);
    const secondHalf = combined.subarray(splitPoint);

    const res1 = parseMqttPackets(firstHalf);
    expect(res1.packets).toEqual([{ type: 'CONNACK', returnCode: 0 }]);

    const mergedTail = new Uint8Array(res1.remaining.length + secondHalf.length);
    mergedTail.set(res1.remaining, 0);
    mergedTail.set(secondHalf, res1.remaining.length);

    const res2 = parseMqttPackets(mergedTail);
    expect(res2.remaining.length).toBe(0);
    expect(res2.packets.length).toBe(3);
    expect(res2.packets[0]).toEqual({
      type: 'PUBLISH',
      topic: 'bg-relay-v1/sequence/SEQ-1/to-client/c1',
      payload: bigPayload,
    });
    expect(res2.packets[1]).toEqual({
      type: 'PUBLISH',
      topic: 'bg-relay-v1/sequence/SEQ-1/to-client/c1',
      payload: '{"type":"PONG"}',
    });
    expect(res2.packets[2]).toEqual({ type: 'PINGRESP' });
  });
});
