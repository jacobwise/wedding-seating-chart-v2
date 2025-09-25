 import OfflineStore
  from "./OfflineStore";
 // lib/sync/SyncManager.ts
  export class SyncManager {
    private ws: WebSocket | null = null;
    private db: OfflineStore;
    private reconnectTimer: number | null = null;
    private eventHandlers: Map<string, Function[]> = new Map();
    private roomId: string;
    private userId: string;
  
    constructor(roomId: string, userId: string) {
      this.db = new OfflineStore();
      this.roomId = roomId;
      this.userId = userId;
      this.connect();
    }
  
    private connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.ws = new WebSocket(
        `${protocol}//${window.location.host}/api/room/${this.roomId}/ws`
      );
  
      this.ws.onopen = () => {
        console.log('Connected to server');
        this.syncPendingOperations();
        this.emit('connected');
      };
  
      this.ws.onmessage = async (event) => {
        const message = JSON.parse(event.data);
        
        switch (message.type) {
          case 'operation':
            await this.handleRemoteOperation(message.operation);
            break;
          case 'sync_response':
            await this.handleSyncResponse(message.operations);
            break;
          case 'presence':
            this.emit('presence', message.users);
            break;
        }
      };
  
      this.ws.onclose = () => {
        console.log('Disconnected from server');
        this.emit('disconnected');
        this.scheduleReconnect();
      };
    }
  
    private scheduleReconnect() {
      if (this.reconnectTimer) return;
      
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, 3000);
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
  
      // Apply locally immediately
      await this.db.operations.add(operation);
      await this.db.applyOperation(operation);
      
      // Emit local change
      this.emit('localChange', operation);
  
      // Try to sync if online
      if (this.isConnected()) {
        this.sendOperation(operation);
      } else {
        // Queue for later sync
        const syncState = await this.db.syncState.get('main') || {
          id: 'main',
          lastSyncedVersion: 0,
          pendingOperations: [],
          isOnline: false
        };
        
        syncState.pendingOperations.push(operation);
        await this.db.syncState.put(syncState);
      }
    }
  
    private async handleRemoteOperation(operation: Operation) {
      // Check if we already have this operation (deduplication)
      const existing = await this.db.operations.get(operation.id);
      if (existing) return;
  
      // Apply operation
      await this.db.operations.add(operation);
      await this.db.applyOperation(operation);
      
      // Emit remote change
      this.emit('remoteChange', operation);
    }
  
    private async syncPendingOperations() {
      const syncState = await this.db.syncState.get('main');
      if (!syncState || syncState.pendingOperations.length === 0) return;
  
      for (const op of syncState.pendingOperations) {
        this.sendOperation(op);
      }
  
      // Clear pending operations
      syncState.pendingOperations = [];
      await this.db.syncState.put(syncState);
    }
  
    private sendOperation(operation: Operation) {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'operation',
          operation
        }));
      }
    }
  
    private isConnected(): boolean {
      return this.ws?.readyState === WebSocket.OPEN;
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
  
    private async getNextVersion(): Promise<number> {
      const operations = await this.db.operations.toArray();
      return operations.length > 0 
        ? Math.max(...operations.map(op => op.version)) + 1 
        : 1;
    }
  
    async loadInitialData() {
      const tables = await this.db.tables.toArray();
      const guests = await this.db.guests.toArray();
      
      const items: ItemList = {};
      const guestList: GuestList = {};
      
      tables.forEach(table => {
        items[table.id] = table;
      });
      
      guests.forEach(guest => {
        guestList[guest.id] = guest;
      });
      
      return { items, guestList };
    }
  
    disconnect() {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.ws?.close();
    }
  }