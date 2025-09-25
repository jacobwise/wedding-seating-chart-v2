import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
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
  ArrowLeft,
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
import { dbUtils } from "@/db";

// --- UI Components ---

// DraggableTable Component: Renders the individual shapes and their seats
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

  // Combine refs for both draggable and droppable functionality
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

// DraggableAssignedGuest: A draggable guest in the sidebar
function DraggableAssignedGuest({ guest, seatIndex }: { guest: Guest; seatIndex: number }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `assigned-guest-${guest.id}-seat-${seatIndex}`,
    data: {
      type: 'assigned-guest',
      guest,
      seatIndex,
    },
  });

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Prevent event bubbling that might trigger panning
    e.stopPropagation();
  }, []);

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onMouseDown={handleMouseDown}
      className={`flex items-center space-x-2 p-2 bg-indigo-50 rounded-md border border-indigo-200 cursor-grab hover:bg-indigo-100 transition-colors ${
        isDragging ? 'opacity-50 shadow-lg' : ''
      }`}
      style={{ 
        touchAction: 'none',
        userSelect: 'none',
      }}
    >
      <div className="w-6 h-6 bg-indigo-200 rounded-full flex items-center justify-center text-indigo-700 font-semibold text-xs">
        {guest.name.charAt(0).toUpperCase()}
      </div>
      <span className="text-indigo-700 font-medium text-sm pointer-events-none">{guest.name}</span>
    </div>
  );
}

// DroppableGuestSelector: A droppable zone for guest selectors
function DroppableGuestSelector({ 
  seatIndex, 
  assignedGuest, 
  onAssign, 
  onClear, 
  guestList 
}: { 
  seatIndex: number; 
  assignedGuest: Guest | null; 
  onAssign: (guestId: string) => void; 
  onClear: () => void; 
  guestList: GuestList; 
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `guest-slot-${seatIndex}`,
    data: {
      type: 'guest-slot',
      seatIndex,
    },
  });

  const [isOpen, setIsOpen] = useState(false);

  return (
    <div
      ref={setNodeRef}
      className={`relative transition-all duration-200 ${
        isOver ? 'bg-green-50 rounded-md p-1' : ''
      }`}
    >
      <div className="flex items-center space-x-2">
        <label className="text-sm text-gray-600 whitespace-nowrap w-20">
          Seat {seatIndex + 1}:
        </label>
        
        {assignedGuest ? (
          <div className="flex items-center space-x-2 flex-grow">
            <DraggableAssignedGuest guest={assignedGuest} seatIndex={seatIndex} />
            <button
              onClick={onClear}
              className="p-1 rounded-full hover:bg-gray-200 text-gray-500 hover:text-gray-700"
              aria-label="Clear guest"
            >
              <X size={14} />
            </button>
          </div>
        ) : (
          <div className="flex-grow">
            <GuestSelector
              id={`guest-selector-seat-${seatIndex}`}
              guestList={guestList}
              assignedGuestId={null}
              isOpen={isOpen}
              onToggle={() => setIsOpen(!isOpen)}
              onAssign={(guestId: string) => {
                onAssign(guestId);
                setIsOpen(false);
              }}
              onClear={() => {}}
            />
          </div>
        )}
      </div>
      
      {isOver && (
        <div className="absolute inset-0 border-2 border-green-400 border-dashed rounded-md pointer-events-none" />
      )}
    </div>
  );
}

