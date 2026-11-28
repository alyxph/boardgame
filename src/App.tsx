import { useCallback, useMemo, useState } from 'react';
import { HomeScreen, type SelectedGame } from './components/HomeScreen';
import { GameGuideProvider } from './components/GameGuide';
import { SequenceApp } from './games/sequence/SequenceApp';
import { GuessWhoApp } from './games/guessWho/GuessWhoApp';
import { DominoApp } from './games/domino/DominoApp';
import { QuoridorApp } from './games/quoridor/QuoridorApp';
import { normalizeRoomCode } from './network/roomCode';
import { normalizeGWRoomCode } from './games/guessWho/peerHost';
import { normalizeDominoRoomCode } from './games/domino/peerHost';
import { normalizeQRDRoomCode } from './games/quoridor/p2pManager';
import { clearGameSession, loadGameSession } from './network/sessionPersistence';

const gameApps = {
  sequence: SequenceApp,
  guesswho: GuessWhoApp,
  domino: DominoApp,
  quoridor: QuoridorApp,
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
  const upperRoom = rawRoom.trim().toUpperCase();

  if (gameParam === 'sushigo' || gameParam === 'marrakech' ||
      upperRoom.startsWith('SGO') || upperRoom.startsWith('MRK')) {
    return { screen: 'home', roomCode: '' };
  }

  if (gameParam === 'quoridor' || upperRoom.startsWith('QRD')) {
    return {
      screen: 'quoridor',
      roomCode: rawRoom ? normalizeQRDRoomCode(rawRoom) : '',
    };
  }

  if (gameParam === 'domino' || upperRoom.startsWith('DOM')) {
    return {
      screen: 'domino',
      roomCode: rawRoom ? normalizeDominoRoomCode(rawRoom) : '',
    };
  }

  if (
    gameParam === 'guesswho' ||
    gameParam === 'guesswhat' ||
    upperRoom.startsWith('GW')
  ) {
    return {
      screen: 'guesswho',
      roomCode: rawRoom ? normalizeGWRoomCode(rawRoom) : '',
    };
  }

  if (gameParam === 'sequence' || rawRoom) {
    return {
      screen: 'sequence',
      roomCode: rawRoom ? normalizeRoomCode(rawRoom) : '',
    };
  }

  // Jika user tidak sengaja refresh/tutup layar saat masih dalam room, pulihkan game terakhir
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
    clearGameSession('marrakech');
    clearGameSession('quoridor');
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
