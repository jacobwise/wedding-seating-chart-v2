import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useRoomManager, type RoomConnectionOptions } from "@/lib/RoomManager";
import type { Operation } from "@/lib/sync/types";
import type { 
  TableShape, 
  TableItem, 
  Guest, 
  GuestList, 
  ItemList, 
  Seat,
  Position 
} from "@/lib/types";

// Import the original App component - we'll use it as the base
import App from "./App";

interface RoomAppProps {
  userId?: string;
  userName?: string;
}

export default function RoomApp({ 
  userId = "anonymous-" + Math.random().toString(36).substr(2, 9),
  userName = "Anonymous User" 
}: RoomAppProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  if (!roomId) {
    navigate('/');
    return null;
  }

  const roomOptions: RoomConnectionOptions = {
    roomId,
    userId,
    userName
  };

  const { roomManager, isConnected, currentState } = useRoomManager(roomOptions);

  useEffect(() => {
    setIsLoading(!isConnected);
  }, [isConnected]);

  // Enhanced App component that syncs with room
  const RoomAwareApp = () => {
    // Override the local state management with room state
    const items = currentState.items;
    const guestList = currentState.guestList;
    const selectedId = currentState.selectedId;

    // Create room-aware operation handlers
    const executeTableOperation = useCallback(async (type: Operation['type'], payload: any) => {
      await roomManager.executeOperation(type, payload);
    }, [roomManager]);

    const executeGuestOperation = useCallback(async (type: Operation['type'], payload: any) => {
      await roomManager.executeOperation(type, payload);
    }, [roomManager]);

    // Room-aware handlers for table operations
    const addItem = useCallback(async (shape: TableShape) => {
      const id = crypto.randomUUID();
      const newName = `Table ${Object.keys(items).length + 1}`;
      
      const defaultSeats: Record<TableShape, number> = {
        square: 8,
        rectangle: 6,
        circle: 12,
      };
      
      const numSeats = defaultSeats[shape] || 4;
      const newItem: TableItem = {
        id,
        shape,
        x: 100, // Default position
        y: 100,
        name: newName,
        seats: Array.from(
          { length: numSeats },
          (): Seat => ({ id: crypto.randomUUID(), guestId: null })
        ),
      };

      await executeTableOperation('table_add', newItem);
    }, [items, executeTableOperation]);

    const updateTable = useCallback(async (tableId: string, updates: Partial<TableItem>) => {
      const existingTable = items[tableId];
      if (existingTable) {
        const updatedTable = { ...existingTable, ...updates };
        await executeTableOperation('table_update', updatedTable);
      }
    }, [items, executeTableOperation]);

    const deleteTable = useCallback(async (tableId: string) => {
      await executeTableOperation('table_delete', { id: tableId });
    }, [executeTableOperation]);

    const addGuest = useCallback(async (name: string) => {
      const id = crypto.randomUUID();
      const newGuest: Guest = { id, name };
      await executeGuestOperation('guest_add', newGuest);
    }, [executeGuestOperation]);

    const updateGuest = useCallback(async (guestId: string, updates: Partial<Guest>) => {
      const existingGuest = guestList[guestId];
      if (existingGuest) {
        const updatedGuest = { ...existingGuest, ...updates };
        await executeGuestOperation('guest_update', updatedGuest);
      }
    }, [guestList, executeGuestOperation]);

    const deleteGuest = useCallback(async (guestId: string) => {
      await executeGuestOperation('guest_delete', { id: guestId });
    }, [executeGuestOperation]);

    const assignGuestToSeat = useCallback(async (tableId: string, seatIndex: number, guestId: string | null) => {
      const table = items[tableId];
      if (table) {
        const newSeats = [...table.seats];
        newSeats[seatIndex] = { ...newSeats[seatIndex], guestId };
        
        await roomManager.executeOperation('seat_assign', {
          tableId,
          seatIndex,
          seat: newSeats[seatIndex]
        });
      }
    }, [items, roomManager]);

    const moveTable = useCallback(async (tableId: string, position: Position) => {
      const table = items[tableId];
      if (table) {
        await updateTable(tableId, { x: position.x, y: position.y });
      }
    }, [items, updateTable]);

    const importGuests = useCallback(async (guestNames: string[]) => {
      const existingNames = new Set(
        Object.values(guestList).map((g: Guest) => g.name.toLowerCase())
      );
      
      for (const name of guestNames) {
        if (name && !existingNames.has(name.toLowerCase())) {
          await addGuest(name);
          existingNames.add(name.toLowerCase());
        }
      }
    }, [guestList, addGuest]);

    // Pass room-aware handlers to the original App
    // Note: You'll need to modify the original App to accept these as props
    // or create a context provider to inject these handlers
    
    // For now, we'll need to create a new version of App that uses these handlers
    // This is a simplified approach - in practice, you might want to use React Context
    // or modify the original App component to accept room handlers as props

    return (
      <div className="room-aware-app">
        {/* Connection status indicator */}
        <div className="fixed top-4 right-4 z-50">
          <div className={`px-3 py-1 rounded-full text-sm ${
            isConnected 
              ? 'bg-green-500 text-white' 
              : 'bg-red-500 text-white'
          }`}>
            {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
          </div>
        </div>

        {/* Render the original App with room state */}
        {/* Note: This is a simplified approach. You'll need to either:
            1. Modify the original App to accept handlers as props, or
            2. Use React Context to provide room handlers, or
            3. Create a custom hook that App can use internally */}
        
        {/* For now, I'll show how you would integrate this */}
        <App 
          // Pass room state and handlers as props if App is modified to accept them
          // initialState={{
          //   items,
          //   guestList,
          //   selectedId
          // }}
          // onAddItem={addItem}
          // onUpdateTable={updateTable}
          // onDeleteTable={deleteTable}
          // onAddGuest={addGuest}
          // onDeleteGuest={deleteGuest}
          // onAssignGuest={assignGuestToSeat}
          // onMoveTable={moveTable}
          // onImportGuests={importGuests}
        />
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-indigo-600 mb-4"></div>
          <p className="text-gray-600">Connecting to room...</p>
          <p className="text-sm text-gray-400">Room ID: {roomId}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-red-500 text-xl mb-4">❌ Connection Error</div>
          <p className="text-gray-600">{error}</p>
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return <RoomAwareApp />;
}