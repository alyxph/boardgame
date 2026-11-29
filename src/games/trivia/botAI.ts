interface BotProfile {
  accuracy: number;
  minRatio: number;
  maxRatio: number;
}

const BOT_PROFILES: readonly BotProfile[] = [
  { accuracy: 0.78, minRatio: 0.16, maxRatio: 0.45 },
  { accuracy: 0.72, minRatio: 0.22, maxRatio: 0.56 },
  { accuracy: 0.66, minRatio: 0.28, maxRatio: 0.68 },
  { accuracy: 0.82, minRatio: 0.14, maxRatio: 0.42 },
  { accuracy: 0.62, minRatio: 0.3, maxRatio: 0.72 },
];

export const BOT_DISPLAY_NAMES = [
  'Bot Raka',
  'Bot Nisa',
  'Bot Dimas',
  'Bot Tari',
  'Bot Bagas',
  'Bot Maya',
] as const;

/**
 * Menentukan waktu respon dan pilihan jawaban Bot AI secara natural
 * sesuai profil akurasi & kecepatan masing-masing bot.
 */
export function planBotAnswer(
  botIndex: number,
  correctIndex: 0 | 1 | 2 | 3,
  durationSec: number,
  rng: () => number = Math.random,
): { delayMs: number; selectedIndex: 0 | 1 | 2 | 3 } {
  const profile = BOT_PROFILES[Math.abs(botIndex) % BOT_PROFILES.length];
  const durationMs = durationSec * 1000;

  const minMs = Math.max(1400, Math.round(durationMs * profile.minRatio));
  const maxMs = Math.max(minMs + 400, Math.round(durationMs * profile.maxRatio));
  const delayMs = Math.min(
    durationMs - 600,
    Math.round(minMs + rng() * (maxMs - minMs)),
  );

  const isRight = rng() < profile.accuracy;
  if (isRight) {
    return { delayMs, selectedIndex: correctIndex };
  }

  const wrongChoices = ([0, 1, 2, 3] as const).filter((idx) => idx !== correctIndex);
  const picked = wrongChoices[Math.floor(rng() * wrongChoices.length)] ?? wrongChoices[0];
  return { delayMs, selectedIndex: picked };
}
