import { createContext, useContext } from 'react';
import type { Attempt, StudentDashboard } from './types';

export interface StudentState {
  dashboard: StudentDashboard | null;
  loading: boolean;
  error: boolean;
  pending: number;
  syncError: boolean;
  muted: boolean;
  toggleMute: () => void;
  refresh: () => Promise<void>;
  sync: () => Promise<void>;
  save: (attempt: Attempt) => Promise<void>;
}
export const StudentContext = createContext<StudentState | null>(null);
export function useStudent(): StudentState {
  const context = useContext(StudentContext);
  if (!context) throw new Error('Student provider is required');
  return context;
}
