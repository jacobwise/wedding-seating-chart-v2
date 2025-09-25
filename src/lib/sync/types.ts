// lib/sync/types.ts
export interface Operation {
    id: string;
    type: 'table_add' | 'table_update' | 'table_delete' | 
          'guest_add' | 'guest_update' | 'guest_delete' |
          'seat_assign' | 'seat_unassign';
    payload: any;
    timestamp: number;
    userId: string;
    version: number;
  }
  
  export interface SyncState {
    lastSyncedVersion: number;
    pendingOperations: Operation[];
    isOnline: boolean;
  }