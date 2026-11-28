import { useCallback, useMemo, useState } from 'react';
import { HomeScreen, type SelectedGame } from './components/HomeScreen';
import { SequenceApp } from './games/sequence/SequenceApp';
import { GuessWhoApp } from './games/guessWho/GuessWhoApp';
import { normalizeRoomCode } from './network/roomCode';
import { normalizeGWRoomCode } from './games/guessWho/peerHost';
import { clearGameSession, loadGameSession } from './network/sessionPersistence';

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

  if (gameParam === 'guesswho' || upperRoom.startsWith('GW')) {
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
    setInitialRoomCode('');
    setScreen('home');
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  if (screen === 'sequence') {
    return (
      <SequenceApp onBackToHome={handleBackToHome} initialRoomCode={initialRoomCode} />
    );
  }

  if (screen === 'guesswho') {
    return (
      <GuessWhoApp onBackToHome={handleBackToHome} initialRoomCode={initialRoomCode} />
    );
  }

  return <HomeScreen onSelectGame={(game) => setScreen(game)} />;
}
