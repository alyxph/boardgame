import { isNigiri, makiIcons, type PlayedCard, type RoundScore, type SushiPlayerState } from './types';

function count(cards: PlayedCard[], type: PlayedCard['type']): number {
  return cards.filter((card) => card.type === type).length;
}

export function scoreCardCategories(cards: PlayedCard[]): Omit<RoundScore, 'round' | 'maki' | 'pudding' | 'total'> {
  const tempura = Math.floor(count(cards, 'tempura') / 2) * 5;
  const sashimi = Math.floor(count(cards, 'sashimi') / 3) * 10;
  const dumplings = count(cards, 'dumpling');
  const dumplingTable = [0, 1, 3, 6, 10, 15];
  const dumpling = dumplingTable[Math.min(dumplings, 5)];

  const nigiriWasabi = cards.reduce((total, card) => {
    if (!isNigiri(card.type)) return total;
    const base = card.type === 'nigiriEgg' ? 1 : card.type === 'nigiriSalmon' ? 2 : 3;
    return total + base * (card.wasabiAttached ? 3 : 1);
  }, 0);

  return { tempura, sashimi, dumpling, nigiriWasabi };
}

export function calculateMakiScores(players: SushiPlayerState[]): Record<string, number> {
  const result = Object.fromEntries(players.map((player) => [player.id, 0]));
  const totals = players.map((player) => ({
    id: player.id,
    icons: player.tableau.reduce((sum, card) => sum + makiIcons(card.type), 0),
  }));
  const top = Math.max(...totals.map((entry) => entry.icons));
  if (top <= 0) return result;

  const first = totals.filter((entry) => entry.icons === top);
  for (const entry of first) result[entry.id] = Math.floor(6 / first.length);
  if (first.length > 1) return result;

  const remaining = totals.filter((entry) => entry.icons > 0 && entry.icons < top);
  if (!remaining.length) return result;
  const secondValue = Math.max(...remaining.map((entry) => entry.icons));
  const second = remaining.filter((entry) => entry.icons === secondValue);
  for (const entry of second) result[entry.id] = Math.floor(3 / second.length);
  return result;
}

export function calculatePuddingScores(players: SushiPlayerState[]): Record<string, number> {
  const result = Object.fromEntries(players.map((player) => [player.id, 0]));
  const totals = players.map((player) => ({ id: player.id, count: count(player.tableau, 'pudding') }));
  const highest = Math.max(...totals.map((entry) => entry.count));
  const lowest = Math.min(...totals.map((entry) => entry.count));
  if (highest === lowest) return result;

  const most = totals.filter((entry) => entry.count === highest);
  for (const entry of most) result[entry.id] += Math.floor(6 / most.length);

  if (players.length > 2) {
    const least = totals.filter((entry) => entry.count === lowest);
    for (const entry of least) result[entry.id] -= Math.floor(6 / least.length);
  }
  return result;
}

export function scoreRound(players: SushiPlayerState[], round: number): Record<string, RoundScore> {
  const maki = calculateMakiScores(players);
  const pudding = round === 3 ? calculatePuddingScores(players) : Object.fromEntries(players.map((p) => [p.id, 0]));
  return Object.fromEntries(
    players.map((player) => {
      const categories = scoreCardCategories(player.tableau);
      const breakdown: RoundScore = {
        round,
        ...categories,
        maki: maki[player.id] ?? 0,
        pudding: pudding[player.id] ?? 0,
        total: 0,
      };
      breakdown.total =
        breakdown.tempura +
        breakdown.sashimi +
        breakdown.dumpling +
        breakdown.nigiriWasabi +
        breakdown.maki +
        breakdown.pudding;
      return [player.id, breakdown];
    }),
  );
}

export function determineWinners(players: SushiPlayerState[]): string[] {
  const highestScore = Math.max(...players.map((player) => player.totalScore));
  const scoreLeaders = players.filter((player) => player.totalScore === highestScore);
  if (scoreLeaders.length <= 1) return scoreLeaders.map((player) => player.id);
  const highestPudding = Math.max(...scoreLeaders.map((player) => count(player.tableau, 'pudding')));
  return scoreLeaders
    .filter((player) => count(player.tableau, 'pudding') === highestPudding)
    .map((player) => player.id);
}
