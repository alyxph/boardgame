import type {
  LockedAnswer,
  PreparedRoundQuestion,
  RoundPlayerResult,
  RoundRevealData,
  TriviaPlayer,
} from './types';

export function calculateSpeedBasePoints(
  elapsedMs: number,
  durationMs: number,
): number {
  const safeDuration = Math.max(1, durationMs);
  const clampedElapsed = Math.min(safeDuration, Math.max(0, elapsedMs));
  const timeRatio = 1 - clampedElapsed / safeDuration;
  return Math.round(400 + 600 * timeRatio);
}

export function calculateFastestBonus(
  correctRank: number,
  activePlayerCount: number,
): number {
  if (correctRank === 1) return 100;
  if (correctRank === 2 && activePlayerCount >= 3) return 50;
  return 0;
}

export function calculateStreakBonus(streak: number): number {
  if (streak < 3) return 0;
  return Math.min(150, (streak - 2) * 50);
}

export function scoreRoundAnswers(
  players: readonly TriviaPlayer[],
  question: PreparedRoundQuestion,
  answers: Record<string, LockedAnswer>,
  durationMs: number,
): { updatedPlayers: TriviaPlayer[]; reveal: RoundRevealData } {
  const activePlayerCount = players.filter((p) => p.connected || p.isBot).length;

  // Urutkan jawaban benar dari tercepat ke terlambat
  const correctEntries = players
    .map((p) => ({ player: p, ans: answers[p.id] }))
    .filter(
      (entry): entry is { player: TriviaPlayer; ans: LockedAnswer } =>
        Boolean(entry.ans) && entry.ans.selectedIndex === question.correctIndex,
    )
    .sort((a, b) => a.ans.elapsedMs - b.ans.elapsedMs);

  const rankByPlayerId = new Map<string, number>();
  correctEntries.forEach((entry, idx) => {
    rankByPlayerId.set(entry.player.id, idx + 1);
  });

  const results: RoundPlayerResult[] = [];
  const updatedPlayers: TriviaPlayer[] = players.map((player) => {
    const ans = answers[player.id] ?? null;
    if (!ans || ans.selectedIndex !== question.correctIndex) {
      results.push({
        playerId: player.id,
        playerName: player.name,
        selectedIndex: ans ? ans.selectedIndex : null,
        isCorrect: false,
        elapsedMs: ans ? ans.elapsedMs : null,
        basePoints: 0,
        fastestBonus: 0,
        streakBonus: 0,
        totalPoints: 0,
        rank: null,
        isFastest: false,
        streakAfter: 0,
      });

      return {
        ...player,
        streak: 0,
        lastRoundPoints: 0,
      };
    }

    const rank = rankByPlayerId.get(player.id) ?? 1;
    const isFastest = rank === 1;
    const nextStreak = player.streak + 1;
    const basePoints = calculateSpeedBasePoints(ans.elapsedMs, durationMs);
    const fastestBonus = calculateFastestBonus(rank, activePlayerCount);
    const streakBonus = calculateStreakBonus(nextStreak);
    const totalPoints = basePoints + fastestBonus + streakBonus;

    results.push({
      playerId: player.id,
      playerName: player.name,
      selectedIndex: ans.selectedIndex,
      isCorrect: true,
      elapsedMs: ans.elapsedMs,
      basePoints,
      fastestBonus,
      streakBonus,
      totalPoints,
      rank,
      isFastest,
      streakAfter: nextStreak,
    });

    return {
      ...player,
      score: player.score + totalPoints,
      streak: nextStreak,
      maxStreak: Math.max(player.maxStreak, nextStreak),
      correctCount: player.correctCount + 1,
      fastestCount: player.fastestCount + (isFastest ? 1 : 0),
      bestResponseMs:
        player.bestResponseMs === null
          ? ans.elapsedMs
          : Math.min(player.bestResponseMs, ans.elapsedMs),
      lastRoundPoints: totalPoints,
    };
  });

  results.sort((a, b) => {
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
    if (a.isCorrect && b.isCorrect) {
      return (a.rank ?? 99) - (b.rank ?? 99);
    }
    if (a.selectedIndex !== null && b.selectedIndex === null) return -1;
    if (a.selectedIndex === null && b.selectedIndex !== null) return 1;
    return 0;
  });

  return {
    updatedPlayers,
    reveal: {
      questionId: question.questionId,
      category: question.category,
      correctIndex: question.correctIndex,
      fact: question.fact,
      results,
    },
  };
}
