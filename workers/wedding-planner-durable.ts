// Wedding Planner Durable Object
// Manages persistent state and real-time collaboration for the wedding planner app

export interface TableItem {
  id: string;
  shape: 'square' | 'rectangle' | 'circle';
  x: number;
  y: number;
  name: string;
  seats: Seat[];
}

export interface Seat {
  id: string;
  guestId: string | null;
}

export interface Guest {
  id: string;
  name: string;
}

export interface WeddingPlanState {
  items: { [key: string]: TableItem };
  guestList: { [key: string]: Guest };
  lastModified: number;
}

export interface UserSession {
  websocket: WebSocket;
  userId: string;
  userName: string;
  lastSeen: number;
}

export interface WebSocketMessage {
  type: 'state_sync' | 'table_update' | 'guest_update' | 'table_delete' | 'guest_delete' | 'user_join' | 'user_leave' | 'presence_update';
  payload?: any;
  userId?: string;
  timestamp?: number;
}

export class WeddingPlannerDurable implements DurableObject {
  private storage: DurableObjectStorage;
  private env: Env;
  private sessions: Map<string, UserSession> = new Map();
  private state: WeddingPlanState;

  constructor(state: DurableObjectState, env: Env) {
    this.storage = state.storage;
    this.env = env;
    
    // Initialize default state
    this.state = {
      items: {},
      guestList: {},
      lastModified: Date.now()
    };

    // Restore hibernating WebSocket connections
    state.getWebSockets().forEach(ws => {
      const attachment = ws.deserializeAttachment();
      if (attachment && attachment.userId) {
        this.sessions.set(attachment.userId, {
          websocket: ws,
          userId: attachment.userId,
          userName: attachment.userName || 'Anonymous',
          lastSeen: Date.now()
        });
      }
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Handle WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocketUpgrade(request);
    }

    // Handle HTTP API requests
    switch (url.pathname) {
      case '/api/state':
        return this.handleGetState();
      case '/api/export':
        return this.handleExport();
      default:
        return new Response('Not found', { status: 404 });
    }
  }

  private async handleWebSocketUpgrade(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') || crypto.randomUUID();
    const userName = url.searchParams.get('userName') || 'Anonymous';

    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair);

    // Accept the WebSocket connection with hibernation
    server.accept();
    
    // Set up session data
    const session: UserSession = {
      websocket: server,
      userId,
      userName,
      lastSeen: Date.now()
    };

    // Store session for hibernation recovery
    server.serializeAttachment({ userId, userName });
    this.sessions.set(userId, session);

    // Load and send current state to new client
    await this.loadState();
    this.sendToClient(server, {
      type: 'state_sync',
      payload: this.state,
      timestamp: Date.now()
    });

    // Notify other clients of new user
    this.broadcastToOthers(userId, {
      type: 'user_join',
      payload: { userId, userName },
      timestamp: Date.now()
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private async handleGetState(): Promise<Response> {
    await this.loadState();
    return new Response(JSON.stringify(this.state), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  private async handleExport(): Promise<Response> {
    await this.loadState();
    const exportData = {
      ...this.state,
      exportedAt: new Date().toISOString(),
      totalTables: Object.keys(this.state.items).length,
      totalGuests: Object.keys(this.state.guestList).length
    };
    
    return new Response(JSON.stringify(exportData, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="wedding-plan.json"'
      }
    });
  }

  async webSocketMessage(ws: WebSocket, message: ArrayBuffer | string): Promise<void> {
    try {
      const data: WebSocketMessage = JSON.parse(message.toString());
      const session = this.findSessionByWebSocket(ws);
      
      if (!session) {
        ws.send(JSON.stringify({ type: 'error', payload: 'Session not found' }));
        return;
      }

      // Update last seen
      session.lastSeen = Date.now();

      // Handle different message types
      switch (data.type) {
        case 'table_update':
          await this.handleTableUpdate(data.payload, session.userId);
          break;
        case 'guest_update':
          await this.handleGuestUpdate(data.payload, session.userId);
          break;
        case 'table_delete':
          await this.handleTableDelete(data.payload, session.userId);
          break;
        case 'guest_delete':
          await this.handleGuestDelete(data.payload, session.userId);
          break;
        case 'presence_update':
          await this.handlePresenceUpdate(data.payload, session.userId);
          break;
        default:
          ws.send(JSON.stringify({ type: 'error', payload: 'Unknown message type' }));
      }
    } catch (error) {
      ws.send(JSON.stringify({ 
        type: 'error', 
        payload: `Error processing message: ${error.message}` 
      }));
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean): Promise<void> {
    const session = this.findSessionByWebSocket(ws);
    if (session) {
      this.sessions.delete(session.userId);
      
      // Notify other clients
      this.broadcastToOthers(session.userId, {
        type: 'user_leave',
        payload: { userId: session.userId, userName: session.userName },
        timestamp: Date.now()
      });
    }
  }

  private async loadState(): Promise<void> {
    try {
      const stored = await this.storage.get<WeddingPlanState>('wedding_plan_state');
      if (stored) {
        this.state = stored;
      }
    } catch (error) {
      console.error('Error loading state:', error);
    }
  }

  private async saveState(): Promise<void> {
    try {
      this.state.lastModified = Date.now();
      await this.storage.put('wedding_plan_state', this.state);
    } catch (error) {
      console.error('Error saving state:', error);
    }
  }

  private async handleTableUpdate(payload: any, userId: string): Promise<void> {
    await this.loadState();
    
    if (payload.table) {
      this.state.items[payload.table.id] = payload.table;
      await this.saveState();
      
      // Broadcast to all other clients
      this.broadcastToOthers(userId, {
        type: 'table_update',
        payload,
        userId,
        timestamp: Date.now()
      });
    }
  }

  private async handleGuestUpdate(payload: any, userId: string): Promise<void> {
    await this.loadState();
    
    if (payload.guest) {
      this.state.guestList[payload.guest.id] = payload.guest;
      await this.saveState();
      
      // Broadcast to all other clients
      this.broadcastToOthers(userId, {
        type: 'guest_update',
        payload,
        userId,
        timestamp: Date.now()
      });
    }
  }

  private async handleTableDelete(payload: any, userId: string): Promise<void> {
    await this.loadState();
    
    if (payload.tableId && this.state.items[payload.tableId]) {
      delete this.state.items[payload.tableId];
      await this.saveState();
      
      // Broadcast to all other clients
      this.broadcastToOthers(userId, {
        type: 'table_delete',
        payload,
        userId,
        timestamp: Date.now()
      });
    }
  }

  private async handleGuestDelete(payload: any, userId: string): Promise<void> {
    await this.loadState();
    
    if (payload.guestId && this.state.guestList[payload.guestId]) {
      delete this.state.guestList[payload.guestId];
      
      // Remove guest from all table seats
      Object.values(this.state.items).forEach(table => {
        table.seats.forEach(seat => {
          if (seat.guestId === payload.guestId) {
            seat.guestId = null;
          }
        });
      });
      
      await this.saveState();
      
      // Broadcast to all other clients
      this.broadcastToOthers(userId, {
        type: 'guest_delete',
        payload,
        userId,
        timestamp: Date.now()
      });
    }
  }

  private async handlePresenceUpdate(payload: any, userId: string): Promise<void> {
    // Broadcast presence updates to all other clients
    this.broadcastToOthers(userId, {
      type: 'presence_update',
      payload: { ...payload, userId },
      userId,
      timestamp: Date.now()
    });
  }

  private findSessionByWebSocket(ws: WebSocket): UserSession | undefined {
    for (const session of this.sessions.values()) {
      if (session.websocket === ws) {
        return session;
      }
    }
    return undefined;
  }

  private sendToClient(ws: WebSocket, message: WebSocketMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch (error) {
      console.error('Error sending message to client:', error);
    }
  }

  private broadcastToOthers(excludeUserId: string, message: WebSocketMessage): void {
    for (const [userId, session] of this.sessions) {
      if (userId !== excludeUserId) {
        this.sendToClient(session.websocket, message);
      }
    }
  }

  private broadcastToAll(message: WebSocketMessage): void {
    for (const session of this.sessions.values()) {
      this.sendToClient(session.websocket, message);
    }
  }
}

// Export the Durable Object class
export { WeddingPlannerDurable as default };