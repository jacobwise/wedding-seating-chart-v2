// Room API client functions for interacting with Cloudflare Workers

export interface CreateRoomRequest {
  name?: string;
  isPublic?: boolean;
  password?: string;
  userId?: string;
}

export interface RoomMetadata {
  id: string;
  name: string;
  createdAt: number;
  createdBy: string;
  lastModified: number;
  isPublic: boolean;
  password?: string;
}

export interface CreateRoomResponse {
  success: boolean;
  roomId: string;
  metadata: RoomMetadata;
}

class RoomApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'RoomApiError';
  }
}

export class RoomApi {
  private baseUrl: string;

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl;
  }

  /**
   * Create a new room
   */
  async createRoom(request: CreateRoomRequest): Promise<CreateRoomResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new RoomApiError(`Failed to create room: ${errorText}`, response.status);
      }

      return await response.json();
    } catch (error) {
      if (error instanceof RoomApiError) {
        throw error;
      }
      throw new RoomApiError(`Network error: ${error.message}`);
    }
  }

  /**
   * Get room metadata by room ID
   */
  async getRoomMetadata(roomId: string): Promise<RoomMetadata> {
    try {
      const response = await fetch(`${this.baseUrl}/api/rooms/${roomId}`);

      if (!response.ok) {
        if (response.status === 404) {
          throw new RoomApiError('Room not found', 404);
        }
        const errorText = await response.text();
        throw new RoomApiError(`Failed to get room: ${errorText}`, response.status);
      }

      return await response.json();
    } catch (error) {
      if (error instanceof RoomApiError) {
        throw error;
      }
      throw new RoomApiError(`Network error: ${error.message}`);
    }
  }

  /**
   * List rooms for a user
   */
  async listRooms(userId?: string): Promise<RoomMetadata[]> {
    try {
      const url = new URL(`${this.baseUrl}/api/rooms`);
      if (userId) {
        url.searchParams.set('userId', userId);
      }

      const response = await fetch(url.toString());

      if (!response.ok) {
        const errorText = await response.text();
        throw new RoomApiError(`Failed to list rooms: ${errorText}`, response.status);
      }

      return await response.json();
    } catch (error) {
      if (error instanceof RoomApiError) {
        throw error;
      }
      throw new RoomApiError(`Network error: ${error.message}`);
    }
  }

  /**
   * Delete a room (owner only)
   */
  async deleteRoom(roomId: string, userId: string): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/rooms/${roomId}`, {
        method: 'DELETE',
        headers: {
          'X-User-Id': userId,
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new RoomApiError('Unauthorized: You can only delete rooms you created', 403);
        }
        if (response.status === 404) {
          throw new RoomApiError('Room not found', 404);
        }
        const errorText = await response.text();
        throw new RoomApiError(`Failed to delete room: ${errorText}`, response.status);
      }
    } catch (error) {
      if (error instanceof RoomApiError) {
        throw error;
      }
      throw new RoomApiError(`Network error: ${error.message}`);
    }
  }

  /**
   * Check if a room exists and is accessible
   */
  async checkRoomAccess(roomId: string, password?: string): Promise<boolean> {
    try {
      await this.getRoomMetadata(roomId);
      
      // If room requires password, we can't fully validate access without connecting
      // This is a basic check - full validation happens during WebSocket connection
      return true;
    } catch (error) {
      if (error instanceof RoomApiError && error.status === 404) {
        return false;
      }
      // Other errors might be temporary, so we'll assume access is possible
      return true;
    }
  }
}

// Default instance
export const roomApi = new RoomApi();

// Utility functions for common operations
export const roomUtils = {
  /**
   * Generate a user ID for the current session
   */
  generateUserId(): string {
    const stored = localStorage.getItem('wfp_user_id');
    if (stored) return stored;
    
    const userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    localStorage.setItem('wfp_user_id', userId);
    return userId;
  },

  /**
   * Generate a user name for the current session
   */
  generateUserName(): string {
    const stored = localStorage.getItem('wfp_user_name');
    if (stored) return stored;
    
    const adjectives = ['Happy', 'Creative', 'Friendly', 'Cheerful', 'Bright', 'Clever', 'Kind'];
    const nouns = ['Planner', 'Designer', 'Guest', 'Host', 'Organizer', 'Helper', 'Creator'];
    
    const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
    const noun = nouns[Math.floor(Math.random() * nouns.length)];
    const number = Math.floor(Math.random() * 100);
    
    const userName = `${adjective}${noun}${number}`;
    localStorage.setItem('wfp_user_name', userName);
    return userName;
  },

  /**
   * Set user name
   */
  setUserName(name: string): void {
    localStorage.setItem('wfp_user_name', name);
  },

  /**
   * Get stored user info
   */
  getUserInfo(): { userId: string; userName: string } {
    return {
      userId: this.generateUserId(),
      userName: this.generateUserName(),
    };
  },

  /**
   * Format room ID for display (show first 8 characters)
   */
  formatRoomId(roomId: string): string {
    return roomId.length > 8 ? `${roomId.slice(0, 8)}...` : roomId;
  },

  /**
   * Validate room ID format
   */
  isValidRoomId(roomId: string): boolean {
    // UUIDs are 36 characters with dashes, but we'll be flexible
    return roomId.length >= 8 && /^[a-zA-Z0-9-]+$/.test(roomId);
  },

  /**
   * Add a room to the recent rooms list
   */
  addToRecentRooms(roomId: string): void {
    const recent = JSON.parse(localStorage.getItem('wfp_recent_rooms') || '[]');
    // Remove if already exists and add to front
    const filtered = recent.filter((id: string) => id !== roomId);
    filtered.unshift(roomId);
    // Keep only the 5 most recent
    const updated = filtered.slice(0, 5);
    localStorage.setItem('wfp_recent_rooms', JSON.stringify(updated));
  },

  /**
   * Remove a room from the recent rooms list
   */
  removeFromRecentRooms(roomId: string): void {
    const recent = JSON.parse(localStorage.getItem('wfp_recent_rooms') || '[]');
    const filtered = recent.filter((id: string) => id !== roomId);
    localStorage.setItem('wfp_recent_rooms', JSON.stringify(filtered));
  },
};