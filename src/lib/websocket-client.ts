// WebSocket client for real-time collaboration with Cloudflare Durable Objects

import type { TableItem, Guest, GuestList, ItemList } from './types';

export interface WebSocketMessage {
  type: 'state_sync' | 'table_update' | 'guest_update' | 'table_delete' | 'guest_delete' | 'user_join' | 'user_leave' | 'presence_update' | 'error';
  payload?: any;
  userId?: string;
  timestamp?: number;
}

export interface CollaborationState {
  items: ItemList;
  guestList: GuestList;
  lastModified: number;
}

export interface UserPresence {
  userId: string;
  userName: string;
  selectedTableId?: string;
  lastSeen: number;
}

export type WebSocketEventHandler = (message: WebSocketMessage) => void;

export class WeddingPlannerWebSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private userId: string;
  private userName: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private eventHandlers: Map<string, WebSocketEventHandler[]> = new Map();
  private isConnecting = false;
  private pingInterval: NodeJS.Timeout | null = null;

  constructor(baseUrl: string, userId?: string, userName?: string) {
    this.url = baseUrl;
    this.userId = userId || crypto.randomUUID();
    this.userName = userName || 'Anonymous User';
  }

  async connect(): Promise<void> {
    if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    this.isConnecting = true;

    try {
      const wsUrl = new URL(this.url);
      wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl.searchParams.set('userId', this.userId);
      wsUrl.searchParams.set('userName', this.userName);

      this.ws = new WebSocket(wsUrl.toString());

      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.startPing();
        this.emit('connected', {});
      };

      this.ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        this.isConnecting = false;
        this.stopPing();
        this.emit('disconnected', { code: event.code, reason: event.reason });
        
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
        this.emit('error', { error });
      };
    } catch (error) {
      this.isConnecting = false;
      console.error('Failed to connect WebSocket:', error);
      throw error;
    }
  }

  disconnect(): void {
    this.stopPing();
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
  }

  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
    
    setTimeout(() => {
      this.connect().catch(error => {
        console.error('Reconnection failed:', error);
      });
    }, delay);
  }

  private startPing(): void {
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({
          type: 'presence_update',
          payload: { type: 'ping' },
          timestamp: Date.now()
        });
      }
    }, 30000); // Ping every 30 seconds
  }

  private stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private handleMessage(message: WebSocketMessage): void {
    this.emit(message.type, message);
  }

  send(message: Omit<WebSocketMessage, 'userId'>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        ...message,
        userId: this.userId
      }));
    } else {
      console.warn('WebSocket not connected, message not sent:', message);
    }
  }

  // Event handling
  on(event: string, handler: WebSocketEventHandler): void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event)!.push(handler);
  }

  off(event: string, handler: WebSocketEventHandler): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  private emit(event: string, data: any): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error('Error in event handler:', error);
        }
      });
    }
  }

  // High-level methods for the wedding planner app
  updateTable(table: TableItem): void {
    this.send({
      type: 'table_update',
      payload: { table },
      timestamp: Date.now()
    });
  }

  deleteTable(tableId: string): void {
    this.send({
      type: 'table_delete',
      payload: { tableId },
      timestamp: Date.now()
    });
  }

  updateGuest(guest: Guest): void {
    this.send({
      type: 'guest_update',
      payload: { guest },
      timestamp: Date.now()
    });
  }

  deleteGuest(guestId: string): void {
    this.send({
      type: 'guest_delete',
      payload: { guestId },
      timestamp: Date.now()
    });
  }

  updatePresence(selectedTableId?: string): void {
    this.send({
      type: 'presence_update',
      payload: { 
        selectedTableId,
        userName: this.userName,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    });
  }

  // Getters
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  get currentUserId(): string {
    return this.userId;
  }

  get currentUserName(): string {
    return this.userName;
  }
}