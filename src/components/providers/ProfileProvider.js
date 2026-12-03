'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

const ProfileContext = createContext({
  user: null,
  profile: null,
  role: 'member',
  permissions: {},
  loading: true,
  refreshProfile: async () => {},
});

export function ProfileProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState('member');
  const [permissions, setPermissions] = useState({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      setUser(authUser || null);

      if (authUser) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', authUser.id)
          .maybeSingle();

        if (prof) {
          setProfile(prof);
          const { data: roleRow, error: roleErr } = await supabase
            .from('user_roles')
            .select('role, permissions')
            .eq('profile_id', prof.id)
            .maybeSingle();
          if (!roleErr && roleRow?.role) {
            setRole(roleRow.role);
            setPermissions(roleRow.permissions || {});
          }
        }
      } else {
        setProfile(null);
        setRole('member');
        setPermissions({});
      }
    } catch {
      // Keep existing state on transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();

    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
        setRole('member');
        setPermissions({});
        setLoading(false);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        load();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [load]);

  return (
    <ProfileContext.Provider value={{ user, profile, role, permissions, loading, refreshProfile: load }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  return useContext(ProfileContext);
}
