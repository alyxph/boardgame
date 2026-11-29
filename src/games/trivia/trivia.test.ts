import { describe, expect, it } from 'vitest';
import { generateTriviaRoomCode, normalizeTriviaRoomCode } from '../../network/p2pManager';
import { planBotAnswer } from './botAI';
import {
  TRIVIA_CATEGORIES,
  TRIVIA_QUESTIONS,
  parseCustomQuestionsJson,
} from './questions';
import {
  calculateFastestBonus,
  calculateSpeedBasePoints,
  calculateStreakBonus,
} from './scoring';
import {
  addTriviaPlayer,
  advanceAfterReveal,
  advanceToQuestion,
  createWaitingTriviaState,
  prepareRoundQuestion,
  revealCurrentQuestion,
  sanitizeTriviaState,
  startTriviaGame,
  submitTriviaAnswer,
} from './triviaEngine';

describe('Trivia Cepat — Bank Soal & Impor JSON', () => {
  it('menyediakan tepat 120 soal (20 per kategori) dengan ID unik dan opsi lengkap', () => {
    expect(TRIVIA_QUESTIONS.length).toBe(120);
    const ids = new Set(TRIVIA_QUESTIONS.map((q) => q.id));
    expect(ids.size).toBe(120);

    for (const cat of TRIVIA_CATEGORIES) {
      const count = TRIVIA_QUESTIONS.filter((q) => q.category === cat).length;
      expect(count).toBe(20);
    }

    for (const q of TRIVIA_QUESTIONS) {
      expect(q.prompt.trim().length).toBeGreaterThan(8);
      expect(q.options).toHaveLength(4);
      expect([0, 1, 2, 3]).toContain(q.correctIndex);
      for (const opt of q.options) {
        expect(opt.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('memvalidasi impor JSON soal kustom dan menolak format rusak', () => {
    const validRes = parseCustomQuestionsJson(
      JSON.stringify([
        {
          category: 'science',
          prompt: 'Planet mana yang memiliki cincin paling mencolok?',
          options: ['Saturnus', 'Mars', 'Merkurius', 'Venus'],
          correctIndex: 0,
        },
      ]),
    );
    expect(validRes.error).toBeUndefined();
    expect(validRes.questions).toHaveLength(1);
    expect(validRes.questions[0].category).toBe('science');

    const badJson = parseCustomQuestionsJson('{tidak valid');
    expect(badJson.error).toBeDefined();

    const badIndex = parseCustomQuestionsJson(
      JSON.stringify([
        {
          prompt: 'Tes',
          options: ['A', 'B', 'C', 'D'],
          correctIndex: 5,
        },
      ]),
    );
    expect(badIndex.error).toBeDefined();
  });
});

describe('Trivia Cepat — Skor Kecepatan, Sanitasi Anti-Bocoran & Engine', () => {
  it('menghitung poin kecepatan (400–1000), bonus tercepat, dan bonus streak dengan akurat', () => {
    expect(calculateSpeedBasePoints(0, 15000)).toBe(1000);
    expect(calculateSpeedBasePoints(7500, 15000)).toBe(700);
    expect(calculateSpeedBasePoints(15000, 15000)).toBe(400);

    expect(calculateFastestBonus(1, 2)).toBe(100);
    expect(calculateFastestBonus(2, 2)).toBe(0);
    expect(calculateFastestBonus(2, 3)).toBe(50);

    expect(calculateStreakBonus(1)).toBe(0);
    expect(calculateStreakBonus(2)).toBe(0);
    expect(calculateStreakBonus(3)).toBe(50);
    expect(calculateStreakBonus(4)).toBe(100);
    expect(calculateStreakBonus(5)).toBe(150);
    expect(calculateStreakBonus(8)).toBe(150);
  });

  it('mengacak posisi pilihan jawaban sembari memetakan ulang correctIndex dengan tepat', () => {
    const sample = TRIVIA_QUESTIONS[0];
    const correctText = sample.options[sample.correctIndex];
    const prepared = prepareRoundQuestion(sample, () => 0.7);
    expect(prepared.options[prepared.correctIndex]).toBe(correctText);
  });

  it('tidak membocorkan kunci jawaban saat fase QUESTION dan mempercepat saat semua menjawab', () => {
    let state = createWaitingTriviaState('TRV-4821', 'p1', 'Raka', {
      totalRounds: 10,
      durationSec: 15,
    });
    state = addTriviaPlayer(state, 'p2', 'Nisa').state;
    state = addTriviaPlayer(state, 'p3', 'Budi').state;

    const t0 = 1_000_000;
    state = startTriviaGame(state, t0, () => 0.3).state;
    expect(state.phase).toBe('countdown');

    state = advanceToQuestion(state, t0 + 3000);
    expect(state.phase).toBe('question');

    // Sanitasi untuk client p2 tidak boleh mengandung kunci jawaban maupun fakta
    const sanitizedDuringQ = sanitizeTriviaState(state, 'p2');
    expect(sanitizedDuringQ.activeQuestion).not.toBeNull();
    expect(sanitizedDuringQ.reveal).toBeNull();
    expect('correctIndex' in (sanitizedDuringQ.activeQuestion as object)).toBe(false);
    expect('fact' in (sanitizedDuringQ.activeQuestion as object)).toBe(false);

    const activeQ = state.roundQueue[0];
    const wrongIdx = ((activeQ.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;

    const r1 = submitTriviaAnswer(state, 'p1', activeQ.questionId, activeQ.correctIndex, t0 + 4200);
    expect(r1.error).toBeUndefined();
    expect(r1.allAnswered).toBe(false);
    state = r1.state;

    // Pemain dilarang menjawab dua kali pada soal yang sama
    const dup = submitTriviaAnswer(state, 'p1', activeQ.questionId, wrongIdx, t0 + 4500);
    expect(dup.error).toBeDefined();

    const r2 = submitTriviaAnswer(state, 'p2', activeQ.questionId, activeQ.correctIndex, t0 + 5500);
    expect(r2.allAnswered).toBe(false);
    state = r2.state;

    const r3 = submitTriviaAnswer(state, 'p3', activeQ.questionId, wrongIdx, t0 + 6000);
    expect(r3.allAnswered).toBe(true);
    state = r3.state;

    // Masuk fase REVEAL -> kunci jawaban terbuka & skor dihitung
    state = revealCurrentQuestion(state, t0 + 6500);
    expect(state.phase).toBe('reveal');

    const sanitizedReveal = sanitizeTriviaState(state, 'p1');
    expect(sanitizedReveal.reveal?.correctIndex).toBe(activeQ.correctIndex);

    const p1After = state.players.find((p) => p.id === 'p1')!;
    const p2After = state.players.find((p) => p.id === 'p2')!;
    const p3After = state.players.find((p) => p.id === 'p3')!;

    expect(p1After.score).toBeGreaterThan(p2After.score);
    expect(p1After.fastestCount).toBe(1);
    expect(p2After.score).toBeGreaterThan(0);
    expect(p3After.score).toBe(0);
  });

  it('menampilkan leaderboard sementara setelah soal ke-5 dan merencanakan Bot AI & kode room', () => {
    let state = createWaitingTriviaState('TRV-7777', 'p1', 'Andi', {
      totalRounds: 10,
      durationSec: 15,
    });
    state = addTriviaPlayer(state, 'p2', 'Sari').state;
    state = startTriviaGame(state, 1000, () => 0.2).state;

    for (let r = 0; r < 5; r++) {
      state = advanceToQuestion(state, 5000 + r * 1000);
      state = revealCurrentQuestion(state, 6000 + r * 1000);
      state = advanceAfterReveal(state, 9800 + r * 1000);
    }

    expect(state.phase).toBe('leaderboard');

    const botRight = planBotAnswer(0, 2, 15, () => 0.2);
    expect(botRight.selectedIndex).toBe(2);
    expect(botRight.delayMs).toBeGreaterThanOrEqual(1400);

    expect(generateTriviaRoomCode()).toMatch(/^\d{4}$/);
    expect(normalizeTriviaRoomCode('4821')).toBe('4821');
    expect(normalizeTriviaRoomCode(' 48 21 ')).toBe('4821');
    expect(normalizeTriviaRoomCode('TRV-4821')).toBe('');
    expect(normalizeTriviaRoomCode('SEQ-4821')).toBe('');
    expect(normalizeTriviaRoomCode('123')).toBe('');
  });
});
