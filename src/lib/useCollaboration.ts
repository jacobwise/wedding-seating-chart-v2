// React hook for managing real-time collaboration state

import { useState, useEffect, useCallback, useRef } from 'react';
import type { ItemList, GuestList, TableItem, Guest } from './types';
import { WeddingPlannerWebSocket, type WebSocketMessage, type UserPresence } from './websocket-client';

export interface CollaborationConfig {
  serverUrl: string;
  userId?: string;
  userName?: string;
  planId?: string;
}

export interface CollaborationState {
  isConnected: boolean;
  isConnecting: boolean;
  users: Map<string, UserPresence>;
  lastSyncTime: number;
  error: string | null;
}

export function useCollaboration(
  config: CollaborationConfig,
  localItems: ItemList,
  localGuestList: GuestList,
  onStateUpdate: (items: ItemList, guestList: GuestList) => void
) {
  const [collaborationState, setCollaborationState] = useState<CollaborationState>({
    isConnected: false,
    isConnecting: false,
    users: new Map(),
    lastSyncTime: 0,
    error: null
  });

  const wsRef = useRef<WeddingPlannerWebSocket | null>(null);
  const lastLocalUpdateRef = useRef<number>(0);
  const isInitialSyncRef = useRef<boolean>(true);

  // Initialize WebSocket connection
  useEffect(() => {
    if (!config.serverUrl) return;

    const ws = new WeddingPlannerWebSocket(
      config.serverUrl,
      config.userId,
      config.userName
    );
    wsRef.current = ws;

    // Connection status handlers
    ws.on('connected', () => {
      setCollaborationState(prev => ({
        ...prev,
        isConnected: true,
        isConnecting: false,
        error: null
      }));
    });

    ws.on('disconnected', () => {
      setCollaborationState(prev => ({
        ...prev,
        isConnected: false,
        isConnecting: false
      }));
    });

    ws.on('error', (data) => {
      setCollaborationState(prev => ({
        ...prev,
        error: data.error?.message || 'Connection error',
        isConnecting: false
      }));
    });

    // State synchronization handler
    ws.on('state_sync', (message: WebSocketMessage) => {
      if (message.payload) {
        console.log('Received state sync:', message.payload);
        onStateUpdate(message.payload.items || {}, message.payload.guestList || {});
        setCollaborationState(prev => ({
          ...prev,
          lastSyncTime: Date.now()
        }));
        isInitialSyncRef.current = false;
      }
    });

    // Remote update handlers
    ws.on('table_update', (message: WebSocketMessage) => {
      if (message.payload?.table && message.userId !== ws.currentUserId) {
        console.log('Received table update:', message.payload.table);
        const updatedItems = { ...localItems };
        updatedItems[message.payload.table.id] = message.payload.table;
        onStateUpdate(updatedItems, localGuestList);
      }
    });

    ws.on('guest_update', (message: WebSocketMessage) => {
      if (message.payload?.guest && message.userId !== ws.currentUserId) {
        console.log('Received guest update:', message.payload.guest);
        const updatedGuestList = { ...localGuestList };
        updatedGuestList[message.payload.guest.id] = message.payload.guest;
        onStateUpdate(localItems, updatedGuestList);
      }
    });

    ws.on('table_delete', (message: WebSocketMessage) => {
      if (message.payload?.tableId && message.userId !== ws.currentUserId) {
        console.log('Received table delete:', message.payload.tableId);
        const updatedItems = { ...localItems };
        delete updatedItems[message.payload.tableId];
        onStateUpdate(updatedItems, localGuestList);
      }
    });

    ws.on('guest_delete', (message: WebSocketMessage) => {
      if (message.payload?.guestId && message.userId !== ws.currentUserId) {
        console.log('Received guest delete:', message.payload.guestId);
        const updatedGuestList = { ...localGuestList };
        delete updatedGuestList[message.payload.guestId];
        
        // Remove guest from all table seats
        const updatedItems = { ...localItems };
        Object.values(updatedItems).forEach(table => {
          table.seats.forEach(seat => {
            if (seat.guestId === message.payload.guestId) {
              seat.guestId = null;
            }
          });
        });
        
        onStateUpdate(updatedItems, updatedGuestList);
      }
    });

    // User presence handlers
    ws.on('user_join', (message: WebSocketMessage) => {
      if (message.payload && message.userId !== ws.currentUserId) {
        setCollaborationState(prev => {
          const newUsers = new Map(prev.users);
          newUsers.set(message.payload.userId, {
            userId: message.payload.userId,
            userName: message.payload.userName,
            lastSeen: Date.now()
          });
          return { ...prev, users: newUsers };
        });
      }
    });

    ws.on('user_leave', (message: WebSocketMessage) => {
      if (message.payload) {
        setCollaborationState(prev => {
          const newUsers = new Map(prev.users);
          newUsers.delete(message.payload.userId);
          return { ...prev, users: newUsers };
        });
      }
    });

    ws.on('presence_update', (message: WebSocketMessage) => {
      if (message.payload && message.userId !== ws.currentUserId) {
        setCollaborationState(prev => {
          const newUsers = new Map(prev.users);
          const existingUser = newUsers.get(message.payload.userId);
          if (existingUser) {
            newUsers.set(message.payload.userId, {
              ...existingUser,
              selectedTableId: message.payload.selectedTableId,
              lastSeen: Date.now()
            });
          }
          return { ...prev, users: newUsers };
        });
      }
    });

    // Connect
    setCollaborationState(prev => ({ ...prev, isConnecting: true }));
    ws.connect().catch(error => {
      console.error('Failed to connect:', error);
      setCollaborationState(prev => ({
        ...prev,
        error: error.message,
        isConnecting: false
      }));
    });

    return () => {
      ws.disconnect();
    };
  }, [config.serverUrl, config.userId, config.userName]);

  // Sync local changes to server
  const syncTable = useCallback((table: TableItem) => {
    if (wsRef.current?.isConnected && !isInitialSyncRef.current) {
      lastLocalUpdateRef.current = Date.now();
      wsRef.current.updateTable(table);
    }
  }, []);

  const syncDeleteTable = useCallback((tableId: string) => {
    if (wsRef.current?.isConnected && !isInitialSyncRef.current) {
      lastLocalUpdateRef.current = Date.now();
      wsRef.current.deleteTable(tableId);
    }
  }, []);

  const syncGuest = useCallback((guest: Guest) => {
    if (wsRef.current?.isConnected && !isInitialSyncRef.current) {
      lastLocalUpdateRef.current = Date.now();
      wsRef.current.updateGuest(guest);
    }
  }, []);

  const syncDeleteGuest = useCallback((guestId: string) => {
    if (wsRef.current?.isConnected && !isInitialSyncRef.current) {
      lastLocalUpdateRef.current = Date.now();
      wsRef.current.deleteGuest(guestId);
    }
  }, []);

  const syncPresence = useCallback((selectedTableId?: string) => {
    if (wsRef.current?.isConnected) {
      wsRef.current.updatePresence(selectedTableId);
    }
  }, []);

  // Manual reconnection
  const reconnect = useCallback(() => {
    if (wsRef.current) {
      setCollaborationState(prev => ({ ...prev, isConnecting: true, error: null }));
      wsRef.current.connect().catch(error => {
        setCollaborationState(prev => ({
          ...prev,
          error: error.message,
          isConnecting: false
        }));
      });
    }
  }, []);

  return {
    collaborationState,
    syncTable,
    syncDeleteTable,
    syncGuest,
    syncDeleteGuest,
    syncPresence,
    reconnect,
    currentUserId: wsRef.current?.currentUserId || '',
    currentUserName: wsRef.current?.currentUserName || ''
  };
}