import { useCallback, useMemo, useState } from 'react';
import { HomeScreen, type SelectedGame } from './components/HomeScreen';
import { SequenceApp } from './games/sequence/SequenceApp';
import { GuessWhoApp } from './games/guessWho/GuessWhoApp';
import { DominoApp } from './games/domino/DominoApp';
import { MarrakechApp } from './games/marrakech/MarrakechApp';
import { normalizeRoomCode } from './network/roomCode';
import { normalizeGWRoomCode } from './games/guessWho/peerHost';
import { normalizeDominoRoomCode } from './games/domino/peerHost';
import { normalizeMRKRoomCode } from './games/marrakech/p2pManager';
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

  if (gameParam === 'marrakech' || upperRoom.startsWith('MRK')) {
    return {
      screen: 'marrakech',
      roomCode: rawRoom ? normalizeMRKRoomCode(rawRoom) : '',
    };
  }

  if (gameParam === 'domino' || upperRoom.startsWith('DOM')) {
    return {
      screen: 'domino',
      roomCode: rawRoom ? normalizeDominoRoomCode(rawRoom) : '',
    };
  }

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
  if (loadGameSession('marrakech')) {
    return { screen: 'marrakech', roomCode: '' };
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

  if (screen === 'domino') {
    return (
      <DominoApp onBackToHome={handleBackToHome} initialRoomCode={initialRoomCode} />
    );
  }

  if (screen === 'marrakech') {
    return (
      <MarrakechApp onBackToHome={handleBackToHome} initialRoomCode={initialRoomCode} />
    );
  }

  return <HomeScreen onSelectGame={(game) => setScreen(game)} />;
}
