// Collaborative version of the Wedding Planner App with Durable Objects integration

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
import { useHistory } from "@/lib/useHistory";
import { useCollaboration } from "@/lib/useCollaboration";
import { CollaborationBar } from "@/lib/CollaborationBar";

// Import all the existing components from your original App.tsx
// For now, I'll inline the key ones - you can extract these to separate files later

// DraggableTable Component (same as original)
function DraggableTable({
  id,
  item,
  isDragging,
  isSelected,
  onSelect,
  guestList,
}: DraggableTableProps) {
  const { attributes, listeners, setNodeRef } = useDraggable({ 
    id,
    data: {
      type: 'table',
      tableId: id,
    }
  });
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: `table-${id}`,
    data: {
      type: 'table',
      tableId: id,
    },
  });
  
  const { shape, x, y, name, seats } = item;
  const { width, height, className } = getShapeStyles(shape);
  const seatPositions = calculateSeatPositions(
    shape,
    width,
    height,
    seats.length
  );

  const style: React.CSSProperties = {
    position: "absolute",
    left: x,
    top: y,
    width,
    height,
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(id);
  };

  const combinedRef = useCallback((node: HTMLDivElement) => {
    setNodeRef(node);
    setDroppableRef(node);
  }, [setNodeRef, setDroppableRef]);

  return (
    <div
      ref={combinedRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={handleClick}
      className={`
        ${className} 
        flex items-center justify-center text-white font-bold cursor-grab 
        transition-all duration-200 
        ${
          isDragging
            ? "shadow-2xl z-20 ring-2 ring-indigo-400"
            : "shadow-md z-10"
        }
        ${isSelected ? "ring-4 ring-yellow-400 z-10" : ""}
        ${isOver ? "ring-2 ring-green-400 bg-opacity-90" : ""}
      `}
    >
      {name}
      {seatPositions.map((pos, index) => {
        const seat = seats[index];
        const guest = seat.guestId ? guestList[seat.guestId] : null;
        return (
          <DroppableSeat
            key={`${seat.id}-${seat.guestId || 'empty'}`}
            seatId={seat.id}
            tableId={id}
            seatIndex={index}
            position={pos}
            guest={guest}
          />
        );
      })}
    </div>
  );
}

// DroppableSeat Component (same as original)
function DroppableSeat({ 
  seatId, 
  tableId, 
  seatIndex, 
  position, 
  guest 
}: { 
  seatId: string; 
  tableId: string; 
  seatIndex: number; 
  position: Position; 
  guest: Guest | null; 
}) {
  const { active } = useDndContext();
  
  const isDraggingGuest = !active || 
                         active?.data?.current?.type === 'guest' || 
                         active?.data?.current?.type === 'assigned-guest';
  
  const { setNodeRef, isOver } = useDroppable({
    id: `seat-${seatId}`,
    data: {
      type: 'seat',
      tableId,
      seatIndex,
    },
    disabled: !isDraggingGuest,
  });
  
  const shouldShowDropZone = isDraggingGuest && isOver;
  const dropZoneSize = (SEAT_SIZE * 2) + 8;

  return (
    <div
      ref={setNodeRef}
      style={{
        position: "absolute",
        left: position.x - dropZoneSize / 2,
        top: position.y - dropZoneSize / 2,
        width: dropZoneSize,
        height: dropZoneSize,
      }}
      className={`flex items-center justify-center transition-all duration-200 ${
        shouldShowDropZone ? 'bg-green-200/50 rounded-lg' : ''
      }`}
    >
      <div
        style={{
          width: SEAT_SIZE * 2,
          height: SEAT_SIZE,
        }}
        className={`rounded-sm flex items-center justify-center text-xs text-white font-medium transition-colors px-1 ${
          shouldShowDropZone 
            ? 'bg-green-500 ring-2 ring-green-300 scale-110' 
            : guest 
            ? 'bg-blue-500' 
            : 'bg-gray-400'
        }`}
      >
        {guest ? guest.name : ""}
      </div>
    </div>
  );
}

// Simplified versions of other components for demo purposes
// You can replace these with your full components from the original App.tsx

function DraggableGuest({ guest }: { guest: Guest }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `guest-${guest.id}`,
    data: {
      type: 'guest',
      guest,
    },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`p-3 bg-gray-50 rounded-md border border-gray-200 cursor-grab hover:bg-gray-100 transition-colors select-none ${
        isDragging ? 'opacity-50 shadow-lg z-50' : ''
      }`}
      style={{ touchAction: 'none', userSelect: 'none' }}
    >
      <div className="flex items-center space-x-3 pointer-events-none">
        <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-semibold text-sm">
          {guest.name.charAt(0).toUpperCase()}
        </div>
        <span className="text-gray-700">{guest.name}</span>
      </div>
    </div>
  );
}

