import type { SanitizedGameState } from '../types/game';
import type { DominoSanitizedState } from '../games/domino/types';
import type { GWSanitizedState } from '../games/guessWho/types';
import type { GameCue } from './gameAudio';

export function getSequenceCues(previous: SanitizedGameState | null, next: SanitizedGameState): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (!previous || previous.roomCode !== next.roomCode || previous.phase === 'waiting' ||
      (previous.phase === 'finished' && next.phase === 'playing')) {
    return next.phase === 'playing' && !next.lastMove ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (next.lastMove && next.lastMove.timestamp !== previous.lastMove?.timestamp) {
    const effects = { place: 'chip', remove: 'remove', exchange_dead: 'card', pass: 'pass' } as const;
    cues.push(effects[next.lastMove.action]);
  }
  const myTeam = next.players.find((player) => player.id === next.myPlayerId)?.team;
  if (next.phase === 'playing' && next.sequences.length > previous.sequences.length) {
    const prevAllyCount = previous.sequences.filter((s) => s.team === myTeam).length;
    const nextAllyCount = next.sequences.filter((s) => s.team === myTeam).length;
    cues.push(nextAllyCount > prevAllyCount ? 'sequence_ally' : 'sequence_enemy');
  }
  if (previous.phase === 'playing' && next.phase === 'finished') {
    cues.push(next.winnerTeam && next.winnerTeam === myTeam ? 'win' : 'end');
  }
  return cues;
}

export function getDominoCues(previous: DominoSanitizedState | null, next: DominoSanitizedState): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (!previous || previous.roomCode !== next.roomCode || previous.phase === 'waiting' ||
      previous.roundNumber !== next.roundNumber || (previous.phase === 'finished' && next.phase === 'playing')) {
    return next.phase === 'playing' && !next.lastMove ? ['start'] : [];
  }

  const cues: GameCue[] = [];
  if (next.board.length > previous.board.length) cues.push('tile');
  else if (next.boneyardCount < previous.boneyardCount && next.lastMove?.action === 'draw') cues.push('draw');
  else if (next.consecutivePasses > previous.consecutivePasses && next.lastMove?.action === 'pass') cues.push('pass');

  if (previous.phase === 'playing' && (next.phase === 'round_over' || next.phase === 'finished')) {
    const winner = next.lastRoundSummary;
    const team = next.players.find((player) => player.id === next.myPlayerId)?.team;
    const won = next.mode === 'team2v2'
      ? Boolean(winner?.winnerTeam && winner.winnerTeam === team)
      : winner?.winnerPlayerId === next.myPlayerId;
    cues.push(won ? 'win' : 'end');
  }
  return cues;
}

export function getGuessCues(previous: GWSanitizedState | null, next: GWSanitizedState): GameCue[] {
  if (next.phase === 'waiting') return [];
  if (!previous || previous.roomCode !== next.roomCode ||
      previous.phase === 'waiting' || (previous.phase === 'finished' && next.phase === 'selecting')) {
    return next.phase === 'selecting' ? ['start'] : [];
  }
  if (next.phase === 'finished' && previous.phase !== 'finished') {
    return ['card', next.winnerPlayerId === next.myPlayerId ? 'win' : 'end'];
  }
  if (next.activeQuestion) {
    const answer = next.activeQuestion.answer;
    if (answer && previous.activeQuestion?.answer !== answer) return [answer];
    if (!previous.activeQuestion ||
        (next.turnNumber !== previous.turnNumber && next.turnStage === 'answering')) return ['question'];
  }
  if (next.mySecretCharacterId !== previous.mySecretCharacterId ||
      next.myFlippedIds.length !== previous.myFlippedIds.length ||
      (previous.phase === 'selecting' && next.opponentHasSelectedSecret && !previous.opponentHasSelectedSecret)) {
    return ['card'];
  }
  return [];
}
