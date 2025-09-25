export const ROOM_TEMPLATES = {
    small: {
      name: 'Small Wedding (50 guests)',
      tables: [
        { id: '1', shape: 'circle', x: 200, y: 200, name: 'Table 1', seats: 8 },
        { id: '2', shape: 'circle', x: 400, y: 200, name: 'Table 2', seats: 8 },
        { id: '3', shape: 'rectangle', x: 300, y: 100, name: 'Head Table', seats: 6 },
        // ... more tables
      ],
      guests: []
    },
    medium: {
      name: 'Medium Wedding (100 guests)',
      tables: [
        // ... table configuration
      ],
      guests: []
    },
    large: {
      name: 'Large Wedding (200+ guests)',
      tables: [
        // ... table configuration
      ],
      guests: []
    }
  };