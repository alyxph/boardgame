import { describe, expect, it } from 'vitest';
import {
  GW_CHARACTERS,
  GW_CHARACTER_MAP,
  evaluatePresetQuestion,
  getCharacterTraitBadges,
} from './characters';
import {
  FOOD_PRESET_QUESTIONS,
  GW_FOODS,
  GW_FOOD_MAP,
  evaluateFoodPresetQuestion,
  getFoodTraitBadges,
} from './foods';
import {
  GW_NUMBERS,
  GW_NUMBER_MAP,
  NUMBER_PRESET_QUESTIONS,
  evaluateNumberPresetQuestion,
  getNumberTraitBadges,
} from './numbers';
import {
  answerGWQuestion,
  askGWQuestion,
  autoFlipByLastAnswer,
  createInitialGWHostState,
  endGWTurn,
  makeGWGuess,
  sanitizeGWStateForPlayer,
  selectGWSecretCharacter,
  setGWTheme,
  startGWGame,
  toggleGWFlip,
} from './rules';
import { chooseBotQuestionOrGuess, getBotAnswer } from './botAi';

function startAndPickSecret(
  playerSecretId = 'anita',
  vsBot = true,
) {
  let state = createInitialGWHostState('GW-1000', { id: 'p1', name: 'Andi' }, vsBot);
  state = startGWGame(state, () => 0.1).state;
  state = selectGWSecretCharacter(state, 'p1', playerSecretId).state;
  return state;
}

describe('Tebak Siapa (Guess Who?) — Karakter & Aturan', () => {
  it('memiliki tepat 24 karakter unik termasuk Charles dan menghasilkan badge ciri yang akurat', () => {
    expect(GW_CHARACTERS.length).toBe(24);
    const ids = new Set(GW_CHARACTERS.map((c) => c.id));
    expect(ids.size).toBe(24);

    const charles = GW_CHARACTER_MAP.get('charles')!;
    expect(charles.traits.hairColor).toBe('pirang');
    expect(charles.traits.mustache).toBe(true);

    const susan = GW_CHARACTER_MAP.get('susan')!;
    const susanBadges = getCharacterTraitBadges(susan);
    expect(susanBadges).toContain('Wanita');
    expect(susanBadges).toContain('Rambut Putih (Panjang)');
    expect(susanBadges).toContain('Mata Biru');
    expect(susanBadges).toContain('Memakai Anting');
    expect(susanBadges).toContain('Pipi Merona');
  });

  it('memasuki fase memilih karakter rahasia secara bebas sebelum bermain', () => {
    let state = createInitialGWHostState('GW-1001', { id: 'p1', name: 'Andi' }, true);
    state = startGWGame(state, () => 0.2).state;
    expect(state.phase).toBe('selecting');
    expect(state.secretCharacters['gw-bot']).toBeDefined();
    expect(state.secretCharacters['p1']).toBeUndefined();

    const sanitizedBefore = sanitizeGWStateForPlayer(state, 'p1');
    expect(sanitizedBefore.opponentHasSelectedSecret).toBe(true);
    expect(sanitizedBefore.revealedSecrets).toBeUndefined();

    const selected = selectGWSecretCharacter(state, 'p1', 'susan');
    expect(selected.error).toBeUndefined();
    expect(selected.state.phase).toBe('playing');
    expect(selected.state.secretCharacters['p1']).toBe('susan');

    const sanitizedPlaying = sanitizeGWStateForPlayer(selected.state, 'p1');
    expect(sanitizedPlaying.mySecretCharacterId).toBe('susan');
    expect(sanitizedPlaying.revealedSecrets).toBeUndefined();

    // Tebak langsung karakter rahasia bot -> menang & kartu rahasia terbuka
    const botSecret = selected.state.secretCharacters['gw-bot'];
    const won = makeGWGuess(selected.state, 'p1', botSecret);
    expect(won.error).toBeUndefined();
    expect(won.state.phase).toBe('finished');
    expect(won.state.winnerPlayerId).toBe('p1');

    const sanitizedEnd = sanitizeGWStateForPlayer(won.state, 'p1');
    expect(sanitizedEnd.revealedSecrets?.['gw-bot']).toBe(botSecret);
  });

  it('menjalankan alur bertanya -> dijawab -> auto-flip -> akhiri giliran dengan akurat', () => {
    const state = startAndPickSecret('alex', true);

    const asked = askGWQuestion(state, 'p1', 'Apakah dia memakai kacamata?', 'glasses');
    expect(asked.error).toBeUndefined();
    expect(asked.state.turnStage).toBe('answering');

    const botSecretChar = GW_CHARACTER_MAP.get(asked.state.secretCharacters['gw-bot'])!;
    const expectedAnswer = evaluatePresetQuestion(botSecretChar, 'glasses') ? 'yes' : 'no';
    expect(getBotAnswer(asked.state, 'gw-bot', 'glasses')).toBe(expectedAnswer);

    const answered = answerGWQuestion(asked.state, 'gw-bot', expectedAnswer);
    expect(answered.error).toBeUndefined();
    expect(answered.state.turnStage).toBe('eliminating');

    const autoFlipped = autoFlipByLastAnswer(answered.state, 'p1');
    expect(autoFlipped.error).toBeUndefined();
    expect(autoFlipped.state.flippedByPlayer['p1']).not.toContain(botSecretChar.id);

    const toggled = toggleGWFlip(autoFlipped.state, 'p1', botSecretChar.id);
    expect(toggled.state.flippedByPlayer['p1']).toContain(botSecretChar.id);

    const ended = endGWTurn(autoFlipped.state, 'p1');
    expect(ended.error).toBeUndefined();
    expect(ended.state.currentTurnIndex).toBe(1);
    expect(ended.state.turnStage).toBe('asking');
  });

  it('Bot AI mempersempit kandidat dan menebak saat tinggal 1 kandidat', () => {
    const state = startAndPickSecret('david', true);
    state.currentTurnIndex = 1;

    const decisionAsk = chooseBotQuestionOrGuess(state, () => 0);
    expect(decisionAsk.type).toBe('ASK');

    state.botCandidates = ['charles'];
    const decisionGuess = chooseBotQuestionOrGuess(state, () => 0);
    expect(decisionGuess).toEqual({ type: 'GUESS', characterId: 'charles' });
  });
});

