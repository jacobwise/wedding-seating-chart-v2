// db.ts
import Dexie, { type EntityTable } from 'dexie';
import type { TableItem as AppTableItem, Guest as AppGuest } from '@/lib/types';

interface Guest {
  id: string;
  name: string;
  floorPlanId: string; // Associate guest with floor plan
}

interface Seat {
  id: string;
  guestId: string | null;
}

interface TableItem {
  id: string;
  shape: 'square' | 'rectangle' | 'circle';
  x: number;
  y: number;
  name: string;
  seats: Seat[];
  floorPlanId: string; // Associate table with floor plan
}

interface FloorPlan {
  id: string;
  name: string;
  items: { [key: string]: TableItem };
  guests: { [key: string]: Guest };
  createdAt: Date;
  updatedAt: Date;
}

interface HistoryEntry {
  id: string;
  floorPlanId: string;
  items: { [key: string]: any };
  guests: { [key: string]: any };
  selectedId: string | null;
  timestamp: Date;
}

const db = new Dexie('WeddingPlannerDatabase') as Dexie & {
  guests: EntityTable<Guest, 'id'>;
  tableItems: EntityTable<TableItem, 'id'>;
  floorPlans: EntityTable<FloorPlan, 'id'>;
  history: EntityTable<HistoryEntry, 'id'>;
};

// Schema declaration:
db.version(1).stores({
  guests: 'id, name, floorPlanId',
  tableItems: 'id, name, shape, x, y, floorPlanId',
  floorPlans: 'id, name, createdAt, updatedAt'
});

// Migration for version 3: Add floorPlanId to existing records
db.version(3).stores({
  guests: 'id, name, floorPlanId',
  tableItems: 'id, name, shape, x, y, floorPlanId',
  floorPlans: 'id, name, createdAt, updatedAt'
}).upgrade(async tx => {
  // Create default floor plan if none exist
  const existingPlans = await tx.table('floorPlans').count();
  if (existingPlans === 0) {
    const defaultPlanId = 'default-floor-plan';
    await tx.table('floorPlans').put({
      id: defaultPlanId,
      name: 'My Wedding Floor Plan',
      items: {},
      guests: {},
      createdAt: new Date(),
      updatedAt: new Date()
    });

    // Update existing guests to have floorPlanId
    const guests = await tx.table('guests').toArray();
    for (const guest of guests) {
      if (!guest.floorPlanId) {
        await tx.table('guests').update(guest.id, { floorPlanId: defaultPlanId });
      }
    }

    // Update existing tables to have floorPlanId
    const tables = await tx.table('tableItems').toArray();
    for (const table of tables) {
      if (!table.floorPlanId) {
        await tx.table('tableItems').update(table.id, { floorPlanId: defaultPlanId });
      }
    }
  }
});

// Version 4: Add history table
db.version(4).stores({
  guests: 'id, name, floorPlanId',
  tableItems: 'id, name, shape, x, y, floorPlanId',
  floorPlans: 'id, name, createdAt, updatedAt',
  history: 'id, floorPlanId, timestamp'
});

