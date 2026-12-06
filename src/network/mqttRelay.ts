/**
 * Transport Relay P2P tanpa backend khusus menggunakan protokol MQTT 3.1.1
 * di atas Secure WebSocket (wss://) sehingga dapat menembus jaringan berbeda,
 * CGNAT seluler, dan Symmetric NAT secara langsung dari sisi klien.
 */

export const RELAY_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
] as const;

export interface PeerLink {
  readonly id: string;
  readonly open: boolean;
  readonly isRelay: boolean;
  send(msg: unknown): void;
  close(): void;
}

export type ParsedMqttPacket =
  | { type: 'CONNACK'; returnCode: number }
  | { type: 'PUBLISH'; topic: string; payload: string }
  | { type: 'SUBACK'; packetId: number }
  | { type: 'PINGRESP' }
  | { type: 'OTHER'; packetType: number };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeRemainingLength(length: number): number[] {
  const bytes: number[] = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) {
      encodedByte |= 128;
    }
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

export function decodeRemainingLength(
  buf: Uint8Array,
  offset: number,
): { value: number; bytesUsed: number } | null {
  let multiplier = 1;
  let value = 0;
  let bytesUsed = 0;

  while (true) {
    if (offset + bytesUsed >= buf.length) return null;
    const encodedByte = buf[offset + bytesUsed];
    bytesUsed += 1;
    value += (encodedByte & 127) * multiplier;
    if ((encodedByte & 128) === 0) {
      return { value, bytesUsed };
    }
    multiplier *= 128;
    if (bytesUsed >= 4) {
      throw new Error('Malformed MQTT remaining length');
    }
  }
}

function encodeUtf8String(str: string): Uint8Array {
  const utf8 = textEncoder.encode(str);
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function buildConnectPacket(clientId: string, keepAliveSec = 25): Uint8Array {
  const protocolName = encodeUtf8String('MQTT');
  const protocolLevel = new Uint8Array([0x04]); // MQTT 3.1.1
  const connectFlags = new Uint8Array([0x02]); // Clean session
  const keepAlive = new Uint8Array([(keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff]);
  const clientIdBytes = encodeUtf8String(clientId);

  const body = concatBytes(
    protocolName,
    protocolLevel,
    connectFlags,
    keepAlive,
    clientIdBytes,
  );
  const header = new Uint8Array([0x10, ...encodeRemainingLength(body.length)]);
  return concatBytes(header, body);
}

export function buildSubscribePacket(packetId: number, topic: string): Uint8Array {
  const pid = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicBytes = encodeUtf8String(topic);
  const qos = new Uint8Array([0x00]); // QoS 0
  const body = concatBytes(pid, topicBytes, qos);
  const header = new Uint8Array([0x82, ...encodeRemainingLength(body.length)]);
  return concatBytes(header, body);
}

export function buildPublishPacket(topic: string, payloadText: string): Uint8Array {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = textEncoder.encode(payloadText);
  const body = concatBytes(topicBytes, payloadBytes);
  const header = new Uint8Array([0x30, ...encodeRemainingLength(body.length)]);
  return concatBytes(header, body);
}

export function buildPingReqPacket(): Uint8Array {
  return new Uint8Array([0xc0, 0x00]);
}

export function buildDisconnectPacket(): Uint8Array {
  return new Uint8Array([0xe0, 0x00]);
}

export function parseMqttPackets(buffer: Uint8Array): {
  packets: ParsedMqttPacket[];
  remaining: Uint8Array;
} {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    if (offset + 2 > buffer.length) break;

    const firstByte = buffer[offset];
    const packetType = (firstByte >> 4) & 0x0f;
    const flags = firstByte & 0x0f;

    const rem = decodeRemainingLength(buffer, offset + 1);
    if (!rem) break;

    const headerLen = 1 + rem.bytesUsed;
    const totalLen = headerLen + rem.value;
    if (offset + totalLen > buffer.length) break;

    const bodyStart = offset + headerLen;
    const bodyEnd = offset + totalLen;
    const body = buffer.subarray(bodyStart, bodyEnd);

    if (packetType === 2 && body.length >= 2) {
      packets.push({ type: 'CONNACK', returnCode: body[1] });
    } else if (packetType === 3 && body.length >= 2) {
      const topicLen = (body[0] << 8) | body[1];
      let cursor = 2 + topicLen;
      const topic = textDecoder.decode(body.subarray(2, cursor));
      const qos = (flags >> 1) & 0x03;
      if (qos > 0) {
        cursor += 2;
      }
      const payload = textDecoder.decode(body.subarray(cursor));
      packets.push({ type: 'PUBLISH', topic, payload });
    } else if (packetType === 9 && body.length >= 2) {
      const packetId = (body[0] << 8) | body[1];
      packets.push({ type: 'SUBACK', packetId });
    } else if (packetType === 13) {
      packets.push({ type: 'PINGRESP' });
    } else {
      packets.push({ type: 'OTHER', packetType });
    }

    offset = bodyEnd;
  }

  return {
    packets,
    remaining: offset === buffer.length ? new Uint8Array(0) : buffer.slice(offset),
  };
}

interface MqttWsOptions {
  url: string;
  clientId: string;
  subscribeTopic: string;
  onReady: () => void;
  onPublish: (topic: string, payload: string) => void;
  onClose: () => void;
}

class MqttWsConnection {
  private ws: WebSocket | null = null;
  private options: MqttWsOptions;
  private recvBuffer: Uint8Array = new Uint8Array(0);
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private closed = false;
  public ready = false;

  constructor(options: MqttWsOptions) {
    this.options = options;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closed) return;
    try {
      const ws = new WebSocket(this.options.url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        if (this.closed) {
          ws.close();
          return;
        }
        ws.send(buildConnectPacket(this.options.clientId, 25));
      };

      ws.onmessage = (ev) => {
        if (this.closed) return;
        let chunk: Uint8Array;
        if (ev.data instanceof ArrayBuffer) {
          chunk = new Uint8Array(ev.data);
        } else if (ev.data instanceof Uint8Array) {
          chunk = ev.data;
        } else {
          return;
        }

        const combined = concatBytes(this.recvBuffer, chunk);
        const parsed = parseMqttPackets(combined);
        this.recvBuffer = parsed.remaining;

        for (const pkt of parsed.packets) {
          if (pkt.type === 'CONNACK') {
            if (pkt.returnCode === 0) {
              this.startPing();
              ws.send(buildSubscribePacket(1, this.options.subscribeTopic));
            } else {
              this.forceClose();
            }
          } else if (pkt.type === 'SUBACK') {
            if (!this.ready) {
              this.ready = true;
              this.options.onReady();
            }
          } else if (pkt.type === 'PUBLISH') {
            this.options.onPublish(pkt.topic, pkt.payload);
          }
        }
      };

      ws.onerror = () => {
        this.handleClosed();
      };

      ws.onclose = () => {
        this.handleClosed();
      };
    } catch {
      this.handleClosed();
    }
  }

  private startPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(buildPingReqPacket());
        } catch {
          // abaikan
        }
      }
    }, 20000);
  }

  private handleClosed(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.ready = false;
    if (!this.closed) {
      this.closed = true;
      this.options.onClose();
    }
  }

  public publish(topic: string, payload: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(buildPublishPacket(topic, payload));
      return true;
    } catch {
      return false;
    }
  }

  public forceClose(): void {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(buildDisconnectPacket());
        }
        this.ws.close();
      } catch {
        // abaikan
      }
      this.ws = null;
    }
  }
}