function UnassignedGuestsList({ items, guestList }: { items: ItemList; guestList: GuestList }) {
  const [searchTerm, setSearchTerm] = useState("");
  
  const assignedGuestIds = new Set<string>();
  Object.values(items).forEach((table: TableItem) => {
    table.seats.forEach((seat: Seat) => {
      if (seat.guestId) {
        assignedGuestIds.add(seat.guestId);
      }
    });
  });
  
  const unassignedGuests = Object.values(guestList).filter(
    (guest: Guest) => !assignedGuestIds.has(guest.id) && 
      (!searchTerm || guest.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );
  
  return (
    <>
      <div className="mb-4">
        <input
          type="text"
          placeholder="Search unassigned guests..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-sm"
        />
      </div>
      
      <div className="space-y-2">
        {unassignedGuests.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <p>{searchTerm ? 'No matching guests found' : 'All guests have been assigned to tables'}</p>
          </div>
        ) : (
          unassignedGuests.map((guest: Guest) => (
            <DraggableGuest key={guest.id} guest={guest} />
          ))
        )}
      </div>
    </>
  );
}

function SidePanel({
  item,
  onClose,
  items,
  guestList,
}: {
  item: TableItem | null;
  onClose: () => void;
  items: ItemList;
  guestList: GuestList;
}) {
  const handleSidebarMouseDown = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
      e.preventDefault();
    }
  }, []);

  return (
    <div
      className="fixed top-0 right-0 h-full w-[350px] bg-white shadow-lg border-l z-40 sidebar-panel"
      onMouseDown={handleSidebarMouseDown}
    >
      <div className="p-4 flex justify-between items-center border-b">
        <h2 className="text-lg font-bold text-gray-800">
          {item ? "Edit Table" : "Guests"}
        </h2>
        {item && (
          <button
            onClick={onClose}
            className="p-1 rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-800 transition-colors"
          >
            <X size={20} />
          </button>
        )}
      </div>
      {item ? (
        <div className="p-4 space-y-6 overflow-y-auto h-[calc(100vh-65px)]">
          <div className="space-y-4">
            <h3 className="font-semibold text-gray-700">Table Details</h3>
            <div className="text-sm text-gray-600">
              Selected: {item.name} ({item.seats.length} seats)
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-4 overflow-y-auto h-[calc(100vh-65px)]">
          <UnassignedGuestsList items={items} guestList={guestList} />
        </div>
      )}
    </div>
  );
}

