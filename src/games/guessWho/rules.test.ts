import { describe, expect, it } from 'vitest';
import {
  GW_CHARACTERS,
  GW_CHARACTER_MAP,
  evaluatePresetQuestion,
  getCharacterTraitBadges,
} from './characters';
import {
  answerGWQuestion,
  askGWQuestion,
  autoFlipByLastAnswer,
  createInitialGWHostState,
  endGWTurn,
  makeGWGuess,
  sanitizeGWStateForPlayer,
  selectGWSecretCharacter,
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
