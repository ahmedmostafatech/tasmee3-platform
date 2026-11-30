import { createContext } from 'react';
import { User, Session } from '@supabase/supabase-js';

export type UserRole = 'super_admin' | 'teacher' | 'student';
export type UserStatus = 'active' | 'pending' | 'suspended';

export interface Profile {
  id: string;
  role: UserRole;
  display_name: string;
  status: UserStatus;
  created_at: string;
}

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  role: null,
  isLoading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});