describe('Guess What? — Tema Tebak Makanan', () => {
  it('memiliki tepat 24 makanan dengan kombinasi jawaban pertanyaan yang 100% unik', () => {
    expect(GW_FOODS.length).toBe(24);
    const ids = new Set(GW_FOODS.map((f) => f.id));
    expect(ids.size).toBe(24);

    const signatures = new Set(
      GW_FOODS.map((food) =>
        FOOD_PRESET_QUESTIONS.map((q) =>
          evaluateFoodPresetQuestion(food, q.id) ? '1' : '0',
        ).join(''),
      ),
    );
    expect(signatures.size).toBe(24);

    const bakso = GW_FOOD_MAP.get('bakso')!;
    const baksoBadges = getFoodTraitBadges(bakso);
    expect(baksoBadges).toContain('Kuliner Indonesia');
    expect(baksoBadges).toContain('Berkuah');
    expect(baksoBadges).toContain('Daging Sapi');
  });

  it('menjalankan permainan Tebak Makanan penuh termasuk pertanyaan kuah dan Bot AI', () => {
    let state = createInitialGWHostState('GW-2002', { id: 'p1', name: 'Sari' }, true, 'people');
    state = setGWTheme(state, 'food');
    expect(state.theme).toBe('food');

    state = startGWGame(state, () => 0).state;
    expect(state.phase).toBe('selecting');
    expect(GW_FOOD_MAP.has(state.secretCharacters['gw-bot'])).toBe(true);

    const picked = selectGWSecretCharacter(state, 'p1', 'soto_ayam').state;
    expect(picked.phase).toBe('playing');

    const asked = askGWQuestion(picked, 'p1', 'Apakah makanan ini berkuah?', 'food_broth').state;
    // Pertanyaan p1 tidak menandai "Sudah" pada daftar pertanyaan milik lawan/bot
    expect(sanitizeGWStateForPlayer(asked, 'p1').usedPresetQuestionIds).toContain('food_broth');
    expect(sanitizeGWStateForPlayer(asked, 'gw-bot').usedPresetQuestionIds).not.toContain(
      'food_broth',
    );
    const expectedAns = evaluateFoodPresetQuestion(
      GW_FOOD_MAP.get(asked.secretCharacters['gw-bot'])!,
      'food_broth',
    )
      ? 'yes'
      : 'no';
    expect(getBotAnswer(asked, 'gw-bot', 'food_broth')).toBe(expectedAns);

    const answered = answerGWQuestion(asked, 'gw-bot', expectedAns).state;
    const autoFlipped = autoFlipByLastAnswer(answered, 'p1').state;
    expect(autoFlipped.flippedByPlayer['p1']).not.toContain(asked.secretCharacters['gw-bot']);

    // Cek giliran Bot bertanya tentang makanan
    const botTurnState = endGWTurn(autoFlipped, 'p1').state;
    const botAsk = chooseBotQuestionOrGuess(botTurnState, () => 0);
    expect(botAsk.type).toBe('ASK');
    if (botAsk.type === 'ASK') {
      expect(FOOD_PRESET_QUESTIONS.some((q) => q.id === botAsk.presetId)).toBe(true);
    }
  });
});

