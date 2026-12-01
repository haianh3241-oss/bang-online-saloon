import React, { useEffect } from 'react';
import { GameTable } from './components/GameTable';
import { HomeScreen } from './components/HomeScreen';
import { SeatedLobby } from './components/SeatedLobby';
import { useGameStore } from './store/useGameStore';

export function App() {
  const { initSocket, room } = useGameStore();

  useEffect(() => {
    initSocket();
  }, [initSocket]);

  // Keep screen awake on mobile devices while in a game or lobby
  useEffect(() => {
    if (!room || !('wakeLock' in navigator)) return;
    let wakeLock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
      } catch {
        // Ignore if battery saver / unsupported
      }
    };
    acquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLock?.release().catch(() => {});
    };
  }, [room]);

  if (!room) {
    return <HomeScreen />;
  }

  if (room.status === 'lobby') {
    return <SeatedLobby />;
  }

  return <GameTable />;
}

export default App;