// Main Collaborative App Component
export default function CollaborativeApp() {
  // Initialize history with empty state
  const {
    state: { items, guestList, selectedId },
    canUndo,
    canRedo,
    pushState,
    undo,
    redo,
  } = useHistory({
    items: {},
    guestList: {},
    selectedId: null,
  });

  // Collaboration configuration
  const collaborationConfig = {
    serverUrl: import.meta.env.VITE_WEBSOCKET_URL || 'ws://localhost:8787',
    userId: localStorage.getItem('wedding-planner-user-id') || (() => {
      const id = crypto.randomUUID();
      localStorage.setItem('wedding-planner-user-id', id);
      return id;
    })(),
    userName: localStorage.getItem('wedding-planner-user-name') || 'Anonymous User',
    planId: new URLSearchParams(window.location.search).get('planId') || 'default-wedding-plan'
  };

  // Collaboration hook
  const {
    collaborationState,
    syncTable,
    syncDeleteTable,
    syncGuest,
    syncDeleteGuest,
    syncPresence,
    reconnect,
    currentUserId,
    currentUserName
  } = useCollaboration(
    collaborationConfig,
    items,
    guestList,
    (newItems, newGuestList) => {
      pushState({
        items: newItems,
        guestList: newGuestList,
        selectedId,
      });
    }
  );

  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [initialCoordinates, setInitialCoordinates] = useState<Position | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Helper function to update state with history
  const updateState = useCallback((newItems: ItemList, newGuestList: GuestList, newSelectedId: string | null) => {
    pushState({
      items: newItems,
      guestList: newGuestList,
      selectedId: newSelectedId,
    });
  }, [pushState]);

  // Helper function to set selected ID
  const setSelectedId = useCallback((id: string | null) => {
    pushState({
      items,
      guestList,
      selectedId: id,
    });
    // Sync presence update
    syncPresence(id || undefined);
  }, [items, guestList, pushState, syncPresence]);

  // Load state from localStorage on initial render (before collaboration takes over)
  useEffect(() => {
    try {
      const savedItems = localStorage.getItem("floorPlanItems");
      const savedGuests = localStorage.getItem("floorPlanGuests");
      
      if (savedItems || savedGuests) {
        updateState(
          savedItems ? JSON.parse(savedItems) : {},
          savedGuests ? JSON.parse(savedGuests) : {},
          null
        );
      }
    } catch (error) {
      console.error("Error loading data from localStorage", error);
    }
  }, [updateState]);

  // Sync changes to collaboration server
  useEffect(() => {
    if (Object.keys(items).length > 0) {
      Object.values(items).forEach(table => {
        syncTable(table);
      });
    }
  }, [items, syncTable]);

  useEffect(() => {
    if (Object.keys(guestList).length > 0) {
      Object.values(guestList).forEach(guest => {
        syncGuest(guest);
      });
    }
  }, [guestList, syncGuest]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const addItem = useCallback((shape: TableShape) => {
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
    const newItems = { ...items, [id]: newItem };
    updateState(newItems, guestList, id);
    setLastAddedId(id);
  }, [items, guestList, updateState, lastAddedId]);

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
    
    const newItems = {
      ...items,
      [active.id as string]: {
        ...items[active.id as string],
        x: finalX,
        y: finalY,
      },
    };
    
    pushState({
      items: newItems,
      guestList,
      selectedId,
    });
  };

  const handleDragEnd = ({ active, over, delta }: DragEndEvent) => {
    setActiveId(null);
    
    // Handle guest assignments (simplified for demo)
    if (active.data?.current?.type === 'guest' && over?.data?.current?.type === 'seat') {
      const guest = active.data.current.guest;
      const seatIndex = over.data.current.seatIndex;
      const tableId = over.data.current.tableId;
      
      if (guest && typeof seatIndex === 'number' && typeof tableId === 'string') {
        const currentItem = items[tableId];
        if (currentItem) {
          const newSeats = [...currentItem.seats];
          newSeats[seatIndex] = { ...newSeats[seatIndex], guestId: guest.id };
          const newItems = { ...items, [tableId]: { ...currentItem, seats: newSeats } };
          updateState(newItems, guestList, selectedId);
        }
      }
      return;
    }
    
    // Handle table drag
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
    const newItems = {
      ...items,
      [active.id as string]: {
        ...items[active.id as string],
        x: finalX,
        y: finalY,
      },
    };
    updateState(newItems, guestList, selectedId);
    setInitialCoordinates(null);
  };

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.1, 2));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.1, 0.25));

  const selectedItem = selectedId ? items[selectedId] : null;
  
  const draggedGuest = activeId?.startsWith('guest-') 
    ? Object.values(guestList).find(guest => `guest-${guest.id}` === activeId)
    : null;
  
  const draggedTable = activeId && !activeId.startsWith('guest-')
    ? items[activeId]
    : null;

  return (
    <div className="h-screen font-sans bg-gray-50 overflow-hidden">
      <div
        className="h-full flex flex-col transition-all duration-300 ease-in-out"
        style={{ marginRight: isSidebarVisible ? "350px" : "0px" }}
      >
        {/* Header & Toolbar */}
        <header className="bg-white border-b border-gray-200 p-4 shadow-sm z-30 flex-shrink-0">
          <div className="max-w-7xl mx-auto flex justify-between items-center flex-wrap gap-4">
            <h1 className="text-xl font-bold text-gray-800">Wedding Planner (Collaborative)</h1>
            <div className="flex items-center space-x-8">
              {/* Collaboration Status */}
              <CollaborationBar
                collaborationState={collaborationState}
                currentUserId={currentUserId}
                currentUserName={currentUserName}
                onReconnect={reconnect}
              />
              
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
              
              <button
                onClick={() => setIsSidebarVisible(!isSidebarVisible)}
                className="p-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition"
                title={isSidebarVisible ? "Hide sidebar" : "Show sidebar"}
              >
                {isSidebarVisible ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Canvas */}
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
              onClick={(e) => {
                if (!isPanning && e.target === e.currentTarget) {
                  setSelectedId(null);
                }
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
              {Object.keys(items).map((key: string) => (
                <DraggableTable
                  key={key}
                  id={key}
                  item={items[key]}
                  isDragging={activeId === key}
                  isSelected={selectedId === key}
                  onSelect={setSelectedId}
                  guestList={guestList}
                />
              ))}
            </div>
            
            <DragOverlay>
              {draggedGuest ? (
                <div className="p-3 bg-indigo-100 rounded-md border-2 border-indigo-300 shadow-lg">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-indigo-200 rounded-full flex items-center justify-center text-indigo-700 font-semibold text-sm">
                      {draggedGuest.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-indigo-700 font-medium">{draggedGuest.name}</span>
                  </div>
                </div>
              ) : draggedTable ? (
                <div 
                  className="opacity-70 bg-blue-500 text-white rounded-lg shadow-lg border-2 border-blue-400 px-4 py-2 font-bold text-center pointer-events-none"
                  style={{
                    minWidth: '100px',
                    minHeight: '60px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {draggedTable.name}
                </div>
              ) : null}
            </DragOverlay>
            
            {isSidebarVisible && (
              <SidePanel
                item={selectedItem}
                onClose={() => setSelectedId(null)}
                items={items}
                guestList={guestList}
              />
            )}
          </DndContext>
        </main>
      </div>
    </div>
  );
}