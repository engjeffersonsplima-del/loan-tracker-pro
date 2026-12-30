import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';
import { clearOfflineLoans, keepOfflineAccount } from '@/lib/offlineLoans';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (_event === 'SIGNED_OUT') clearOfflineLoans();
        if (session?.user) keepOfflineAccount(session.user.id);
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    // Then check existing session
    const timeout = window.setTimeout(() => setLoading(false), 8000);
    supabase.auth.getSession().then(({ data: { session } }) => {
      window.clearTimeout(timeout);
      if (session?.user) keepOfflineAccount(session.user.id);
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    }).catch(() => { window.clearTimeout(timeout); setLoading(false); });

    return () => { window.clearTimeout(timeout); subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    clearOfflineLoans();
    await supabase.auth.signOut({ scope: 'local' });
  };

  return { user, session, loading, signOut };
}
