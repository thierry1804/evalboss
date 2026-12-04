import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { User } from '@supabase/supabase-js';

interface AuthState {
  user: User | null;
  role: 'admin' | 'manager' | null;
  loading: boolean;
  error: string | null;
  
  // Actions
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  checkSession: () => Promise<void>;
}

// null : compte sans accès (désactivé ou non déclaré)
const lireRole = async (): Promise<'admin' | 'manager' | null> => {
  const { data, error } = await supabase.rpc('mon_role');
  if (error) throw error;
  return data;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  role: null,
  loading: false,
  error: null,

  signIn: async (email: string, password: string) => {
    set({ loading: true, error: null });
    
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        set({ error: error.message, loading: false });
        return false;
      }

      set({ user: data.user, role: await lireRole(), loading: false, error: null });
      return true;
    } catch (error: any) {
      set({ error: error.message || 'Erreur lors de la connexion', loading: false });
      return false;
    }
  },

  signOut: async () => {
    set({ loading: true });
    
    try {
      await supabase.auth.signOut();
      set({ user: null, role: null, loading: false, error: null });
    } catch (error: any) {
      set({ error: error.message || 'Erreur lors de la déconnexion', loading: false });
    }
  },

  checkSession: async () => {
    set({ loading: true });
    
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        set({ error: error.message, loading: false });
        return;
      }

      set({ user: session?.user ?? null, role: session ? await lireRole() : null, loading: false, error: null });
    } catch (error: any) {
      set({ error: error.message || 'Erreur lors de la vérification de session', loading: false });
    }
  },
}));