// GuestSelector: A dropdown with search for assigning guests
function GuestSelector({
  id,
  guestList,
  assignedGuestId,
  onAssign,
  onClear,
  isOpen,
  onToggle,
}: GuestSelectorProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const assignedGuest = assignedGuestId ? guestList[assignedGuestId] : null;

  const availableGuests = useMemo(() => {
    return Object.values(guestList).filter(
      (guest: Guest) =>
        !searchTerm ||
        guest.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [guestList, searchTerm]);

  const handleSelect = (guestId: string) => {
    onAssign(guestId);
  };

  // When a dropdown is closed, reset its internal state.
  useEffect(() => {
    if (!isOpen) {
      setSearchTerm("");
      setHighlightedIndex(-1);
    }
  }, [isOpen]);

  // Scroll to highlighted item
  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && listRef.current) {
      const highlightedItem = listRef.current.children[
        highlightedIndex
      ] as HTMLElement;
      if (highlightedItem) {
        highlightedItem.scrollIntoView({ block: "nearest" });
      }
    }
  }, [highlightedIndex, isOpen]);

  // Reset highlighted index when search term changes
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [searchTerm]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onToggle();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % availableGuests.length);
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex(
          (prev) => (prev - 1 + availableGuests.length) % availableGuests.length
        );
        break;
      case "Enter":
        e.preventDefault();
        if (highlightedIndex >= 0 && availableGuests[highlightedIndex]) {
          handleSelect(availableGuests[highlightedIndex].id);
        }
        break;
      case "Escape":
        e.preventDefault();
        onToggle();
        break;
    }
  };

  const handleBlur = (e: React.FocusEvent) => {
    if (
      isOpen &&
      containerRef.current &&
      !containerRef.current.contains(e.relatedTarget as Node)
    ) {
      onToggle();
    }
  };

  return (
    <div
      className="relative w-full"
      ref={containerRef}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    >
      <div
        id={id}
        role="button"
        tabIndex={0}
        onClick={onToggle}
        className="w-full px-2 py-1 border border-gray-300 rounded-md shadow-sm bg-white cursor-pointer flex justify-between items-center text-left focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <span>
          {assignedGuest ? (
            assignedGuest.name
          ) : (
            <span className="text-gray-400">Empty</span>
          )}
        </span>
        {assignedGuest && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            className="p-0.5 rounded-full hover:bg-gray-200"
            aria-label="Clear guest"
          >
            <X size={12} />
          </button>
        )}
      </div>
      {isOpen && (
        <div className="absolute z-10 top-full mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-40 overflow-y-auto">
          <input
            type="text"
            placeholder="Search guests..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-2 py-1 border-b"
            autoFocus
          />
          <ul ref={listRef}>
            {availableGuests.map((guest: Guest, index: number) => (
              <li
                key={guest.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(guest.id)}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={`px-2 py-1 cursor-pointer ${
                  highlightedIndex === index
                    ? "bg-indigo-100"
                    : "hover:bg-indigo-100"
                }`}
              >
                {guest.name}
              </li>
            ))}
            {availableGuests.length === 0 && (
              <li className="px-2 py-1 text-gray-500">No guests found.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// DroppableSeat Component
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
  // Use the drag context to check what's being dragged BEFORE creating droppable
  const { active } = useDndContext();
  
  // Check if we're dragging a guest (not a table)
  const isDraggingGuest = !active || 
                         active?.data?.current?.type === 'guest' || 
                         active?.data?.current?.type === 'assigned-guest';
  
  // Only create droppable zone if we're dragging guests or nothing
  const { setNodeRef, isOver } = useDroppable({
    id: `seat-${seatId}`,
    data: {
      type: 'seat',
      tableId,
      seatIndex,
    },
    disabled: !isDraggingGuest, // This should disable the drop zone for table drags
  });
  
  // Only show drop zone effects when dragging guests
  const shouldShowDropZone = isDraggingGuest && isOver;

  // Larger drop zone for better targeting
  const dropZoneSize = (SEAT_SIZE * 2) + 8; // Add 4px padding on each side, account for wider seats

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
      {/* Visual seat indicator */}
      <div
        style={{
          width: SEAT_SIZE * 2, // Make seats wider to accommodate names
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

// DraggableGuest Component
function DraggableGuest({ guest }: { guest: Guest }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `guest-${guest.id}`,
    data: {
      type: 'guest',
      guest,
    },
  });


  const handleMouseDown = (e: React.MouseEvent) => {
    // Prevent default to avoid browser's native drag and prevent panning
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onMouseDown={handleMouseDown}
      className={`p-3 bg-gray-50 rounded-md border border-gray-200 cursor-grab hover:bg-gray-100 transition-colors select-none ${
        isDragging ? 'opacity-50 shadow-lg z-50' : ''
      }`}
      style={{ 
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        MozUserSelect: 'none',
        msUserSelect: 'none'
      }}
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

// UnassignedGuestsList Component
function UnassignedGuestsList({ items, guestList }: { items: ItemList; guestList: GuestList }) {
  const [searchTerm, setSearchTerm] = useState("");
  
  // Get all assigned guest IDs
  const assignedGuestIds = new Set<string>();
  Object.values(items).forEach((table: TableItem) => {
    table.seats.forEach((seat: Seat) => {
      if (seat.guestId) {
        assignedGuestIds.add(seat.guestId);
      }
    });
  });
  
  // Filter unassigned guests and apply search
  const unassignedGuests = Object.values(guestList).filter(
    (guest: Guest) => !assignedGuestIds.has(guest.id) && 
      (!searchTerm || guest.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );
  
  
  return (
    <>
      {/* Search Bar */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Search unassigned guests..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-sm"
        />
      </div>
      
      {/* Guest List */}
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

// AssignedGuestsList Component
function AssignedGuestsList({ items, guestList, onGuestClick }: { items: ItemList; guestList: GuestList; onGuestClick?: (tableId: string) => void }) {
  const [searchTerm, setSearchTerm] = useState("");
  
  // Get all assigned guests with their table information
  const assignedGuestsWithTables: Array<{ guest: Guest; tableName: string; tableId: string; seatIndex: number }> = [];
  
  Object.values(items).forEach((table: TableItem) => {
    table.seats.forEach((seat: Seat, seatIndex: number) => {
      if (seat.guestId && guestList[seat.guestId]) {
        assignedGuestsWithTables.push({
          guest: guestList[seat.guestId],
          tableName: table.name,
          tableId: table.id,
          seatIndex
        });
      }
    });
  });
  
  // Filter assigned guests based on search term
  const filteredAssignedGuests = assignedGuestsWithTables.filter(
    ({ guest, tableName }) => 
      !searchTerm || 
      guest.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tableName.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  return (
    <>
      {/* Search Bar */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Search assigned guests or tables..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-sm"
        />
      </div>
      
      {/* Guest List */}
      <div className="space-y-2">
        {filteredAssignedGuests.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <p>{searchTerm ? 'No matching guests found' : 'No guests have been assigned to tables yet'}</p>
          </div>
        ) : (
          filteredAssignedGuests.map(({ guest, tableName, tableId, seatIndex }) => (
            <div 
              key={`${guest.id}-${tableName}`} 
              className="p-3 bg-gray-50 rounded-md border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors"
              onClick={() => onGuestClick?.(tableId)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-semibold text-sm">
                    {guest.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-gray-700 font-medium">{guest.name}</div>
                    <div className="text-sm text-gray-500">
                      {tableName} • Seat {seatIndex + 1}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}

// GuestTabs Component: Renders tabs for unassigned and assigned guests
function GuestTabs({ items, guestList, onGuestClick }: { items: ItemList; guestList: GuestList; onGuestClick?: (tableId: string) => void }) {
  const [activeTab, setActiveTab] = useState<'unassigned' | 'assigned'>('unassigned');
  
  return (
    <div className="p-4 space-y-4 overflow-y-auto h-[calc(100vh-65px)]">
      {/* Tab Headers */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab('unassigned')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'unassigned'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          Unassigned Guests
        </button>
        <button
          onClick={() => setActiveTab('assigned')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'assigned'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          Assigned Guests
        </button>
      </div>
      
      {/* Tab Content */}
      <div className="mt-4">
        {activeTab === 'unassigned' ? (
          <div>
            {/* <div className="text-center mb-6">
              <p className="text-lg font-semibold text-gray-700 mb-2">Unassigned Guests</p>
              <p className="text-sm text-gray-500">Drag guests to table seats to assign them</p>
            </div> */}
            <UnassignedGuestsList items={items} guestList={guestList} />
          </div>
        ) : (
          <div>
            {/* <div className="text-center mb-6">
              <p className="text-lg font-semibold text-gray-700 mb-2">Assigned Guests</p>
              <p className="text-sm text-gray-500">Search to find guests and see their table assignments</p>
            </div> */}
            <AssignedGuestsList items={items} guestList={guestList} onGuestClick={onGuestClick} />
          </div>
        )}
      </div>
    </div>
  );
}

// SidePanel Component: Renders the editing UI for a selected table
function SidePanel({
  item,
  onClose,
  onNameChange,
  onSeatChange,
  onDelete,
  guestList,
  onAssignGuest,
  items,
  onGuestClick,
}: SidePanelProps & { items: ItemList; onGuestClick?: (tableId: string) => void }) {
  
  // Prevent any mouse events in the sidebar from bubbling up to the canvas
  const handleSidebarMouseDown = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    // Only prevent default for non-input elements to avoid interfering with form controls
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
          {/* Table Details */}

          <div className="space-y-4">
            <h3 className="font-semibold text-gray-700">Table Details</h3>

            <div className="flex items-center space-x-2">
              <label
                htmlFor="shapeName"
                className="text-sm font-medium text-gray-700 w-16"
              >
                Name:
              </label>
              <input
                id="shapeName"
                type="text"
                value={item.name}
                onChange={onNameChange}
                className="w-full px-2 py-1 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
            <div className="flex items-center space-x-2">
              <label
                htmlFor="seatCount"
                className="text-sm font-medium text-gray-700 w-16"
              >
                Seats:
              </label>
              <input
                id="seatCount"
                type="number"
                min="0"
                value={item.seats.length}
                onChange={onSeatChange}
                className="w-full px-2 py-1 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
          </div>
          {/* Guest List */}
          <div className="space-y-4">
            <h3 className="font-semibold text-gray-700 flex items-center">
              <User size={16} className="mr-2" /> Guest List
            </h3>
            <div className="space-y-3">
              {item.seats.map((seat: Seat, index: number) => {
                const assignedGuest = seat.guestId ? guestList[seat.guestId] : null;
                return (
                  <DroppableGuestSelector
                    key={seat.id}
                    seatIndex={index}
                    assignedGuest={assignedGuest}
                    onAssign={(guestId: string) => onAssignGuest(index, guestId)}
                    onClear={() => onAssignGuest(index, null)}
                    guestList={guestList}
                  />
                );
              })}
              {item && (
                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => onDelete(item.id)}
                    className="flex items-center space-x-2 px-3 py-2 text-xs bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors"
                    title="Delete this table"
                  >
                    <Trash2 size={16} />
                    <span>Delete Table</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <GuestTabs items={items} guestList={guestList} onGuestClick={onGuestClick} />
      )}
    </div>
  );
}


// GuestManagerModal Component
function GuestManagerModal({
  isOpen,
  onClose,
  guestList,
  onAddGuest,
  onDeleteGuest,
  onImportGuests,
}: GuestManagerModalProps) {
  const [newGuestName, setNewGuestName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleAddGuest = () => {
    if (newGuestName.trim()) {
      onAddGuest(newGuestName.trim());
      setNewGuestName("");
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;
      
      // Split by lines and remove the header row
      const lines = text.split("\n").slice(1);
      const importedNames: string[] = [];

      lines.forEach((line: string) => {
        // Split each line by commas
        const columns = line.split(",");
        
        // Ensure the line has enough columns to prevent errors
        if (columns.length > 2) {
            // Get First Name from the second column (index 1)
            const firstName = columns[1]?.trim();
            // Get Last Name from the third column (index 2)
            const lastName = columns[2]?.trim();

            // If both first and last name exist, combine them
            if (firstName && lastName) {
                importedNames.push(`${firstName} ${lastName}`);
            }
        }
      });
      
      onImportGuests(importedNames);
    };
    reader.readAsText(file);
    
    // Reset the file input so the user can upload the same file again
    if (event.target) event.target.value = "";
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
        <div className="p-4 flex justify-between items-center border-b">
          <h2 className="text-lg font-bold text-gray-800">Manage Guests</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-gray-500 hover:bg-gray-200"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div className="flex space-x-2">
            <input
              type="text"
              placeholder="Add new guest name"
              value={newGuestName}
              onChange={(e) => setNewGuestName(e.target.value)}
              className="flex-grow px-2 py-1 border rounded-md"
              onKeyDown={(e) => e.key === "Enter" && handleAddGuest()}
            />
            <button
              onClick={handleAddGuest}
              className="px-4 py-1 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
            >
              Add
            </button>
            <button
              onClick={handleImportClick}
              title="Import from CSV"
              className="px-3 py-1 bg-gray-600 text-white rounded-md hover:bg-gray-700 flex items-center"
            >
              <Upload size={16} />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              accept=".csv"
            />
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto border rounded-md p-2">
            {Object.values(guestList).length > 0 ? (
              Object.values(guestList).map((guest: Guest) => (
                <div
                  key={guest.id}
                  className="flex justify-between items-center p-2 bg-gray-50 rounded-md"
                >
                  <span>{guest.name}</span>
                  <button
                    onClick={() => onDeleteGuest(guest.id)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-gray-500 text-center py-4">
                No guests added yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Main App Component ---
export default function App() {
  const { id: floorPlanId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  // Initialize history with empty state
  const {
    state,
    canUndo,
    canRedo,
    pushState,
    undo,
    redo,
  } = useHistory({
    items: {},
    guestList: {},
    selectedId: null,
  }, floorPlanId || '');

  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [initialCoordinates, setInitialCoordinates] = useState<Position | null>(
    null
  );
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [floorPlanName, setFloorPlanName] = useState('Floor Plan');
  const [loading, setLoading] = useState(true);

  // Helper function to update state with history
  const updateState = useCallback((newItems: ItemList, newGuestList: GuestList, newSelectedId: string | null) => {
    pushState({
      items: newItems,
      guestList: newGuestList,
      selectedId: newSelectedId,
    });
  }, [pushState]);

  // State for temporary drag updates (not saved to history)
  const [dragState, setDragState] = useState<{ items: ItemList; isDragging: boolean }>({ 
    items: {}, 
    isDragging: false 
  });

  // Use drag state during dragging, otherwise use history state
  const items = dragState.isDragging ? dragState.items : state.items;
  const guestList = state.guestList;
  const selectedId = state.selectedId;

  // Helper function to set selected ID without affecting history
  const setSelectedId = useCallback((id: string | null) => {
    pushState({
      items,
      guestList,
      selectedId: id,
    });
  }, [items, guestList, pushState]);

  // Function to zoom to fit all tables
  const zoomToFitTables = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || Object.keys(items).length === 0) return;

    // Calculate bounds of all tables
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    Object.values(items).forEach((table: TableItem) => {
      const { width, height } = getShapeStyles(table.shape);
      const seatBuffer = (SEAT_OFFSET + SEAT_SIZE) * 2; // Buffer for seats around table
      
      minX = Math.min(minX, table.x - seatBuffer);
      minY = Math.min(minY, table.y - seatBuffer);
      maxX = Math.max(maxX, table.x + width + seatBuffer);
      maxY = Math.max(maxY, table.y + height + seatBuffer);
    });

    // Add some padding around all tables
    const padding = 100;
    minX -= padding;
    minY -= padding;
    maxX += padding;
    maxY += padding;

    // Get canvas dimensions
    const canvasRect = canvas.getBoundingClientRect();
    const availableWidth = canvasRect.width;
    const availableHeight = canvasRect.height;

    // Calculate the bounds
    const contentWidth = maxX - minX;
    const contentHeight = maxY - minY;

    // Calculate zoom to fit both width and height
    const zoomX = availableWidth / contentWidth;
    const zoomY = availableHeight / contentHeight;
    const newZoom = Math.min(Math.min(zoomX, zoomY), 1); // Don't zoom in beyond 100%

    // Set the zoom
    setZoom(newZoom);

    // Calculate center position for the content
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    // Calculate scroll position to center the content
    const scrollLeft = (centerX * newZoom) - (availableWidth / 2);
    const scrollTop = (centerY * newZoom) - (availableHeight / 2);

    // Use setTimeout to ensure zoom has been applied before scrolling
    setTimeout(() => {
      canvas.scrollTo({
        left: Math.max(0, scrollLeft),
        top: Math.max(0, scrollTop),
        behavior: 'smooth'
      });
    }, 50);
  }, [items, setZoom]);

  // Function to pan to and center on a table
  const panToTable = useCallback((tableId: string) => {
    const table = items[tableId];
    const canvas = canvasRef.current;
    if (!table || !canvas) return;

    const { width: tableWidth, height: tableHeight } = getShapeStyles(table.shape);
    
    // Calculate the center position of the table
    const tableCenterX = table.x + tableWidth / 2;
    const tableCenterY = table.y + tableHeight / 2;
    
    // Get canvas dimensions
    const canvasRect = canvas.getBoundingClientRect();
    const canvasWidth = canvasRect.width;
    const canvasHeight = canvasRect.height;
    
    // Calculate where to scroll to center the table
    const scrollLeft = (tableCenterX * zoom) - (canvasWidth / 2);
    const scrollTop = (tableCenterY * zoom) - (canvasHeight / 2);
    
    // Animate the scroll
    canvas.scrollTo({
      left: Math.max(0, scrollLeft),
      top: Math.max(0, scrollTop),
      behavior: 'smooth'
    });
    
    // Select the table
    setSelectedId(tableId);
  }, [items, zoom, setSelectedId]);

  // Load floor plan data on initial render
  useEffect(() => {
    const loadData = async () => {
      if (!floorPlanId) {
        navigate('/');
        return;
      }

      try {
        setLoading(true);
        
        // Try to load the specific floor plan
        const floorPlanData = await dbUtils.loadFloorPlan(floorPlanId);
        
        if (floorPlanData) {
          updateState(floorPlanData.items, floorPlanData.guestList, null);
          
          // Get floor plan name
          const floorPlans = await dbUtils.loadFloorPlans();
          const currentPlan = floorPlans.find(plan => plan.id === floorPlanId);
          if (currentPlan) {
            setFloorPlanName(currentPlan.name);
          }
        } else {
          // If floor plan doesn't exist, try to load legacy data and create default plan
          const { items: loadedItems, guestList: loadedGuests } = await dbUtils.loadInitialData();
          
          if (floorPlanId === 'default-floor-plan' && (Object.keys(loadedItems).length > 0 || Object.keys(loadedGuests).length > 0)) {
            updateState(loadedItems, loadedGuests, null);
            setFloorPlanName('My Wedding Floor Plan');
          } else {
            // Create empty floor plan
            await dbUtils.saveFloorPlan(floorPlanId, 'New Floor Plan', {}, {});
            updateState({}, {}, null);
            setFloorPlanName('New Floor Plan');
          }
        }
      } catch (error) {
        console.error("Failed to load floor plan:", error);
        // Fallback to localStorage if database fails
        try {
          const savedItems = localStorage.getItem("floorPlanItems");
          const savedGuests = localStorage.getItem("floorPlanGuests");
          
          if (savedItems || savedGuests) {
            updateState(
              savedItems ? JSON.parse(savedItems) : {},
              savedGuests ? JSON.parse(savedGuests) : {},
              null
            );
            console.log("Data loaded from localStorage as fallback");
          }
        } catch (localStorageError) {
          console.error("Failed to load from localStorage fallback:", localStorageError);
        }
      } finally {
        setLoading(false);
      }
    };
    
    loadData();
  }, [floorPlanId, navigate, updateState]);

  // Save floor plan to database whenever it changes (debounced)
  useEffect(() => {
    const saveData = async () => {
      if (!floorPlanId || loading) return;
      
      try {
        await dbUtils.saveFloorPlan(floorPlanId, floorPlanName, items, guestList);
      } catch (error) {
        console.error("Failed to save floor plan to database:", error);
        // Fallback to localStorage if database fails
        try {
          if (Object.keys(items).length > 0) {
            localStorage.setItem("floorPlanItems", JSON.stringify(items));
          }
          if (Object.keys(guestList).length > 0) {
            localStorage.setItem("floorPlanGuests", JSON.stringify(guestList));
          }
          console.log("Data saved to localStorage as fallback");
        } catch (localStorageError) {
          console.error("Failed to save to localStorage fallback:", localStorageError);
        }
      }
    };

    // Only save if we have data and we're not in initial loading state
    if (!loading && floorPlanId && (Object.keys(items).length > 0 || Object.keys(guestList).length > 0)) {
      // Debounce saves to avoid excessive database writes
      const timeoutId = setTimeout(saveData, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [items, guestList, floorPlanId, floorPlanName, loading]);

  // Zoom to fit all tables after initial load and when items change
  useEffect(() => {
    // Small delay to ensure DOM is ready
    const timer = setTimeout(() => {
      zoomToFitTables();
    }, 100);

    return () => clearTimeout(timer);
  }, [zoomToFitTables]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // 5px movement required to start dragging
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
    
    // Only handle table drags, not guest drags
    if (active.data?.current?.type !== 'guest' && active.data?.current?.type !== 'assigned-guest') {
      setSelectedId(active.id as string);
      setInitialCoordinates({
        x: items[active.id as string].x,
        y: items[active.id as string].y,
      });
    }
  };

  const handleDragMove = ({ active, delta }: DragMoveEvent) => {
    // Only handle table drags, not guest drags
    if (!initialCoordinates || !delta || 
        active.data?.current?.type === 'guest' || 
        active.data?.current?.type === 'assigned-guest') return;
    
    const newX = initialCoordinates.x + delta.x / zoom;
    const newY = initialCoordinates.y + delta.y / zoom;
    const finalX = Math.round(newX / GRID_SIZE) * GRID_SIZE;
    const finalY = Math.round(newY / GRID_SIZE) * GRID_SIZE;
    // Don't save to history during drag - only on drag end
    const newItems = {
      ...items,
      [active.id as string]: {
        ...items[active.id as string],
        x: finalX,
        y: finalY,
      },
    };
    // Temporarily update without history for smooth dragging
    setDragState({
      items: newItems,
      isDragging: true
    });
  };

  const handleDragEnd = ({ active, over, delta }: DragEndEvent & { over?: { data?: { current?: { type?: string; seatIndex?: number; tableId?: string } } } }) => {
    
    setActiveId(null);
    
    // Reset drag state - stop using temporary drag items
    setDragState({ items: {}, isDragging: false });
    
    // Handle guest drag to table (from unassigned list) - assign to next available seat
    if (active.data?.current?.type === 'guest' && over?.data?.current?.type === 'table') {
      const guest = active.data.current.guest;
      const tableId = over.data.current.tableId;
      
      // Type guard to ensure we have the required data
      if (guest && typeof tableId === 'string') {
        const currentItem = items[tableId];
        if (currentItem) {
          // Find the first available seat
          const availableSeatIndex = currentItem.seats.findIndex(seat => !seat.guestId);
          
          if (availableSeatIndex !== -1) {
            // Assign guest to the first available seat
            const newSeats = [...currentItem.seats];
            newSeats[availableSeatIndex] = { ...newSeats[availableSeatIndex], guestId: guest.id };
            const newItems = { ...items, [tableId]: { ...currentItem, seats: newSeats } };
            updateState(newItems, guestList, selectedId);
          }
          // If no available seats, do nothing (could show a message in the future)
        }
      }
      return;
    }

    // Handle guest drag to seat (from unassigned list)
    if (active.data?.current?.type === 'guest' && over?.data?.current?.type === 'seat') {
      const guest = active.data.current.guest;
      const seatIndex = over.data.current.seatIndex;
      const tableId = over.data.current.tableId;
      
      // Type guard to ensure we have the required data
      if (guest && typeof seatIndex === 'number' && typeof tableId === 'string') {
        // Assign guest to seat - preserve current selection instead of selecting the table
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

    // Handle assigned guest drag to guest slot (rearranging within sidebar)
    if (active.data?.current?.type === 'assigned-guest' && over?.data?.current?.type === 'guest-slot') {
      const guest = active.data.current.guest;
      const fromSeatIndex = active.data.current.seatIndex;
      const toSeatIndex = over.data.current.seatIndex;
      
      // Type guard and prevent self-drop
      if (guest && typeof fromSeatIndex === 'number' && typeof toSeatIndex === 'number' && fromSeatIndex !== toSeatIndex && selectedId) {
        const currentItem = items[selectedId];
        if (currentItem) {
          const newSeats = [...currentItem.seats];
          
          // Get the guest currently in the target seat (if any)
          const targetGuest = newSeats[toSeatIndex].guestId;
          
          // Swap the guests
          newSeats[fromSeatIndex] = { ...newSeats[fromSeatIndex], guestId: targetGuest };
          newSeats[toSeatIndex] = { ...newSeats[toSeatIndex], guestId: guest.id };
          
          const newItems = { ...items, [selectedId]: { ...currentItem, seats: newSeats } };
          updateState(newItems, guestList, selectedId);
        }
      }
      return;
    }

    // Handle assigned guest drag to table (from sidebar to canvas) - assign to next available seat
    if (active.data?.current?.type === 'assigned-guest' && over?.data?.current?.type === 'table') {
      const guest = active.data.current.guest;
      const fromSeatIndex = active.data.current.seatIndex;
      const tableId = over.data.current.tableId;
      
      // Type guard
      if (guest && typeof fromSeatIndex === 'number' && typeof tableId === 'string' && selectedId) {
        const fromTable = items[selectedId];
        const toTable = items[tableId];
        
        if (fromTable && toTable) {
          const newItems = { ...items };
          
          if (selectedId === tableId) {
            // Same table - find next available seat
            const availableSeatIndex = toTable.seats.findIndex((seat, index) => !seat.guestId && index !== fromSeatIndex);
            
            if (availableSeatIndex !== -1) {
              // Move guest to next available seat
              const newSeats = [...fromTable.seats];
              newSeats[fromSeatIndex] = { ...newSeats[fromSeatIndex], guestId: null };
              newSeats[availableSeatIndex] = { ...newSeats[availableSeatIndex], guestId: guest.id };
              newItems[selectedId] = { ...fromTable, seats: newSeats };
            }
          } else {
            // Different tables - move guest to next available seat
            const availableSeatIndex = toTable.seats.findIndex(seat => !seat.guestId);
            
            if (availableSeatIndex !== -1) {
              const fromSeats = [...fromTable.seats];
              const toSeats = [...toTable.seats];
              
              fromSeats[fromSeatIndex] = { ...fromSeats[fromSeatIndex], guestId: null };
              toSeats[availableSeatIndex] = { ...toSeats[availableSeatIndex], guestId: guest.id };
              
              newItems[selectedId] = { ...fromTable, seats: fromSeats };
              newItems[tableId] = { ...toTable, seats: toSeats };
            }
          }
          
          updateState(newItems, guestList, selectedId);
        }
      }
      return;
    }

    // Handle assigned guest drag to seat (from sidebar to canvas)
    if (active.data?.current?.type === 'assigned-guest' && over?.data?.current?.type === 'seat') {
      const guest = active.data.current.guest;
      const fromSeatIndex = active.data.current.seatIndex;
      const toSeatIndex = over.data.current.seatIndex;
      const tableId = over.data.current.tableId;
      
      // Type guard
      if (guest && typeof fromSeatIndex === 'number' && typeof toSeatIndex === 'number' && typeof tableId === 'string' && selectedId) {
        const fromTable = items[selectedId];
        const toTable = items[tableId];
        
        if (fromTable && toTable) {
          const newItems = { ...items };
          
          if (selectedId === tableId) {
            // Same table - swap guests
            const newSeats = [...fromTable.seats];
            const targetGuest = newSeats[toSeatIndex].guestId;
            newSeats[fromSeatIndex] = { ...newSeats[fromSeatIndex], guestId: targetGuest };
            newSeats[toSeatIndex] = { ...newSeats[toSeatIndex], guestId: guest.id };
            newItems[selectedId] = { ...fromTable, seats: newSeats };
          } else {
            // Different tables - move guest
            const fromSeats = [...fromTable.seats];
            const toSeats = [...toTable.seats];
            const targetGuest = toSeats[toSeatIndex].guestId;
            
            fromSeats[fromSeatIndex] = { ...fromSeats[fromSeatIndex], guestId: targetGuest };
            toSeats[toSeatIndex] = { ...toSeats[toSeatIndex], guestId: guest.id };
            
            newItems[selectedId] = { ...fromTable, seats: fromSeats };
            newItems[tableId] = { ...toTable, seats: toSeats };
          }
          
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

  const handleNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId || !items[selectedId]) return;
    const newItems = {
      ...items,
      [selectedId]: { ...items[selectedId], name: e.target.value },
    };
    updateState(newItems, guestList, selectedId);
  }, [selectedId, items, guestList, updateState]);

  const handleSeatChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    console.log({selectedId})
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
    const newItems = { ...items, [selectedId]: { ...currentItem, seats: newSeats } };
    updateState(newItems, guestList, selectedId);
  }, [selectedId, items, guestList, updateState]);

  const handleAssignGuest = useCallback((seatIndex: number, guestId: string | null) => {
    if (!selectedId || !items[selectedId]) return;
    const currentItem = items[selectedId];
    const newSeats = [...currentItem.seats];
    newSeats[seatIndex] = { ...newSeats[seatIndex], guestId: guestId };
    const newItems = { ...items, [selectedId]: { ...currentItem, seats: newSeats } };
    updateState(newItems, guestList, selectedId);
  }, [selectedId, items, guestList, updateState]);

  const handleAddGuest = useCallback((name: string) => {
    const id = uuidv4();
    const newGuest: Guest = { id, name };
    const newGuestList = { ...guestList, [id]: newGuest };
    updateState(items, newGuestList, selectedId);
  }, [items, guestList, selectedId, updateState]);

  const handleImportGuests = useCallback((guestNames: string[]) => {
    const existingNames = new Set(
      Object.values(guestList).map((g: Guest) => g.name.toLowerCase())
    );
    const newGuests: GuestList = {};
    guestNames.forEach((name: string) => {
      if (name && !existingNames.has(name.toLowerCase())) {
        const id = uuidv4();
        newGuests[id] = { id, name };
        existingNames.add(name.toLowerCase()); // Add to set to prevent duplicates within the same import
      }
    });
    const newGuestList = { ...guestList, ...newGuests };
    updateState(items, newGuestList, selectedId);
  }, [guestList, items, selectedId, updateState]);

  const handleDeleteGuest = useCallback((guestId: string) => {
    // Remove guest from guest list
    const newGuestList = { ...guestList };
    delete newGuestList[guestId];
    
    // Unassign guest from all seats
    const newItems = { ...items };
    for (const itemId in newItems) {
      newItems[itemId].seats = newItems[itemId].seats.map((seat: Seat) =>
        seat.guestId === guestId ? { ...seat, guestId: null } : seat
      );
    }
    updateState(newItems, newGuestList, selectedId);
  }, [guestList, items, selectedId, updateState]);

  const handleDeleteTable = useCallback((tableId: string) => {
    // Remove table from items
    const newItems = { ...items };
    delete newItems[tableId];
    
    // Clear selection if the deleted table was selected
    const newSelectedId = selectedId === tableId ? null : selectedId;
    updateState(newItems, guestList, newSelectedId);
  }, [items, guestList, selectedId, updateState]);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.1, 2));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.1, 0.25));

  // Panning handlers
  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    // Don't pan if clicking in sidebar or on sidebar elements
    const isInSidebar = (e.target as Element).closest('.sidebar-panel');
    if (isInSidebar) return;
    
    // Only start panning if the target is the canvas itself (not a child element)
    // and using middle mouse button or Ctrl/Cmd + left click
    const isCanvasTarget = e.target === e.currentTarget || (e.target as Element).closest('.canvas-background');
    
    if (isCanvasTarget && (e.button === 1 || (e.button === 0 && (e.ctrlKey || e.metaKey)))) {
      e.preventDefault();
      e.stopPropagation();
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY });
    }
  }, []);

  // Global mouse handlers for panning - only when panning is active
  useEffect(() => {
    if (!isPanning) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (isPanning && panStart && canvasRef.current) {
        // Check if mouse is over sidebar - if so, don't pan
        const elementUnderMouse = document.elementFromPoint(e.clientX, e.clientY);
        const isOverSidebar = elementUnderMouse?.closest('.sidebar-panel');
        
        if (!isOverSidebar) {
          e.preventDefault();
          const deltaX = e.clientX - panStart.x;
          const deltaY = e.clientY - panStart.y;
          
          canvasRef.current.scrollLeft -= deltaX;
          canvasRef.current.scrollTop -= deltaY;
          
          setPanStart({ x: e.clientX, y: e.clientY });
        }
      }
    };

    const handleMouseUp = () => {
      setIsPanning(false);
      setPanStart(null);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'grabbing';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
    };
  }, [isPanning, panStart]);

  // Keyboard event handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Delete key for deleting selected table
      if (e.key === 'Delete' && selectedId) {
        handleDeleteTable(selectedId);
      }
      
      // Ctrl+Z for undo
      if (e.ctrlKey && e.key === 'z' && !e.shiftKey && canUndo) {
        e.preventDefault();
        undo();
      }
      
      // Ctrl+Y or Ctrl+Shift+Z for redo
      if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'z')) {
        if (canRedo) {
          e.preventDefault();
          redo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, handleDeleteTable, canUndo, canRedo, undo, redo]);

  const selectedItem = selectedId ? items[selectedId] : null;
  
  // Get the dragged item for the overlay
  const draggedGuest = activeId?.startsWith('guest-') 
    ? Object.values(guestList).find(guest => `guest-${guest.id}` === activeId)
    : activeId?.startsWith('assigned-guest-')
    ? Object.values(guestList).find(guest => activeId.includes(`guest-${guest.id}-`))
    : null;
  
  const draggedTable = activeId && !activeId.startsWith('guest-') && !activeId.startsWith('assigned-guest-')
    ? items[activeId]
    : null;

  if (loading) {
    return (
      <div className="h-screen font-sans bg-gray-50 overflow-hidden flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading floor plan...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen font-sans bg-gray-50 overflow-hidden">
      <div
        className="h-full flex flex-col transition-all duration-300 ease-in-out"
        style={{ marginRight: isSidebarVisible ? "350px" : "0px" }}
      >
        {/* --- Header & Toolbar --- */}
        <header className="bg-white border-b border-gray-200 p-4 shadow-sm z-30 flex-shrink-0">
          <div className="max-w-7xl mx-auto flex justify-between items-center flex-wrap gap-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/')}
                className="flex items-center space-x-2 px-3 py-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
              >
                <ArrowLeft size={20} />
                <span>Back to Plans</span>
              </button>
              <div className="h-6 border-l border-gray-300"></div>
              <h1 className="text-xl font-bold text-gray-800">{floorPlanName}</h1>
            </div>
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
              {/* Pan & Zoom Controls */}
              <div className="flex items-center space-x-4">
                <div className="text-xs text-gray-500">
                  Pan: Ctrl+Click & Drag
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-sm text-gray-600 mr-2">Zoom:</span>
                <button
                  onClick={handleZoomOut}
                  className="p-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition"
                >
                  <ZoomOut size={16} />
                </button>
                <button
                  onClick={() => setZoom(1)}
                  className="px-3 h-[36px] text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition flex items-center space-x-2"
                >
                  <RefreshCw size={14} />
                  <span>{Math.round(zoom * 100)}%</span>
                </button>
                <button
                  onClick={zoomToFitTables}
                  className="px-3 h-[36px] text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition"
                  title="Zoom to fit all tables"
                >
                  Fit All
                </button>
                <button
                  onClick={handleZoomIn}
                  className="p-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition"
                >
                  <ZoomIn size={16} />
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
          </div>
        </header>

        {/* --- Main Canvas --- */}
        <main 
          ref={canvasRef}
          className="flex-grow relative overflow-auto bg-gray-200"
          onMouseDown={handleCanvasMouseDown}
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
              onMouseDown={handleCanvasMouseDown}
              onClick={(e) => {
                // Only deselect if we're not panning and clicked on empty space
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
                onNameChange={handleNameChange}
                onSeatChange={handleSeatChange}
                onDelete={handleDeleteTable}
                guestList={guestList}
                onAssignGuest={handleAssignGuest}
                items={items}
                onGuestClick={panToTable}
              />
            )}
          </DndContext>
        </main>
      </div>

      <GuestManagerModal
        isOpen={isGuestModalOpen}
        onClose={() => setIsGuestModalOpen(false)}
        guestList={guestList}
        onAddGuest={handleAddGuest}
        onDeleteGuest={handleDeleteGuest}
        onImportGuests={handleImportGuests}
      />
    </div>
  );
}
