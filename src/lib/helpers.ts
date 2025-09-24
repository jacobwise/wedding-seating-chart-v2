import { SEAT_SIZE, SEAT_OFFSET } from "./constants";
import type { 
    TableShape, 
    Position, 
    ShapeStyles, 
  } from '@/lib/types';
  
// --- Helper Functions ---
export const getShapeStyles = (shape: TableShape): ShapeStyles => {
  switch (shape) {
    case "square":
      return { width: 100, height: 100, className: "bg-blue-500" };
    case "rectangle":
      return { width: 200, height: 100, className: "bg-green-500" };
    case "circle":
      return { width: 100, height: 100, className: "bg-red-500 rounded-full" };
    default:
      return { width: 100, height: 100, className: "bg-gray-500" };
  }
};

export const calculateSeatPositions = (
  shape: TableShape,
  width: number,
  height: number,
  seatCount: number
): Position[] => {
  const positions: Position[] = [];
  if (seatCount <= 0) return positions;

  if (shape === "circle") {
    const radius = width / 2;
    const effectiveRadius = radius + SEAT_OFFSET + SEAT_SIZE;
    for (let i = 0; i < seatCount; i++) {
      const angle = (i / seatCount) * 2 * Math.PI;
      const x = width / 2 + effectiveRadius * Math.cos(angle);
      const y = height / 2 + effectiveRadius * Math.sin(angle);
      positions.push({ x, y });
    }
  } else {
    // For squares and rectangles
    const perimeter = 2 * (width + height);
    if (perimeter === 0) return [];
    const distancePerSeat = perimeter / seatCount;

    for (let i = 0; i < seatCount; i++) {
      const currentDistance = (i + 0.5) * distancePerSeat;
      let x, y;

      if (currentDistance <= width) {
        // Top edge
        x = currentDistance;
        y = -SEAT_OFFSET - SEAT_SIZE / 2;
      } else if (currentDistance <= width + height) {
        // Right edge - give more space for wider seats
        x = width + SEAT_OFFSET + SEAT_SIZE;
        y = currentDistance - width;
      } else if (currentDistance <= 2 * width + height) {
        // Bottom edge
        x = width - (currentDistance - (width + height));
        y = height + SEAT_OFFSET + SEAT_SIZE / 2;
      } else {
        // Left edge - give more space for wider seats
        x = -SEAT_OFFSET - SEAT_SIZE;
        y = height - (currentDistance - (2 * width + height));
      }
      positions.push({ x: x, y: y });
    }
  }
  return positions;
};