describe('Guess What? — Tema Tebak Angka', () => {
  it('memiliki 24 angka (1–24) dengan kombinasi jawaban pertanyaan yang 100% unik', () => {
    expect(GW_NUMBERS.length).toBe(24);
    const ids = new Set(GW_NUMBERS.map((n) => n.id));
    expect(ids.size).toBe(24);

    const signatures = new Set(
      GW_NUMBERS.map((item) =>
        NUMBER_PRESET_QUESTIONS.map((q) =>
          evaluateNumberPresetQuestion(item, q.id) ? '1' : '0',
        ).join(''),
      ),
    );
    expect(signatures.size).toBe(24);

    const twelve = GW_NUMBER_MAP.get('num_12')!;
    const twelveBadges = getNumberTraitBadges(twelve);
    expect(twelveBadges).toContain('2 Digit');
    expect(twelveBadges).toContain('Genap');
    expect(twelveBadges).toContain('Kelipatan 3');
    expect(twelveBadges).toContain('Kelipatan 4');
    expect(twelveBadges).toContain('Faktor dari 24');

    const seven = GW_NUMBER_MAP.get('num_7')!;
    const sevenBadges = getNumberTraitBadges(seven);
    expect(sevenBadges).toContain('1 Digit');
    expect(sevenBadges).toContain('Ganjil');
    expect(sevenBadges).toContain('Bilangan Prima');
  });

  it('menjalankan permainan Tebak Angka penuh termasuk pertanyaan prima, auto-flip, dan Bot AI', () => {
    let state = createInitialGWHostState('GW-3003', { id: 'p1', name: 'Bima' }, true, 'people');
    state = setGWTheme(state, 'number');
    expect(state.theme).toBe('number');

    state = startGWGame(state, () => 0.1).state;
    expect(state.phase).toBe('selecting');
    expect(GW_NUMBER_MAP.has(state.secretCharacters['gw-bot'])).toBe(true);

    const picked = selectGWSecretCharacter(state, 'p1', 'num_13').state;
    expect(picked.phase).toBe('playing');

    const asked = askGWQuestion(picked, 'p1', 'Apakah angka ini bilangan prima?', 'num_prime').state;
    const expectedAns = evaluateNumberPresetQuestion(
      GW_NUMBER_MAP.get(asked.secretCharacters['gw-bot'])!,
      'num_prime',
    )
      ? 'yes'
      : 'no';
    expect(getBotAnswer(asked, 'gw-bot', 'num_prime')).toBe(expectedAns);

    const answered = answerGWQuestion(asked, 'gw-bot', expectedAns).state;
    const autoFlipped = autoFlipByLastAnswer(answered, 'p1').state;
    expect(autoFlipped.flippedByPlayer['p1']).not.toContain(asked.secretCharacters['gw-bot']);

    const botTurnState = endGWTurn(autoFlipped, 'p1').state;
    const botAsk = chooseBotQuestionOrGuess(botTurnState, () => 0);
    expect(botAsk.type).toBe('ASK');
    if (botAsk.type === 'ASK') {
      expect(NUMBER_PRESET_QUESTIONS.some((q) => q.id === botAsk.presetId)).toBe(true);
    }
  });
});
