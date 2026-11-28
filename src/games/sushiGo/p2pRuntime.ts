// Re-export tipis agar p2pManager hanya bergantung pada API engine yang stabil.
export {
  addPlayer,
  advanceRound,
  autoPickLastCards,
  createPlayer,
  createWaitingGame,
  finishReveal,
  pickForBot,
  pickCards,
  removePlayer,
  revealPicks,
  sanitizeState,
  startGame,
} from './gameEngine';
