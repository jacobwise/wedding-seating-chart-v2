import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface Room {
  id: string;
  name: string;
  createdAt: number;
  lastModified: number;
  isPublic: boolean;
}

export default function RoomManager() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const userId = 1;
//   const userId = useUserId();

//   useEffect(() => {
//     loadRooms();
//   }, []);

//   const loadRooms = async () => {
//     try {
//       const response = await fetch(`/api/rooms?userId=${userId}`);
//       const data = await response.json();
//       setRooms(data);
//     } finally {
//       setLoading(false);
//     }
//   };

  const createRoom = async (name: string, isPublic: boolean, password?: string) => {
    const response = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        isPublic,
        password,
        userId
      })
    });
    
    const { roomId } = await response.json();
    navigate(`/room/${roomId}`);
  };

  const deleteRoom = async (roomId: string) => {
    if (!confirm('Are you sure you want to delete this room?')) return;
    
    await fetch(`/api/rooms/${roomId}`, {
      method: 'DELETE',
      headers: { 'X-User-Id': userId }
    });
    
    await loadRooms();
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Wedding Floor Plans
          </h1>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
          >
            Create New Room
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12">Loading...</div>
        ) : rooms.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <p className="text-gray-500 mb-4">No rooms yet</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md"
            >
              Create Your First Room
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rooms.map(room => (
              <div
                key={room.id}
                className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow cursor-pointer"
                onClick={() => navigate(`/room/${room.id}`)}
              >
                <h3 className="text-xl font-semibold mb-2">{room.name}</h3>
                <p className="text-sm text-gray-500">
                  Created: {new Date(room.createdAt).toLocaleDateString()}
                </p>
                <p className="text-sm text-gray-500">
                  Modified: {new Date(room.lastModified).toLocaleDateString()}
                </p>
                <div className="mt-4 flex justify-between items-center">
                  <span className={`px-2 py-1 text-xs rounded ${
                    room.isPublic 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {room.isPublic ? 'Public' : 'Private'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteRoom(room.id);
                    }}
                    className="text-red-500 hover:text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateRoomModal
          onClose={() => setShowCreateModal(false)}
          onCreate={createRoom}
        />
      )}
    </div>
  );
}