// Database utility functions
export const dbUtils = {
  // Load initial data and migrate from localStorage if needed
  async loadInitialData(): Promise<{ items: { [key: string]: TableItem }, guestList: { [key: string]: Guest } }> {
    try {
      // Check for existing floor plans
      const floorPlans = await db.floorPlans.toArray();
      
      if (floorPlans.length > 0) {
        // If we have floor plans, don't load initial data - redirect to floor plans page
        return { items: {}, guestList: {} };
      }

      // Otherwise, try to migrate from localStorage
      const savedItems = localStorage.getItem("floorPlanItems");
      const savedGuests = localStorage.getItem("floorPlanGuests");

      if (savedItems || savedGuests) {
        const localItems = savedItems ? JSON.parse(savedItems) : {};
        const localGuests = savedGuests ? JSON.parse(savedGuests) : {};

        // Create a default floor plan for existing data
        await dbUtils.createDefaultFloorPlan(localItems, localGuests);
        
        return { items: localItems, guestList: localGuests };
      }

      // Return empty data if nothing exists
      return { items: {}, guestList: {} };
    } catch (error) {
      console.error("Error loading initial data:", error);
      return { items: {}, guestList: {} };
    }
  },

  // Create a default floor plan for existing data
  async createDefaultFloorPlan(items: { [key: string]: TableItem }, guests: { [key: string]: Guest }) {
    const floorPlanId = 'default-floor-plan';
    
    try {
      await db.transaction('rw', [db.floorPlans, db.tableItems, db.guests], async () => {
        // Create the floor plan
        const floorPlan: FloorPlan = {
          id: floorPlanId,
          name: 'My Wedding Floor Plan',
          items: {},
          guests: {},
          createdAt: new Date(),
          updatedAt: new Date()
        };
        await db.floorPlans.put(floorPlan);

        // Add tables with floor plan association
        const tablesWithFloorPlan = Object.values(items).map(table => ({
          ...table,
          floorPlanId
        }));
        if (tablesWithFloorPlan.length > 0) {
          await db.tableItems.bulkAdd(tablesWithFloorPlan);
        }

        // Add guests with floor plan association  
        const guestsWithFloorPlan = Object.values(guests).map(guest => ({
          ...guest,
          floorPlanId
        }));
        if (guestsWithFloorPlan.length > 0) {
          await db.guests.bulkAdd(guestsWithFloorPlan);
        }
      });

      console.log("Created default floor plan for existing data");
    } catch (error) {
      console.error("Error creating default floor plan:", error);
      throw error;
    }
  },

  // Load floor plans list
  async loadFloorPlans(): Promise<FloorPlan[]> {
    try {
      return await db.floorPlans.toArray();
    } catch (error) {
      console.error("Error loading floor plans:", error);
      return [];
    }
  },

  // Load a specific floor plan
  async loadFloorPlan(id: string): Promise<{ items: { [key: string]: TableItem }, guestList: { [key: string]: Guest } } | null> {
    try {
      const [floorPlan, tables, guests] = await Promise.all([
        db.floorPlans.get(id),
        db.tableItems.where('floorPlanId').equals(id).toArray(),
        db.guests.where('floorPlanId').equals(id).toArray()
      ]);

      if (floorPlan) {
        // Convert arrays to objects for compatibility
        const items: { [key: string]: TableItem } = {};
        tables.forEach(table => {
          items[table.id] = table;
        });

        const guestList: { [key: string]: Guest } = {};
        guests.forEach(guest => {
          guestList[guest.id] = guest;
        });

        return { items, guestList };
      }
      return null;
    } catch (error) {
      console.error("Error loading floor plan:", error);
      return null;
    }
  },

  // Save floor plan
  async saveFloorPlan(id: string, name: string, items: { [key: string]: AppTableItem }, guests: { [key: string]: AppGuest }) {
    try {
      await db.transaction('rw', [db.floorPlans, db.tableItems, db.guests], async () => {
        // Update floor plan metadata
        const existingPlan = await db.floorPlans.get(id);
        const floorPlan: FloorPlan = {
          id,
          name,
          items: {}, // We store these separately now
          guests: {}, // We store these separately now
          createdAt: existingPlan?.createdAt || new Date(),
          updatedAt: new Date()
        };
        await db.floorPlans.put(floorPlan);

        // Clear existing tables and guests for this floor plan
        await db.tableItems.where('floorPlanId').equals(id).delete();
        await db.guests.where('floorPlanId').equals(id).delete();

        // Add tables with floor plan association
        const tablesWithFloorPlan = Object.values(items).map(table => ({
          ...table,
          floorPlanId: id
        }));
        if (tablesWithFloorPlan.length > 0) {
          await db.tableItems.bulkAdd(tablesWithFloorPlan);
        }

        // Add guests with floor plan association  
        const guestsWithFloorPlan = Object.values(guests).map(guest => ({
          ...guest,
          floorPlanId: id
        }));
        if (guestsWithFloorPlan.length > 0) {
          await db.guests.bulkAdd(guestsWithFloorPlan);
        }
      });

      console.log(`Floor plan "${name}" saved successfully`);
    } catch (error) {
      console.error("Error saving floor plan:", error);
      throw error;
    }
  },

  // Delete floor plan
  async deleteFloorPlan(id: string) {
    try {
      await db.transaction('rw', [db.floorPlans, db.tableItems, db.guests], async () => {
        // Delete the floor plan
        await db.floorPlans.delete(id);
        // Delete all associated tables and guests
        await db.tableItems.where('floorPlanId').equals(id).delete();
        await db.guests.where('floorPlanId').equals(id).delete();
      });
      
      console.log("Floor plan deleted successfully");
    } catch (error) {
      console.error("Error deleting floor plan:", error);
      throw error;
    }
  },

  // History management functions
  async saveHistoryEntry(floorPlanId: string, items: { [key: string]: AppTableItem }, guests: { [key: string]: AppGuest }, selectedId: string | null): Promise<string> {
    const historyEntry: HistoryEntry = {
      id: `history-${floorPlanId}-${Date.now()}`,
      floorPlanId,
      items,
      guests,
      selectedId,
      timestamp: new Date()
    };
    
    try {
      await db.history.add(historyEntry);
      
      // Keep only last 50 entries for this floor plan (limit memory usage)
      const allHistory = await db.history
        .where('floorPlanId')
        .equals(floorPlanId)
        .sortBy('timestamp');
      
      if (allHistory.length > 50) {
        const toDelete = allHistory.slice(0, allHistory.length - 50);
        await db.history.bulkDelete(toDelete.map((entry: HistoryEntry) => entry.id));
      }
      
      return historyEntry.id;
    } catch (error) {
      console.error('Error saving history entry:', error);
      throw error;
    }
  },

  async getHistoryEntries(floorPlanId: string): Promise<HistoryEntry[]> {
    try {
      const entries = await db.history
        .where('floorPlanId')
        .equals(floorPlanId)
        .reverse()
        .sortBy('timestamp');
      return entries.reverse();
    } catch (error) {
      console.error('Error loading history entries:', error);
      return [];
    }
  },

  async clearHistory(floorPlanId: string): Promise<void> {
    try {
      await db.history.where('floorPlanId').equals(floorPlanId).delete();
    } catch (error) {
      console.error('Error clearing history:', error);
      throw error;
    }
  }

};

export type { Guest, Seat, TableItem, FloorPlan, HistoryEntry };
export { db };