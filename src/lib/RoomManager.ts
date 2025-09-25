import { useState, useEffect } from 'react';
import type { Operation } from './sync/types';
import type { ItemList, GuestList, AppState } from './types';

export interface RoomConnectionOptions {
  roomId: string;
  userId: string;
  userName: string;
  password?: string;
}

export interface RoomState {
  items: ItemList;
  guestList: GuestList;
  selectedId: string | null;
}

export class RoomManager {
  private ws: WebSocket | null = null;
  private roomId: string;
  private userId: string;
  private userName: string;
  private password?: string;
  private reconnectTimer: number | null = null;
  private eventHandlers: Map<string, Function[]> = new Map();
  private isConnecting = false;
  private currentState: RoomState = {
    items: {},
    guestList: {},
    selectedId: null
  };

  constructor(options: RoomConnectionOptions) {
    this.roomId = options.roomId;
    this.userId = options.userId;
    this.userName = options.userName;
    this.password = options.password;
  }

  async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected()) return;
    
    this.isConnecting = true;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        userId: this.userId,
        userName: this.userName
      });
      
      if (this.password) {
        params.append('password', this.password);
      }

      const wsUrl = `${protocol}//${window.location.host}/api/room/${this.roomId}/ws?${params}`;
      
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('Connected to room:', this.roomId);
        this.isConnecting = false;
        this.emit('connected');
      };

      this.ws.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data);
          await this.handleMessage(message);
        } catch (error) {
          console.error('Error handling message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('Disconnected from room:', this.roomId);
        this.isConnecting = false;
        this.emit('disconnected', event.code, event.reason);
        this.scheduleReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
        this.emit('error', error);
      };

    } catch (error) {
      this.isConnecting = false;
      console.error('Failed to connect:', error);
      throw error;
    }
  }

  private async handleMessage(message: any) {
    switch (message.type) {
      case 'initial_state':
        this.currentState = {
          items: message.state.items,
          guestList: message.state.guestList,
          selectedId: null
        };
        this.emit('stateUpdate', this.currentState);
        break;

      case 'operation':
        await this.applyRemoteOperation(message.operation);
        break;

      case 'presence':
        this.emit('presence', message.users);
        break;

      case 'cursor':
        this.emit('cursor', {
          userId: message.userId,
          userName: message.userName,
          position: message.position
        });
        break;

      default:
        console.log('Unknown message type:', message.type);
    }
  }

  private async applyRemoteOperation(operation: Operation) {
    // Apply operation to current state
    this.applyOperationToState(operation);
    
    // Emit the change to listeners
    this.emit('remoteOperation', operation);
    this.emit('stateUpdate', this.currentState);
  }

  private applyOperationToState(operation: Operation) {
    const newItems = { ...this.currentState.items };
    const newGuestList = { ...this.currentState.guestList };

    switch (operation.type) {
      case 'table_add':
      case 'table_update':
        newItems[operation.payload.id] = operation.payload;
        break;
      
      case 'table_delete':
        delete newItems[operation.payload.id];
        break;
      
      case 'guest_add':
      case 'guest_update':
        newGuestList[operation.payload.id] = operation.payload;
        break;
      
      case 'guest_delete':
        delete newGuestList[operation.payload.id];
        break;
      
      case 'seat_assign':
      case 'seat_unassign':
        const table = newItems[operation.payload.tableId];
        if (table) {
          const newSeats = [...table.seats];
          newSeats[operation.payload.seatIndex] = operation.payload.seat;
          newItems[operation.payload.tableId] = {
            ...table,
            seats: newSeats
          };
        }
        break;
    }

    this.currentState = {
      ...this.currentState,
      items: newItems,
      guestList: newGuestList
    };
  }

  async executeOperation(type: Operation['type'], payload: any): Promise<void> {
    const operation: Operation = {
      id: crypto.randomUUID(),
      type,
      payload,
      timestamp: Date.now(),
      userId: this.userId,
      version: await this.getNextVersion()
    };

    // Apply locally immediately (optimistic update)
    this.applyOperationToState(operation);
    this.emit('localOperation', operation);
    this.emit('stateUpdate', this.currentState);

    // Send to server
    if (this.isConnected()) {
      this.sendMessage({
        type: 'operation',
        operation
      });
    } else {
      // If not connected, we could queue operations here
      console.warn('Not connected, operation may be lost:', operation);
    }
  }

  private async getNextVersion(): Promise<number> {
    // Simple version incrementing - in a real app you'd want better conflict resolution
    return Date.now();
  }

  updateCursor(position: { x: number; y: number }) {
    if (this.isConnected()) {
      this.sendMessage({
        type: 'cursor',
        position
      });
    }
  }

  private sendMessage(message: any) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(error => {
        console.error('Reconnect failed:', error);
      });
    }, 3000);
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  getCurrentState(): RoomState {
    return this.currentState;
  }

  async loadInitialState(): Promise<RoomState> {
    // Try to load from server if not connected
    if (!this.isConnected()) {
      try {
        const response = await fetch(`/api/room/${this.roomId}/sync`);
        if (response.ok) {
          const data = await response.json();
          this.currentState = {
            items: data.items || {},
            guestList: data.guestList || {},
            selectedId: null
          };
        }
      } catch (error) {
        console.error('Failed to load initial state:', error);
      }
    }
    
    return this.currentState;
  }

  on(event: string, handler: Function) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event)!.push(handler);
  }

  off(event: string, handler: Function) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  private emit(event: string, ...args: any[]) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach(handler => handler(...args));
    }
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

// Hook for React components
export function useRoomManager(options: RoomConnectionOptions) {
  const [roomManager] = useState(() => new RoomManager(options));
  const [isConnected, setIsConnected] = useState(false);
  const [currentState, setCurrentState] = useState<RoomState>({
    items: {},
    guestList: {},
    selectedId: null
  });

  useEffect(() => {
    const handleConnected = () => setIsConnected(true);
    const handleDisconnected = () => setIsConnected(false);
    const handleStateUpdate = (state: RoomState) => setCurrentState(state);

    roomManager.on('connected', handleConnected);
    roomManager.on('disconnected', handleDisconnected);
    roomManager.on('stateUpdate', handleStateUpdate);

    // Connect on mount
    roomManager.connect();
    
    // Load initial state
    roomManager.loadInitialState().then(state => {
      setCurrentState(state);
    });

    return () => {
      roomManager.off('connected', handleConnected);
      roomManager.off('disconnected', handleDisconnected);
      roomManager.off('stateUpdate', handleStateUpdate);
      roomManager.disconnect();
    };
  }, [roomManager]);

  return {
    roomManager,
    isConnected,
    currentState
  };
}