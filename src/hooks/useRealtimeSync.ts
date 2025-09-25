  // hooks/useRealtimeSync.ts
  import { useEffect, useState, useCallback, useRef } from 'react';
  import { SyncManager } from '@/lib/sync/SyncManager';
  
  export function useRealtimeSync(roomId: string, userId: string) {
    const [syncManager, setSyncManager] = useState<SyncManager | null>(null);
    const [isOnline, setIsOnline] = useState(true);
    const [presence, setPresence] = useState<any[]>([]);
    const [items, setItems] = useState<ItemList>({});
    const [guestList, setGuestList] = useState<GuestList>({});
    const syncManagerRef = useRef<SyncManager | null>(null);
  
    useEffect(() => {
      const manager = new SyncManager(roomId, userId);
      syncManagerRef.current = manager;
      setSyncManager(manager);
  
      // Load initial data
      manager.loadInitialData().then(({ items, guestList }) => {
        setItems(items);
        setGuestList(guestList);
      });
  
      // Set up event listeners
      manager.on('connected', () => setIsOnline(true));
      manager.on('disconnected', () => setIsOnline(false));
      manager.on('presence', (users: any[]) => setPresence(users));
      
      manager.on('localChange', async () => {
        const data = await manager.loadInitialData();
        setItems(data.items);
        setGuestList(data.guestList);
      });
      
      manager.on('remoteChange', async () => {
        const data = await manager.loadInitialData();
        setItems(data.items);
        setGuestList(data.guestList);
      });
  
      return () => {
        manager.disconnect();
      };
    }, [roomId, userId]);
  
    const executeOperation = useCallback(
      (type: Operation['type'], payload: any) => {
        syncManagerRef.current?.executeOperation(type, payload);
      },
      []
    );
  
    return {
      items,
      guestList,
      isOnline,
      presence,
      executeOperation
    };
  }