import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  closestCenter,
} from "@dnd-kit/core";
import { useDraggable, useDroppable, useDndContext } from "@dnd-kit/core";
import { v4 as uuidv4 } from "uuid";
import {
  Square,
  Circle,
  RectangleHorizontal,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  User,
  Users,
  X,
  Trash2,
  Upload,
  Undo,
  Redo,
  PanelRightOpen,
  PanelRightClose,
} from "lucide-react";
import type {
  TableShape,
  Position,
  Seat,
  TableItem,
  Guest,
  GuestList,
  ItemList,
  DraggableTableProps,
  GuestSelectorProps,
  SidePanelProps,
  GuestManagerModalProps,
} from "@/lib/types";
import type {
  DragStartEvent,
  DragMoveEvent,
  DragEndEvent,
} from "@dnd-kit/core";

import { GRID_SIZE, SEAT_SIZE, SEAT_OFFSET } from "@/lib/constants";
import { getShapeStyles, calculateSeatPositions } from "@/lib/helpers";
import { useRoom } from "./RoomProvider";

// Import UI components from original App - these would be the same
// For now, I'll reference them from the original App
// In practice, you'd extract these into separate component files

// Main Room-Aware App Component
export default function RoomAwareApp() {
  const {
    state: { items, guestList, selectedId },
    pushState,
    canUndo,
    canRedo,
    undo,
    redo,
    executeOperation,
    isConnected
  } = useRoom();

  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [initialCoordinates, setInitialCoordinates] = useState<Position | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Helper function to update state with room operations
  const updateState = useCallback(async (newItems: ItemList, newGuestList: GuestList, newSelectedId: string | null) => {
    // For room-based apps, we don't directly update state
    // Instead, we execute the appropriate operations
    // The pushState function will handle this
    await pushState({
      items: newItems,
      guestList: newGuestList,
      selectedId: newSelectedId,
    });
  }, [pushState]);

  // Helper function to set selected ID
  const setSelectedId = useCallback(async (id: string | null) => {
    await pushState({
      items,
      guestList,
      selectedId: id,
    });
  }, [items, guestList, pushState]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  // Room-aware item addition
  const addItem = useCallback(async (shape: TableShape) => {
    const id = uuidv4();
    let newItemX = GRID_SIZE * 2;
    let newItemY = GRID_SIZE * 2;
    
    if (lastAddedId && items[lastAddedId]) {
      const lastItem = items[lastAddedId];
      const lastItemStyles = getShapeStyles(lastItem.shape);
      const seatBuffer = (SEAT_OFFSET + SEAT_SIZE) * 2;
      newItemX = lastItem.x + lastItemStyles.width + seatBuffer + GRID_SIZE;
      newItemY = lastItem.y;
    }
    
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
      x: newItemX,
      y: newItemY,
      name: newName,
      seats: Array.from(
        { length: numSeats },
        (): Seat => ({ id: uuidv4(), guestId: null })
      ),
    };

    // Execute room operation
    await executeOperation('table_add', newItem);
    setLastAddedId(id);
    setSelectedId(id);
  }, [items, lastAddedId, executeOperation, setSelectedId]);

  // Room-aware guest addition
  const handleAddGuest = useCallback(async (name: string) => {
    const id = uuidv4();
    const newGuest: Guest = { id, name };
    await executeOperation('guest_add', newGuest);
  }, [executeOperation]);

  // Room-aware guest deletion
  const handleDeleteGuest = useCallback(async (guestId: string) => {
    await executeOperation('guest_delete', { id: guestId });
    
    // Also unassign from all seats
    for (const itemId in items) {
      const table = items[itemId];
      const hasGuestAssigned = table.seats.some(seat => seat.guestId === guestId);
      if (hasGuestAssigned) {
        const newSeats = table.seats.map(seat =>
          seat.guestId === guestId ? { ...seat, guestId: null } : seat
        );
        await executeOperation('table_update', { ...table, seats: newSeats });
      }
    }
  }, [executeOperation, items]);

  // Room-aware table deletion
  const handleDeleteTable = useCallback(async (tableId: string) => {
    await executeOperation('table_delete', { id: tableId });
    if (selectedId === tableId) {
      setSelectedId(null);
    }
  }, [executeOperation, selectedId, setSelectedId]);

  // Room-aware name change
  const handleNameChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId || !items[selectedId]) return;
    
    const updatedTable = { ...items[selectedId], name: e.target.value };
    await executeOperation('table_update', updatedTable);
  }, [selectedId, items, executeOperation]);

  // Room-aware seat change
  const handleSeatChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId || !items[selectedId]) return;
    
    const newSeatCount = parseInt(e.target.value, 10);
    if (isNaN(newSeatCount) || newSeatCount < 0) return;
    
    const currentItem = items[selectedId];
    const currentSeats = currentItem.seats;
    let newSeats = [...currentSeats];
    
    if (newSeatCount > currentSeats.length) {
      for (let i = 0; i < newSeatCount - currentSeats.length; i++) {
        newSeats.push({ id: uuidv4(), guestId: null });
      }
    } else if (newSeatCount < currentSeats.length) {
      newSeats = newSeats.slice(0, newSeatCount);
    }
    
    const updatedTable = { ...currentItem, seats: newSeats };
    await executeOperation('table_update', updatedTable);
  }, [selectedId, items, executeOperation]);

  // Room-aware guest assignment
  const handleAssignGuest = useCallback(async (seatIndex: number, guestId: string | null) => {
    if (!selectedId || !items[selectedId]) return;
    
    const currentItem = items[selectedId];
    const newSeats = [...currentItem.seats];
    newSeats[seatIndex] = { ...newSeats[seatIndex], guestId: guestId };
    
    await executeOperation('seat_assign', {
      tableId: selectedId,
      seatIndex,
      seat: newSeats[seatIndex]
    });
  }, [selectedId, items, executeOperation]);

  // Room-aware guest import
  const handleImportGuests = useCallback(async (guestNames: string[]) => {
    const existingNames = new Set(
      Object.values(guestList).map((g: Guest) => g.name.toLowerCase())
    );
    
    for (const name of guestNames) {
      if (name && !existingNames.has(name.toLowerCase())) {
        await handleAddGuest(name);
        existingNames.add(name.toLowerCase());
      }
    }
  }, [guestList, handleAddGuest]);

  // Drag handlers - these remain mostly the same but use room operations
  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(active.id as string);
    
    if (active.data?.current?.type !== 'guest' && active.data?.current?.type !== 'assigned-guest') {
      setSelectedId(active.id as string);
      setInitialCoordinates({
        x: items[active.id as string].x,
        y: items[active.id as string].y,
      });
    }
  };

  const handleDragMove = ({ active, delta }: DragMoveEvent) => {
    if (!initialCoordinates || !delta || 
        active.data?.current?.type === 'guest' || 
        active.data?.current?.type === 'assigned-guest') return;
    
    const newX = initialCoordinates.x + delta.x / zoom;
    const newY = initialCoordinates.y + delta.y / zoom;
    const finalX = Math.round(newX / GRID_SIZE) * GRID_SIZE;
    const finalY = Math.round(newY / GRID_SIZE) * GRID_SIZE;
    
    // For drag move, we can update local state temporarily for smooth dragging
    // The final position will be sent on drag end
    const newItems = {
      ...items,
      [active.id as string]: {
        ...items[active.id as string],
        x: finalX,
        y: finalY,
      },
    };
    
    // Use pushState for temporary updates during drag
    pushState({
      items: newItems,
      guestList,
      selectedId,
    });
  };

  const handleDragEnd = async ({ active, over, delta }: DragEndEvent & { over?: { data?: { current?: { type?: string; seatIndex?: number; tableId?: string } } } }) => {
    setActiveId(null);
    
    // Handle guest assignments (same logic as original)
    if (active.data?.current?.type === 'guest' && over?.data?.current?.type === 'seat') {
      const guest = active.data.current.guest;
      const seatIndex = over.data.current.seatIndex;
      const tableId = over.data.current.tableId;
      
      if (guest && typeof seatIndex === 'number' && typeof tableId === 'string') {
        await executeOperation('seat_assign', {
          tableId,
          seatIndex,
          seat: { id: uuidv4(), guestId: guest.id }
        });
      }
      return;
    }
    
    // Handle table movement
    if (!initialCoordinates || !delta || 
        active.data?.current?.type === 'guest' || 
        active.data?.current?.type === 'assigned-guest') {
      setInitialCoordinates(null);
      return;
    }
    
    const newX = initialCoordinates.x + delta.x / zoom;
    const newY = initialCoordinates.y + delta.y / zoom;
    const finalX = Math.round(newX / GRID_SIZE) * GRID_SIZE;
    const finalY = Math.round(newY / GRID_SIZE) * GRID_SIZE;
    
    const updatedTable = {
      ...items[active.id as string],
      x: finalX,
      y: finalY,
    };
    
    await executeOperation('table_update', updatedTable);
    setInitialCoordinates(null);
  };

  // Rest of the component logic (zoom, pan, etc.) remains the same
  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.1, 2));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.1, 0.25));

  const selectedItem = selectedId ? items[selectedId] : null;

  // The render logic would be identical to the original App component
  // I'll show a simplified version focusing on the integration points

  return (
    <div className="h-screen font-sans bg-gray-50 overflow-hidden">
      {/* Connection status is already shown by RoomProvider */}
      
      <div
        className="h-full flex flex-col transition-all duration-300 ease-in-out"
        style={{ marginRight: isSidebarVisible ? "350px" : "0px" }}
      >
        {/* Header & Toolbar - same as original but with room-aware handlers */}
        <header className="bg-white border-b border-gray-200 p-4 shadow-sm z-30 flex-shrink-0">
          <div className="max-w-7xl mx-auto flex justify-between items-center flex-wrap gap-4">
            <h1 className="text-xl font-bold text-gray-800">
              Floor Plan {!isConnected && <span className="text-red-500">(Offline)</span>}
            </h1>
            <div className="flex items-center space-x-8">
              {/* History Controls */}
              <div className="flex items-center space-x-2">
                <span className="text-sm text-gray-600 mr-2">History:</span>
                <button
                  onClick={undo}
                  disabled={!canUndo}
                  className={`p-2 rounded-md transition ${
                    canUndo
                      ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      : 'bg-gray-50 text-gray-400 cursor-not-allowed'
                  }`}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo size={16} />
                </button>
                <button
                  onClick={redo}
                  disabled={!canRedo}
                  className={`p-2 rounded-md transition ${
                    canRedo
                      ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      : 'bg-gray-50 text-gray-400 cursor-not-allowed'
                  }`}
                  title="Redo (Ctrl+Y)"
                >
                  <Redo size={16} />
                </button>
              </div>
              
              {/* Guest Controls */}
              <button
                onClick={() => setIsGuestModalOpen(true)}
                className="flex items-center space-x-2 px-3 py-2 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition"
              >
                <Users size={16} />
                <span>Manage Guests</span>
              </button>
              
              {/* Shape Controls */}
              <div className="flex items-center space-x-2">
                <span className="text-sm text-gray-600 mr-2">Add Table:</span>
                <button
                  onClick={() => addItem("square")}
                  className="p-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
                >
                  <Square size={20} />
                </button>
                <button
                  onClick={() => addItem("rectangle")}
                  className="p-2 bg-green-500 text-white rounded-md hover:bg-green-600"
                >
                  <RectangleHorizontal size={20} />
                </button>
                <button
                  onClick={() => addItem("circle")}
                  className="p-2 bg-red-500 text-white rounded-md hover:bg-red-600"
                >
                  <Circle size={20} />
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Canvas - same structure as original App */}
        <main 
          ref={canvasRef}
          className="flex-grow relative overflow-auto bg-gray-200"
        >
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            autoScroll={false}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
          >
            <div
              className="relative"
              style={{
                width: "4000px",
                height: "4000px",
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
              }}
            >
              <div
                className="absolute inset-0 bg-white canvas-background"
                style={{
                  backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
                  backgroundImage:
                    "radial-gradient(circle, #E5E7EB 1px, rgba(0,0,0,0) 1px)",
                }}
              />
              {/* Render tables - same as original but they get room state */}
              {Object.keys(items).map((key: string) => (
                <div key={key}>Table placeholder for {key}</div>
                // Would render DraggableTable here with same props as original
              ))}
            </div>
          </DndContext>
        </main>
      </div>

      {/* Guest Modal - same as original but with room-aware handlers */}
      {/* Would render GuestManagerModal here with room handlers */}
    </div>
  );
}