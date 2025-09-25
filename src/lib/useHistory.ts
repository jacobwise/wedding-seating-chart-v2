import { useState, useCallback, useEffect } from 'react';
import type { AppState } from './types';
import { dbUtils, type HistoryEntry } from '@/db';

export function useHistory(initialState: AppState, floorPlanId: string) {
  const [present, setPresent] = useState<AppState>(initialState);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  
  const canUndo = currentIndex > 0;
  const canRedo = currentIndex < historyEntries.length - 1;

  // Load history from database on initialization
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const entries = await dbUtils.getHistoryEntries(floorPlanId);
        setHistoryEntries(entries);
        setCurrentIndex(entries.length - 1);
      } catch (error) {
        console.error('Error loading history:', error);
      }
    };
    
    if (floorPlanId) {
      loadHistory();
    }
  }, [floorPlanId]);

  const pushState = useCallback(async (newState: AppState) => {
    try {
      await dbUtils.saveHistoryEntry(floorPlanId, newState.items, newState.guestList, newState.selectedId);
      
      // Reload history from database
      const entries = await dbUtils.getHistoryEntries(floorPlanId);
      setHistoryEntries(entries);
      setCurrentIndex(entries.length - 1);
      setPresent(newState);
    } catch (error) {
      console.error('Error saving history entry:', error);
      // Fallback to local state update
      setPresent(newState);
    }
  }, [floorPlanId]);

  const undo = useCallback(() => {
    if (!canUndo) return;
    
    const newIndex = currentIndex - 1;
    const entry = historyEntries[newIndex];
    
    if (entry) {
      const newState: AppState = {
        items: entry.items,
        guestList: entry.guests,
        selectedId: entry.selectedId
      };
      
      setCurrentIndex(newIndex);
      setPresent(newState);
    }
  }, [currentIndex, historyEntries, canUndo]);

  const redo = useCallback(() => {
    if (!canRedo) return;
    
    const newIndex = currentIndex + 1;
    const entry = historyEntries[newIndex];
    
    if (entry) {
      const newState: AppState = {
        items: entry.items,
        guestList: entry.guests,
        selectedId: entry.selectedId
      };
      
      setCurrentIndex(newIndex);
      setPresent(newState);
    }
  }, [currentIndex, historyEntries, canRedo]);

  const clearHistory = useCallback(async () => {
    try {
      await dbUtils.clearHistory(floorPlanId);
      setHistoryEntries([]);
      setCurrentIndex(-1);
    } catch (error) {
      console.error('Error clearing history:', error);
    }
  }, [floorPlanId]);

  return {
    state: present,
    canUndo,
    canRedo,
    pushState,
    undo,
    redo,
    clearHistory
  };
}