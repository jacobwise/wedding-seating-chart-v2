// 1. Room Management Worker - handles room creation, listing, and metadata
// worker.ts (updated)

interface RoomMetadata {
    id: string;
    name: string;
    createdAt: number;
    createdBy: string;
    lastModified: number;
    isPublic: boolean;
    password?: string; // optional password protection
  }
  
  export default {
    async fetch(request: Request, env: Env): Promise<Response> {
      const url = new URL(request.url);
      
      // CREATE NEW ROOM endpoint
      if (url.pathname === '/api/rooms' && request.method === 'POST') {
        const { name, isPublic, password, userId } = await request.json();
        
        // Generate unique room ID
        const roomId = crypto.randomUUID();
        
        // Store room metadata in KV
        const metadata: RoomMetadata = {
          id: roomId,
          name: name || `Room ${roomId.slice(0, 8)}`,
          createdAt: Date.now(),
          createdBy: userId || 'anonymous',
          lastModified: Date.now(),
          isPublic: isPublic ?? true,
          password
        };
        
        await env.ROOMS_KV.put(
          `room:${roomId}`, 
          JSON.stringify(metadata),
          {
            metadata: {
              name: metadata.name,
              createdBy: metadata.createdBy
            }
          }
        );
        
        // Initialize the Durable Object (this creates it)
        const doId = env.FLOOR_PLAN_ROOMS.idFromName(roomId);
        const roomObject = env.FLOOR_PLAN_ROOMS.get(doId);
        
        // Initialize room with default data
        await roomObject.fetch(new Request(`https://dummy/init`, {
          method: 'POST',
          body: JSON.stringify({
            metadata,
            initialTables: [], // Could pass template data here
            initialGuests: []
          })
        }));
        
        return new Response(JSON.stringify({
          success: true,
          roomId,
          metadata
        }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      // LIST USER'S ROOMS
      if (url.pathname === '/api/rooms' && request.method === 'GET') {
        const userId = url.searchParams.get('userId');
        
        // List all rooms or filter by user
        const listResult = await env.ROOMS_KV.list({
          prefix: 'room:',
          limit: 100
        });
        
        const rooms = await Promise.all(
          listResult.keys.map(async (key) => {
            const metadata = await env.ROOMS_KV.get(key.name);
            return metadata ? JSON.parse(metadata) : null;
          })
        );
        
        const filteredRooms = rooms.filter(room => 
          room && (room.isPublic || room.createdBy === userId)
        );
        
        return new Response(JSON.stringify(filteredRooms), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      // GET ROOM METADATA
      if (url.pathname.match(/^\/api\/rooms\/([^\/]+)$/) && request.method === 'GET') {
        const roomId = url.pathname.split('/')[3];
        const metadata = await env.ROOMS_KV.get(`room:${roomId}`);
        
        if (!metadata) {
          return new Response('Room not found', { status: 404 });
        }
        
        return new Response(metadata, {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      // DELETE ROOM
      if (url.pathname.match(/^\/api\/rooms\/([^\/]+)$/) && request.method === 'DELETE') {
        const roomId = url.pathname.split('/')[3];
        const userId = request.headers.get('X-User-Id');
        
        // Check ownership
        const metadata = await env.ROOMS_KV.get(`room:${roomId}`);
        if (!metadata) {
          return new Response('Room not found', { status: 404 });
        }
        
        const room = JSON.parse(metadata) as RoomMetadata;
        if (room.createdBy !== userId) {
          return new Response('Unauthorized', { status: 403 });
        }
        
        // Delete from KV
        await env.ROOMS_KV.delete(`room:${roomId}`);
        
        // Optional: Clean up Durable Object data
        const doId = env.FLOOR_PLAN_ROOMS.idFromName(roomId);
        const roomObject = env.FLOOR_PLAN_ROOMS.get(doId);
        await roomObject.fetch(new Request(`https://dummy/delete`, {
          method: 'DELETE'
        }));
        
        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      // WebSocket connection to existing room
      if (url.pathname.match(/^\/api\/room\/([^\/]+)\/ws$/)) {
        const roomId = url.pathname.split('/')[3];
        
        // Check if room exists
        const metadata = await env.ROOMS_KV.get(`room:${roomId}`);
        if (!metadata) {
          return new Response('Room not found', { status: 404 });
        }
        
        // Check password if required
        const room = JSON.parse(metadata) as RoomMetadata;
        if (room.password) {
          const providedPassword = url.searchParams.get('password');
          if (providedPassword !== room.password) {
            return new Response('Unauthorized', { status: 401 });
          }
        }
        
        // Update last modified
        room.lastModified = Date.now();
        await env.ROOMS_KV.put(`room:${roomId}`, JSON.stringify(room));
        
        // Connect to Durable Object
        const id = env.FLOOR_PLAN_ROOMS.idFromName(roomId);
        const roomObject = env.FLOOR_PLAN_ROOMS.get(id);
        return roomObject.fetch(request);
      }
      
      // Serve React app
      return env.ASSETS.fetch(request);
    }
  };
  
  

  
 
  
  // 4. Room Templates
  // lib/templates.ts
  
 
  
  // 5. Updated App Router
  // App.tsx router setup
  
  import { BrowserRouter, Routes, Route } from 'react-router-dom';
  
  function AppRouter() {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RoomManager />} />
          <Route path="/room/:roomId" element={<FloorPlanEditor />} />
          <Route path="/room/:roomId/share" element={<PublicView />} />
        </Routes>
      </BrowserRouter>
    );
  }
  
