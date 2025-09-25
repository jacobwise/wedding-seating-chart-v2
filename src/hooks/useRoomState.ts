import { useState, useEffect, useCallback } from 'react';
import { RoomManager } from '@/lib/RoomManager';
import type { ItemList, GuestList, AppState } from '@/lib/types';
import type { Operation } from '@/lib/sync/types';

interface UseRoomStateOptions {
  roomManager: RoomManager;
  isConnected: boolean;
}

// This hook replaces the localStorage-based useHistory hook for room-based apps
export function useRoomState({ roomManager, isConnected }: UseRoomStateOptions) {
  const [state, setState] = useState<AppState>({
    items: {},
    guestList: {},
    selectedId: null
  });
  
  const [localHistory, setLocalHistory] = useState<AppState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Initialize state from room
  useEffect(() => {
    const currentState = roomManager.getCurrentState();
    setState({
      items: currentState.items,
      guestList: currentState.guestList,
      selectedId: currentState.selectedId
    });
  }, [roomManager]);

  // Listen for room state updates
  useEffect(() => {
    const handleStateUpdate = (roomState: any) => {
      const newState = {
        items: roomState.items,
        guestList: roomState.guestList,
        selectedId: roomState.selectedId || state.selectedId // Preserve local selection
      };
      setState(newState);
      
      // Add to local history for undo/redo (optional - room operations are already persistent)
      setLocalHistory(prev => [...prev.slice(0, historyIndex + 1), newState]);
      setHistoryIndex(prev => prev + 1);
    };

    const handleRemoteOperation = (operation: Operation) => {
      // Remote operations are already applied to the room state
      console.log('Remote operation received:', operation);
    };

    const handleLocalOperation = (operation: Operation) => {
      // Local operations are optimistically applied
      console.log('Local operation executed:', operation);
    };

    roomManager.on('stateUpdate', handleStateUpdate);
    roomManager.on('remoteOperation', handleRemoteOperation);
    roomManager.on('localOperation', handleLocalOperation);

    return () => {
      roomManager.off('stateUpdate', handleStateUpdate);
      roomManager.off('remoteOperation', handleRemoteOperation);
      roomManager.off('localOperation', handleLocalOperation);
    };
  }, [roomManager, state.selectedId, historyIndex]);

  // Room-aware state update function
  const pushState = useCallback(async (newState: AppState) => {
    // For room apps, we don't directly push state - instead we execute operations
    // This function mainly handles selection changes and other local-only state
    
    const oldState = state;
    
    // Handle selection changes (local only)
    if (newState.selectedId !== oldState.selectedId) {
      setState(prev => ({ ...prev, selectedId: newState.selectedId }));
      return;
    }

    // For other changes, we need to determine what operations to execute
    // This is a complex process that requires comparing old and new state
    
    // Items changes
    const itemChanges = findItemChanges(oldState.items, newState.items);
    for (const change of itemChanges) {
      await roomManager.executeOperation(change.type, change.payload);
    }

    // Guest changes  
    const guestChanges = findGuestChanges(oldState.guestList, newState.guestList);
    for (const change of guestChanges) {
      await roomManager.executeOperation(change.type, change.payload);
    }
  }, [state, roomManager]);

  // Simple undo/redo for local history (limited functionality in room context)
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const previousState = localHistory[historyIndex - 1];
      setState(previousState);
      setHistoryIndex(prev => prev - 1);
    }
  }, [localHistory, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex < localHistory.length - 1) {
      const nextState = localHistory[historyIndex + 1];
      setState(nextState);
      setHistoryIndex(prev => prev + 1);
    }
  }, [localHistory, historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < localHistory.length - 1;

  return {
    state,
    pushState,
    undo,
    redo,
    canUndo,
    canRedo,
    // Additional room-specific methods
    isConnected,
    executeOperation: roomManager.executeOperation.bind(roomManager)
  };
}

// Helper function to find changes between item states
function findItemChanges(oldItems: ItemList, newItems: ItemList) {
  const changes: { type: Operation['type']; payload: any }[] = [];
  
  // Find new or updated items
  for (const [id, item] of Object.entries(newItems)) {
    const oldItem = oldItems[id];
    if (!oldItem) {
      changes.push({ type: 'table_add', payload: item });
    } else if (JSON.stringify(oldItem) !== JSON.stringify(item)) {
      changes.push({ type: 'table_update', payload: item });
    }
  }
  
  // Find deleted items
  for (const id of Object.keys(oldItems)) {
    if (!newItems[id]) {
      changes.push({ type: 'table_delete', payload: { id } });
    }
  }
  
  return changes;
}

// Helper function to find changes between guest states
function findGuestChanges(oldGuests: GuestList, newGuests: GuestList) {
  const changes: { type: Operation['type']; payload: any }[] = [];
  
  // Find new or updated guests
  for (const [id, guest] of Object.entries(newGuests)) {
    const oldGuest = oldGuests[id];
    if (!oldGuest) {
      changes.push({ type: 'guest_add', payload: guest });
    } else if (JSON.stringify(oldGuest) !== JSON.stringify(guest)) {
      changes.push({ type: 'guest_update', payload: guest });
    }
  }
  
  // Find deleted guests
  for (const id of Object.keys(oldGuests)) {
    if (!newGuests[id]) {
      changes.push({ type: 'guest_delete', payload: { id } });
    }
  }
  
  return changes;
}