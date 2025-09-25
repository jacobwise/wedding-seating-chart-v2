// Type definitions for the wedding planner application

export type TableShape = 'square' | 'rectangle' | 'circle';

export interface Position {
  x: number;
  y: number;
}

export interface Seat {
  id: string;
  guestId: string | null;
}

export interface TableItem {
  id: string;
  shape: TableShape;
  x: number;
  y: number;
  name: string;
  seats: Seat[];
  floorPlanId?: string; // Optional for backward compatibility
}

export interface Guest {
  id: string;
  name: string;
  floorPlanId?: string; // Optional for backward compatibility
}

export interface GuestList {
  [key: string]: Guest;
}

export interface ItemList {
  [key: string]: TableItem;
}

export interface ShapeStyles {
  width: number;
  height: number;
  className: string;
}

// Component Props
export interface DraggableTableProps {
  id: string;
  item: TableItem;
  isDragging: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
  guestList: GuestList;
}

export interface GuestSelectorProps {
  id: string;
  guestList: GuestList;
  assignedGuestId: string | null;
  onAssign: (guestId: string) => void;
  onClear: () => void;
  isOpen: boolean;
  onToggle: () => void;
}

export interface SidePanelProps {
  item: TableItem | null;
  onClose: () => void;
  onNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSeatChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDelete: (id: string) => void;
  guestList: GuestList;
  onAssignGuest: (seatIndex: number, guestId: string | null) => void;
}

export interface GuestManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  guestList: GuestList;
  onAddGuest: (name: string) => void;
  onDeleteGuest: (guestId: string) => void;
  onImportGuests: (guestNames: string[]) => void;
}

// History management types
export interface AppState {
  items: ItemList;
  guestList: GuestList;
  selectedId: string | null;
}

export interface HistoryState {
  past: AppState[];
  present: AppState;
  future: AppState[];
}

// DnD Kit types
export interface DragEvent {
  active: {
    id: string;
  };
  delta?: {
    x: number;
    y: number;
  };
}