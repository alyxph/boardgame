import {
  GW_CHARACTER_MAP,
  PRESET_QUESTIONS,
  evaluatePresetQuestion,
} from './characters';
import type { GWHostState } from './types';

export type GWBotDecision =
  | { type: 'GUESS'; characterId: string }
  | { type: 'ASK'; text: string; presetId: string };

/**
 * Memilih pertanyaan terbaik yang membagi kandidat tersisa mendekati 50/50,
 * atau langsung menebak bila kandidat tinggal 1 karakter.
 */
export function chooseBotQuestionOrGuess(
  state: GWHostState,
  rng: () => number = Math.random,
): GWBotDecision {
  const candidates = state.botCandidates;
  if (candidates.length <= 1 && candidates[0]) {
    return { type: 'GUESS', characterId: candidates[0] };
  }

  const unusedQuestions = PRESET_QUESTIONS.filter(
    (q) => !state.usedPresetQuestionIds.includes(q.id),
  );
  const pool = unusedQuestions.length > 0 ? unusedQuestions : PRESET_QUESTIONS;

  let bestQuestion = pool[0];
  let bestDiff = Infinity;

  for (const q of pool) {
    let yesCount = 0;
    for (const charId of candidates) {
      const char = GW_CHARACTER_MAP.get(charId);
      if (char && evaluatePresetQuestion(char, q.id)) {
        yesCount++;
      }
    }
    const noCount = candidates.length - yesCount;
    // Hindari pertanyaan yang tidak membuang satu kandidat pun jika masih ada pilihan lain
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
  const secretChar = GW_CHARACTER_MAP.get(secretId);
  if (!secretChar || !presetId) {
    return 'no';
  }
  return evaluatePresetQuestion(secretChar, presetId) ? 'yes' : 'no';
}
