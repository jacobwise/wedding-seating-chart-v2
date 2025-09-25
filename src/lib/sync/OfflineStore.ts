  
  // lib/sync/OfflineStore.ts
  import Dexie from 'dexie';
  import type { Table }  from 'dexie';
  
  export default class OfflineStore extends Dexie {
    tables!: Table<TableItem>;
    guests!: Table<Guest>;
    operations!: Table<Operation>;
    syncState!: Table<SyncState>;
  
    constructor() {
      super('FloorPlanDB');
      this.version(1).stores({
        tables: 'id, version',
        guests: 'id, version',
        operations: 'id, timestamp',
        syncState: 'id'
      });
    }
  
    async applyOperation(op: Operation): Promise<void> {
      switch (op.type) {
        case 'table_add':
        case 'table_update':
          await this.tables.put({
            ...op.payload,
            version: op.version
          });
          break;
        case 'table_delete':
          await this.tables.delete(op.payload.id);
          break;
        case 'guest_add':
        case 'guest_update':
          await this.guests.put({
            ...op.payload,
            version: op.version
          });
          break;
        case 'guest_delete':
          await this.guests.delete(op.payload.id);
          break;
        case 'seat_assign':
        case 'seat_unassign':
          const table = await this.tables.get(op.payload.tableId);
          if (table) {
            table.seats[op.payload.seatIndex] = op.payload.seat;
            await this.tables.put(table);
          }
          break;
      }
    }
  }