interface RelayEnvelope {
  cid: string;
  msg: unknown;
}

function makeRelayClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `bg_${prefix}_${Date.now().toString(36)}_${rand}`;
}

export interface RelayHostCallbacks {
  onReady: () => void;
  onMessage: (link: PeerLink, msg: unknown) => void;
}

/**
 * Channel Relay untuk Host: terhubung ke seluruh broker WSS publik secara paralel
 * sehingga klien dari jaringan mana pun selalu menemukan Host di broker yang sama.
 */
export type RelayGameKind =
  | 'sequence'
  | 'guesswho'
  | 'domino'
  | 'quoridor'
  | 'trivia'
  | 'checkers'
  | 'tacta'
  | 'uno'
  | 'monopoly';

export class RelayHostChannel {
  private game: string;
  private roomCode: string;
  private callbacks: RelayHostCallbacks;
  private connections = new Map<string, MqttWsConnection>();
  private links = new Map<string, PeerLink>();
  private reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private closed = false;
  private readyFired = false;

  constructor(game: RelayGameKind, roomCode: string, callbacks: RelayHostCallbacks) {
    this.game = game;
    this.roomCode = roomCode;
    this.callbacks = callbacks;

    for (const brokerUrl of RELAY_BROKERS) {
      this.connectBroker(brokerUrl);
    }
  }

  private get toHostTopic(): string {
    return `bg-relay-v1/${this.game}/${this.roomCode}/to-host`;
  }

  private toClientTopic(cid: string): string {
    return `bg-relay-v1/${this.game}/${this.roomCode}/to-client/${cid}`;
  }

  private connectBroker(brokerUrl: string): void {
    if (this.closed) return;
    const existing = this.connections.get(brokerUrl);
    if (existing) existing.forceClose();

    const conn = new MqttWsConnection({
      url: brokerUrl,
      clientId: makeRelayClientId(`h_${this.roomCode}`),
      subscribeTopic: this.toHostTopic,
      onReady: () => {
        if (this.closed) return;
        if (!this.readyFired) {
          this.readyFired = true;
          this.callbacks.onReady();
        }
      },
      onPublish: (_topic, payload) => {
        if (this.closed) return;
        try {
          const parsed = JSON.parse(payload) as RelayEnvelope;
          if (!parsed || typeof parsed.cid !== 'string' || !parsed.msg) return;

          const linkId = `relay:${parsed.cid}`;
          let link = this.links.get(linkId);
          if (!link) {
            const targetTopic = this.toClientTopic(parsed.cid);
            link = {
              id: linkId,
              isRelay: true,
              get open() {
                return !closedRef() && conn.ready;
              },
              send: (msg: unknown) => {
                conn.publish(targetTopic, JSON.stringify(msg));
              },
              close: () => {
                this.links.delete(linkId);
              },
            };
            const closedRef = () => this.closed;
            this.links.set(linkId, link);
          }

          this.callbacks.onMessage(link, parsed.msg);
        } catch {
          // abaikan payload tidak valid
        }
      },
      onClose: () => {
        if (this.closed) return;
        if (this.reconnectTimers.has(brokerUrl)) return;
        const t = setTimeout(() => {
          this.reconnectTimers.delete(brokerUrl);
          if (!this.closed) {
            this.connectBroker(brokerUrl);
          }
        }, 2500);
        this.reconnectTimers.set(brokerUrl, t);
      },
    });

    this.connections.set(brokerUrl, conn);
  }

