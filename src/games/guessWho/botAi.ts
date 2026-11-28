import { evaluateThemeQuestion, getThemeQuestions } from './themes';
import type { GWHostState, GWTheme } from './types';

export type GWBotDecision =
  | { type: 'GUESS'; characterId: string }
  | { type: 'ASK'; text: string; presetId: string };

/**
 * Memilih pertanyaan terbaik sesuai tema aktif yang membagi kandidat tersisa mendekati 50/50,
 * atau langsung menebak bila kandidat tinggal 1 pilihan.
 */
export function chooseBotQuestionOrGuess(
  state: GWHostState,
  rng: () => number = Math.random,
): GWBotDecision {
  const candidates = state.botCandidates;
  if (candidates.length <= 1 && candidates[0]) {
    return { type: 'GUESS', characterId: candidates[0] };
  }

  const theme: GWTheme = state.theme ?? 'people';
  const allQuestions = getThemeQuestions(theme);
  const botId = state.players.find((p) => p.isBot)?.id;
  const botAskedIds = botId ? state.askedPresetIdsByPlayer?.[botId] ?? [] : [];
  const unusedQuestions = allQuestions.filter((q) => !botAskedIds.includes(q.id));
  const pool = unusedQuestions.length > 0 ? unusedQuestions : allQuestions;

  let bestQuestion = pool[0];
  let bestDiff = Infinity;

  for (const q of pool) {
    let yesCount = 0;
    for (const itemId of candidates) {
      if (evaluateThemeQuestion(theme, itemId, q.id)) {
        yesCount++;
      }
    }
    const noCount = candidates.length - yesCount;
    const diff = Math.abs(yesCount - noCount) + rng() * 0.2;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestQuestion = q;
    }
  }

  return {
    type: 'ASK',
    text: bestQuestion.text,
    presetId: bestQuestion.id,
  };
}

/**
 * Bot AI menjawab pertanyaan berdasarkan kartu rahasia yang dipegangnya.
 */
export function getBotAnswer(
  state: GWHostState,
  botId: string,
  presetId?: string,
): 'yes' | 'no' {
  const secretId = state.secretCharacters[botId];
  if (!secretId || !presetId) {
    return 'no';
  }
  const theme: GWTheme = state.theme ?? 'people';
  return evaluateThemeQuestion(theme, secretId, presetId) ? 'yes' : 'no';
}
