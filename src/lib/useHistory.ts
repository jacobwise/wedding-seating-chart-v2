import { useState, useCallback } from 'react';
import type { AppState, HistoryState } from './types';

const MAX_HISTORY_SIZE = 50;

export function useHistory(initialState: AppState) {
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialState,
    future: []
  });

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const pushState = useCallback((newState: AppState) => {
    setHistory(current => {
      const newPast = [...current.past, current.present];
      
      // Limit history size
      if (newPast.length > MAX_HISTORY_SIZE) {
        newPast.shift();
      }

      return {
        past: newPast,
        present: newState,
        future: [] // Clear future when new action is performed
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory(current => {
      if (current.past.length === 0) return current;

      const previous = current.past[current.past.length - 1];
      const newPast = current.past.slice(0, current.past.length - 1);

      return {
        past: newPast,
        present: previous,
        future: [current.present, ...current.future]
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory(current => {
      if (current.future.length === 0) return current;

      const next = current.future[0];
      const newFuture = current.future.slice(1);

      return {
        past: [...current.past, current.present],
        present: next,
        future: newFuture
      };
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory(current => ({
      past: [],
      present: current.present,
      future: []
    }));
  }, []);

  return {
    state: history.present,
    canUndo,
    canRedo,
    pushState,
    undo,
    redo,
    clearHistory
  };
}