  public ensureConnected(): void {
    if (this.closed) return;
    for (const brokerUrl of RELAY_BROKERS) {
      const conn = this.connections.get(brokerUrl);
      if (!conn || !conn.ready) {
        const pending = this.reconnectTimers.get(brokerUrl);
        if (pending) {
          clearTimeout(pending);
          this.reconnectTimers.delete(brokerUrl);
        }
        this.connectBroker(brokerUrl);
      }
    }
  }

  public isReady(): boolean {
    for (const conn of this.connections.values()) {
      if (conn.ready) return true;
    }
    return false;
  }

  public close(): void {
    this.closed = true;
    for (const t of this.reconnectTimers.values()) {
      clearTimeout(t);
    }
    this.reconnectTimers.clear();
    for (const conn of this.connections.values()) {
      conn.forceClose();
    }
    this.connections.clear();
    this.links.clear();
  }
}

export interface RelayClientCallbacks {
  onOpen: () => void;
  onMessage: (msg: unknown) => void;
  onClose: () => void;
  onError: (reason: string) => void;
}

const BROKER_CONNECT_TIMEOUT_MS = 4500;

/**
 * Channel Relay untuk Client: mencoba broker WSS publik berurutan hingga tersambung.
 */
export class RelayClientChannel {
  private game: string;
  private roomCode: string;
  private cid: string;
  private callbacks: RelayClientCallbacks;
  private conn: MqttWsConnection | null = null;
  private brokerIndex = 0;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;
  private opened = false;
  private closed = false;

  constructor(
    game: RelayGameKind,
    roomCode: string,
    callbacks: RelayClientCallbacks,
  ) {
    this.game = game;
    this.roomCode = roomCode;
    this.cid = makeRelayClientId('c').slice(-12);
    this.callbacks = callbacks;
    this.tryNextBroker();
  }

  private get toHostTopic(): string {
    return `bg-relay-v1/${this.game}/${this.roomCode}/to-host`;
  }

  private get toClientTopic(): string {
    return `bg-relay-v1/${this.game}/${this.roomCode}/to-client/${this.cid}`;
  }

  private clearStepTimer(): void {
    if (this.stepTimer) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private tryNextBroker(): void {
    if (this.closed) return;
    this.clearStepTimer();
    if (this.conn) {
      this.conn.forceClose();
      this.conn = null;
    }

    if (this.brokerIndex >= RELAY_BROKERS.length) {
      this.closed = true;
      this.callbacks.onError('Semua server Relay Online tidak dapat dijangkau.');
      return;
    }

    const brokerUrl = RELAY_BROKERS[this.brokerIndex];
    this.brokerIndex += 1;
    let settledThisBroker = false;

    const conn = new MqttWsConnection({
      url: brokerUrl,
      clientId: makeRelayClientId(`c_${this.cid}`),
      subscribeTopic: this.toClientTopic,
      onReady: () => {
        if (this.closed || settledThisBroker) return;
        settledThisBroker = true;
        this.clearStepTimer();
        this.opened = true;
        this.callbacks.onOpen();
      },
      onPublish: (_topic, payload) => {
        if (this.closed) return;
        try {
          const msg = JSON.parse(payload) as unknown;
          this.callbacks.onMessage(msg);
        } catch {
          // abaikan
        }
      },
      onClose: () => {
        if (this.closed) return;
        if (!this.opened) {
          if (!settledThisBroker) {
            settledThisBroker = true;
            this.tryNextBroker();
          }
        } else {
          this.closed = true;
          this.callbacks.onClose();
        }
      },
    });
    this.conn = conn;

    this.stepTimer = setTimeout(() => {
      if (!this.closed && !settledThisBroker && !this.opened) {
        settledThisBroker = true;
        conn.forceClose();
        this.tryNextBroker();
      }
    }, BROKER_CONNECT_TIMEOUT_MS);
  }

  public get open(): boolean {
    return !this.closed && this.opened && Boolean(this.conn?.ready);
  }

  public send(msg: unknown): boolean {
    if (!this.open || !this.conn) return false;
    const envelope: RelayEnvelope = { cid: this.cid, msg };
    return this.conn.publish(this.toHostTopic, JSON.stringify(envelope));
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearStepTimer();
    if (this.conn) {
      this.conn.forceClose();
      this.conn = null;
    }
  }
}
