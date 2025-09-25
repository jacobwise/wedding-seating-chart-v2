// Interfaces
interface Env {
  ROOMS_KV: KVNamespace;
  FLOOR_PLAN_ROOMS: DurableObjectNamespace;
  ASSETS: Fetcher;
}

interface RoomMetadata {
  id: string;
  name: string;
  createdAt: number;
  createdBy: string;
  lastModified: number;
  isPublic: boolean;
  password?: string;
}

interface SessionInfo {
  userId: string;
  userName: string;
  joinedAt: number;
}

export class FloorPlanRoom extends DurableObject {
  private sessions: Map<WebSocket, SessionInfo> = new Map();
  private metadata: RoomMetadata | null = null;
  protected state: DurableObjectState;
  
  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    this.state = state;
    this.initializeDatabase();
  }

  private async initializeDatabase() {
    // Create SQLite tables for tables, guests, and operations
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS tables (
        id TEXT PRIMARY KEY,
        shape TEXT NOT NULL,
        x INTEGER NOT NULL,
        y INTEGER NOT NULL,
        name TEXT NOT NULL,
        seats TEXT NOT NULL,
        version INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL
      )
    `);
    
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS guests (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        version INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL
      )
    `);
    
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS operations (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        version INTEGER NOT NULL
      )
    `);
  }
  
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    
    // Handle room initialization
    if (url.pathname.endsWith('/init') && request.method === 'POST') {
      return this.handleInit(request);
    }
    
    // Handle room deletion/cleanup
    if (url.pathname.endsWith('/delete') && request.method === 'DELETE') {
      return this.handleDelete();
    }
    
    // Handle WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocket(request);
    }
    
    // Handle sync requests
    if (url.pathname.endsWith('/sync') && request.method === 'GET') {
      return this.handleSync();
    }
    
    return new Response('Not found', { status: 404 });
  }
  
  private async handleWebSocket(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }

    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') || 'anonymous';
    const userName = url.searchParams.get('userName') || 'Anonymous User';

    const webSocketPair = new (globalThis as any).WebSocketPair();
    const client = webSocketPair[0];
    const server = webSocketPair[1];

    // Accept the WebSocket connection
    server.accept();
    
    // Store session info
    const sessionInfo: SessionInfo = {
      userId,
      userName,
      joinedAt: Date.now()
    };
    
    this.sessions.set(server, sessionInfo);
    
    // Send current state to new client
    await this.sendCurrentState(server);
    
    // Broadcast presence update
    this.broadcastPresence();

    // Handle incoming messages
    server.addEventListener('message', async (event) => {
      try {
        const message = JSON.parse(event.data as string);
        await this.handleMessage(server, message);
      } catch (error) {
        console.error('Error handling message:', error);
      }
    });

    // Handle disconnection
    server.addEventListener('close', () => {
      this.sessions.delete(server);
      this.broadcastPresence();
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }
  
  private async handleMessage(ws: WebSocket, message: any) {
    switch (message.type) {
      case 'operation':
        await this.handleOperation(message.operation);
        break;
      case 'cursor':
        this.broadcastCursor(ws, message.position);
        break;
      default:
        console.log('Unknown message type:', message.type);
    }
  }
  
  private async handleOperation(operation: any) {
    // Store operation in SQLite
    this.state.storage.sql.exec(
      `INSERT INTO operations 
       (id, type, payload, timestamp, user_id, version) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      operation.id,
      operation.type,
      JSON.stringify(operation.payload),
      operation.timestamp,
      operation.userId,
      operation.version
    );
    
    // Apply operation to current state
    await this.applyOperation(operation);
    
    // Broadcast to all connected clients
    this.broadcast({
      type: 'operation',
      operation
    });
  }
  
  private async applyOperation(operation: any) {
    switch (operation.type) {
      case 'table_add':
      case 'table_update':
        await this.upsertTable(operation.payload);
        break;
      case 'table_delete':
        await this.deleteTable(operation.payload.id);
        break;
      case 'guest_add':
      case 'guest_update':
        await this.upsertGuest(operation.payload);
        break;
      case 'guest_delete':
        await this.deleteGuest(operation.payload.id);
        break;
      case 'seat_assign':
      case 'seat_unassign':
        await this.updateSeat(operation.payload);
        break;
    }
  }
  
  private async upsertTable(table: any) {
    this.state.storage.sql.exec(
      `INSERT OR REPLACE INTO tables 
       (id, shape, x, y, name, seats, version, updated_at, updated_by) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      table.id,
      table.shape,
      table.x,
      table.y,
      table.name,
      JSON.stringify(table.seats),
      table.version || 1,
      Date.now(),
      table.updatedBy || 'system'
    );
  }
  
  private async deleteTable(tableId: string) {
    this.state.storage.sql.exec(
      `DELETE FROM tables WHERE id = ?`,
      tableId
    );
  }
  
  private async upsertGuest(guest: any) {
    this.state.storage.sql.exec(
      `INSERT OR REPLACE INTO guests 
       (id, name, version, updated_at, updated_by) 
       VALUES (?, ?, ?, ?, ?)`,
      guest.id,
      guest.name,
      guest.version || 1,
      Date.now(),
      guest.updatedBy || 'system'
    );
  }
  
  private async deleteGuest(guestId: string) {
    this.state.storage.sql.exec(
      `DELETE FROM guests WHERE id = ?`,
      guestId
    );
  }
  
  private async updateSeat(payload: any) {
    // Get current table
    const result = this.state.storage.sql.exec(
      `SELECT seats FROM tables WHERE id = ?`,
      payload.tableId
    ).toArray();
    
    if (result.length > 0) {
      const seats = JSON.parse(result[0].seats as string);
      seats[payload.seatIndex] = payload.seat;
      
      this.state.storage.sql.exec(
        `UPDATE tables SET seats = ?, updated_at = ? WHERE id = ?`,
        JSON.stringify(seats),
        Date.now(),
        payload.tableId
      );
    }
  }
  
  private async sendCurrentState(ws: WebSocket) {
    const tables = this.state.storage.sql.exec(`SELECT * FROM tables`).toArray();
    const guests = this.state.storage.sql.exec(`SELECT * FROM guests`).toArray();
    
    // Transform SQLite results to app format
    const items: any = {};
    const guestList: any = {};
    
    tables.forEach((table: any) => {
      items[table.id] = {
        id: table.id,
        shape: table.shape,
        x: table.x,
        y: table.y,
        name: table.name,
        seats: JSON.parse(table.seats)
      };
    });
    
    guests.forEach((guest: any) => {
      guestList[guest.id] = {
        id: guest.id,
        name: guest.name
      };
    });
    
    ws.send(JSON.stringify({
      type: 'initial_state',
      state: {
        items,
        guestList
      }
    }));
  }
  
  private async handleSync(): Promise<Response> {
    const tables = this.state.storage.sql.exec(`SELECT * FROM tables`).toArray();
    const guests = this.state.storage.sql.exec(`SELECT * FROM guests`).toArray();
    
    const items: any = {};
    const guestList: any = {};
    
    tables.forEach((table: any) => {
      items[table.id] = {
        id: table.id,
        shape: table.shape,
        x: table.x,
        y: table.y,
        name: table.name,
        seats: JSON.parse(table.seats)
      };
    });
    
    guests.forEach((guest: any) => {
      guestList[guest.id] = {
        id: guest.id,
        name: guest.name
      };
    });
    
    return new Response(JSON.stringify({
      items,
      guestList
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  private broadcast(message: any, excludeWs?: WebSocket) {
    const messageStr = JSON.stringify(message);
    for (const [ws, sessionInfo] of this.sessions) {
      if (ws !== excludeWs && ws.readyState === 1) { // WebSocket.OPEN
        ws.send(messageStr);
      }
    }
  }
  
  private broadcastPresence() {
    const users = Array.from(this.sessions.values()).map(session => ({
      userId: session.userId,
      userName: session.userName,
      joinedAt: session.joinedAt
    }));
    
    this.broadcast({
      type: 'presence',
      users
    });
  }
  
  private broadcastCursor(senderWs: WebSocket, position: any) {
    const senderSession = this.sessions.get(senderWs);
    if (!senderSession) return;
    
    const message = {
      type: 'cursor',
      userId: senderSession.userId,
      userName: senderSession.userName,
      position
    };
    
    this.broadcast(message, senderWs);
  }
  
  private async handleInit(request: Request): Promise<Response> {
    const { metadata, initialTables, initialGuests } = await request.json();
    
    // Store room metadata
    this.metadata = metadata;
    await this.state.storage.put('metadata', metadata);
    
    // Initialize with template data if provided
    if (initialTables && initialTables.length > 0) {
      for (const table of initialTables) {
        this.state.storage.sql.exec(
          `INSERT INTO tables 
           (id, shape, x, y, name, seats, version, updated_at, updated_by) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          table.id,
          table.shape,
          table.x,
          table.y,
          table.name,
          JSON.stringify(table.seats),
          1,
          Date.now(),
          metadata.createdBy
        );
      }
    }
    
    if (initialGuests && initialGuests.length > 0) {
      for (const guest of initialGuests) {
        this.state.storage.sql.exec(
          `INSERT INTO guests 
           (id, name, version, updated_at, updated_by) 
           VALUES (?, ?, ?, ?, ?)`,
          guest.id,
          guest.name,
          1,
          Date.now(),
          metadata.createdBy
        );
      }
    }
    
    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Room initialized' 
    }));
  }
  
  private async handleDelete(): Promise<Response> {
    // Clean up all data
    this.state.storage.sql.exec('DELETE FROM tables');
    this.state.storage.sql.exec('DELETE FROM guests');
    this.state.storage.sql.exec('DELETE FROM operations');
    await this.state.storage.deleteAll();
    
    // Close all connections
    for (const [ws, sessionInfo] of this.sessions) {
      ws.close(1000, 'Room deleted');
    }
    this.sessions.clear();
    
    return new Response(JSON.stringify({ 
      success: true, 
      message: 'Room deleted' 
    }));
  }
}