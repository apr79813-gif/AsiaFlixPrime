import React, { useEffect, useState } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArcadeProfile,
  enterArcadeLandscape,
  exitArcadeLandscape,
} from '../../services/arcadeService';
import { PrimeXMapId, PrimeXModeId } from './primeXCatalog';
import { PrimeXLobby } from './PrimeXLobby';
import { PrimeX3DGame } from './PrimeX3DGame';

export interface PrimeXEntryProps {
  profile: ArcadeProfile;
  onProfileChange: (next: ArcadeProfile) => void;
  initialOnline?: boolean;
  initialMode?: PrimeXModeId;
  roomCode?: string | null;
  realtimeChannel?: RealtimeChannel | null;
  onExit: () => void;
}

const PrimeXEntry: React.FC<PrimeXEntryProps> = ({
  profile,
  onProfileChange,
  initialOnline = false,
  initialMode = 'br',
  roomCode = null,
  realtimeChannel = null,
  onExit,
}) => {
  const [view, setView] = useState<'lobby' | 'match'>('lobby');
  const [matchNonce, setMatchNonce] = useState(0);
  const [selectedMode, setSelectedMode] = useState<PrimeXModeId>(initialMode);
  const [selectedMap, setSelectedMap] = useState<PrimeXMapId>('prime_island');
  const [isOnlineMode, setIsOnlineMode] = useState(initialOnline);

  useEffect(() => {
    enterArcadeLandscape();
    return () => {
      exitArcadeLandscape();
    };
  }, []);

  useEffect(() => {
    const onRematch = () => {
      setMatchNonce((n) => n + 1);
      setView('match');
    };
    window.addEventListener('primex-rematch', onRematch);
    return () => window.removeEventListener('primex-rematch', onRematch);
  }, []);

  if (view === 'match') {
    return (
      <PrimeX3DGame
        key={matchNonce}
        profile={profile}
        onProfileChange={onProfileChange}
        mode={selectedMode}
        mapId={selectedMap}
        isOnlineMode={isOnlineMode}
        realtimeChannel={realtimeChannel}
        onBackToLobby={() => setView('lobby')}
      />
    );
  }

  return (
    <PrimeXLobby
      profile={profile}
      onProfileChange={onProfileChange}
      selectedMode={selectedMode}
      onSelectMode={setSelectedMode}
      selectedMap={selectedMap}
      onSelectMap={setSelectedMap}
      isOnlineMode={isOnlineMode}
      onToggleOnlineMode={setIsOnlineMode}
      onStartMatch={() => {
        setMatchNonce((n) => n + 1);
        setView('match');
      }}
      onExit={() => {
        exitArcadeLandscape();
        onExit();
      }}
      roomCode={roomCode}
    />
  );
};

export default PrimeXEntry;
