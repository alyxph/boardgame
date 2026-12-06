import { useCallback, useMemo, useState } from 'react';
import { HomeScreen, type SelectedGame } from './components/HomeScreen';
import { GameGuideProvider } from './components/GameGuide';
import { SequenceApp } from './games/sequence/SequenceApp';
import { GuessWhoApp } from './games/guessWho/GuessWhoApp';
import { DominoApp } from './games/domino/DominoApp';
import { QuoridorApp } from './games/quoridor/QuoridorApp';
import { TactaApp } from './games/tacta/TactaApp';
import { TriviaApp } from './games/trivia/TriviaApp';
import { CheckersApp } from './games/checkers/CheckersApp';
import { UnoApp } from './games/uno/UnoApp';
import { MonopolyApp } from './games/monopoly/MonopolyApp';
import { normalizeRoomCode } from './network/roomCode';
import { clearGameSession, loadGameSession } from './network/sessionPersistence';

const gameApps = {
  sequence: SequenceApp,
  guesswho: GuessWhoApp,
  domino: DominoApp,
  quoridor: QuoridorApp,
  tacta: TactaApp,
  trivia: TriviaApp,
  checkers: CheckersApp,
  uno: UnoApp,
  monopoly: MonopolyApp,
};

function parseInitialRoute(): {
  screen: 'home' | SelectedGame;
  roomCode: string;
} {
  if (typeof window === 'undefined') {
    return { screen: 'home', roomCode: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const gameParam = params.get('game')?.toLowerCase();
  const rawRoom = params.get('room') ?? '';
  const roomCode = rawRoom ? normalizeRoomCode(rawRoom) : '';

  if (gameParam === 'checkers') {
    return { screen: 'checkers', roomCode };
  }

  if (gameParam === 'uno') {
    return { screen: 'uno', roomCode };
  }

  if (gameParam === 'monopoly') {
    return { screen: 'monopoly', roomCode };
  }

  if (gameParam === 'trivia') {
    return { screen: 'trivia', roomCode };
  }

  if (gameParam === 'tacta') {
    return { screen: 'tacta', roomCode };
  }

  if (gameParam === 'quoridor') {
    return { screen: 'quoridor', roomCode };
  }

  if (gameParam === 'domino') {
    return { screen: 'domino', roomCode };
  }

  if (gameParam === 'guesswho' || gameParam === 'guesswhat') {
    return { screen: 'guesswho', roomCode };
  }

  if (gameParam === 'sequence' || rawRoom) {
    return { screen: 'sequence', roomCode };
  }

  // Jika user tidak sengaja refresh/tutup layar saat masih dalam room, pulihkan game terakhir
  if (loadGameSession('checkers')) {
    return { screen: 'checkers', roomCode: '' };
  }
  if (loadGameSession('uno')) {
    return { screen: 'uno', roomCode: '' };
  }
  if (loadGameSession('monopoly')) {
    return { screen: 'monopoly', roomCode: '' };
  }
  if (loadGameSession('trivia')) {
    return { screen: 'trivia', roomCode: '' };
  }
  if (loadGameSession('tacta')) {
    return { screen: 'tacta', roomCode: '' };
  }
  if (loadGameSession('quoridor')) {
    return { screen: 'quoridor', roomCode: '' };
  }
  if (loadGameSession('domino')) {
    return { screen: 'domino', roomCode: '' };
  }
  if (loadGameSession('guesswho')) {
    return { screen: 'guesswho', roomCode: '' };
  }
  if (loadGameSession('sequence')) {
    return { screen: 'sequence', roomCode: '' };
  }

  return { screen: 'home', roomCode: '' };
}

export default function App() {
  const initialRoute = useMemo(() => parseInitialRoute(), []);
  const [screen, setScreen] = useState<'home' | SelectedGame>(initialRoute.screen);
  const [initialRoomCode, setInitialRoomCode] = useState(initialRoute.roomCode);

  const handleBackToHome = useCallback(() => {
    clearGameSession('sequence');
    clearGameSession('guesswho');
    clearGameSession('domino');
    clearGameSession('quoridor');
    clearGameSession('tacta');
    clearGameSession('trivia');
    clearGameSession('checkers');
    clearGameSession('uno');
    clearGameSession('monopoly');
    setInitialRoomCode('');
    setScreen('home');
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  if (screen === 'home') return <HomeScreen onSelectGame={setScreen} />;

  const GameApp = gameApps[screen];
  return (
    <GameGuideProvider key={screen} game={screen}>
      <GameApp onBackToHome={handleBackToHome} initialRoomCode={initialRoomCode} />
    </GameGuideProvider>
  );
}
