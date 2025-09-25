import { createContext, useContext, ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRoomManager, type RoomConnectionOptions } from '@/lib/RoomManager';
import { useRoomState } from '@/hooks/useRoomState';
import type { AppState } from '@/lib/types';

interface RoomContextValue {
  roomId: string;
  isConnected: boolean;
  state: AppState;
  pushState: (newState: AppState) => Promise<void>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  executeOperation: (type: any, payload: any) => Promise<void>;
}

const RoomContext = createContext<RoomContextValue | null>(null);

export function useRoom() {
  const context = useContext(RoomContext);
  if (!context) {
    throw new Error('useRoom must be used within a RoomProvider');
  }
  return context;
}

interface RoomProviderProps {
  children: ReactNode;
  userId?: string;
  userName?: string;
}

export function RoomProvider({ 
  children, 
  userId = "anonymous-" + Math.random().toString(36).substr(2, 9),
  userName = "Anonymous User" 
}: RoomProviderProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();

  if (!roomId) {
    navigate('/');
    return null;
  }

  const roomOptions: RoomConnectionOptions = {
    roomId,
    userId,
    userName
  };

  const { roomManager, isConnected, currentState } = useRoomManager(roomOptions);
  
  const {
    state,
    pushState,
    undo,
    redo,
    canUndo,
    canRedo,
    executeOperation
  } = useRoomState({ roomManager, isConnected });

  const contextValue: RoomContextValue = {
    roomId,
    isConnected,
    state,
    pushState,
    undo,
    redo,
    canUndo,
    canRedo,
    executeOperation
  };

  return (
    <RoomContext.Provider value={contextValue}>
      {/* Connection status indicator */}
      <div className="fixed top-4 left-4 z-50">
        <div className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm ${
          isConnected 
            ? 'bg-green-500 text-white' 
            : 'bg-yellow-500 text-black'
        }`}>
          <div className={`w-2 h-2 rounded-full ${
            isConnected ? 'bg-green-200' : 'bg-yellow-200'
          }`} />
          <span>
            {isConnected ? 'Connected' : 'Connecting...'}
          </span>
          <span className="text-xs opacity-75">
            Room: {roomId.slice(0, 8)}...
          </span>
        </div>
      </div>
      
      {children}
    </RoomContext.Provider>
  );
}