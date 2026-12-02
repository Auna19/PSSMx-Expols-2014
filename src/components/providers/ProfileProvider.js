'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

const ProfileContext = createContext({
  user: null,
  profile: null,
  role: 'member',
  loading: true,
  refreshProfile: async () => {},
});

export function ProfileProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState('member');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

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

      setProfile(prof || null);

      if (prof) {
        const { data: roleRow } = await supabase
          .from('user_roles')
          .select('role')
          .eq('profile_id', prof.id)
          .maybeSingle();
        setRole(roleRow?.role || 'member');
      }
    } else {
      setProfile(null);
      setRole('member');
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <ProfileContext.Provider value={{ user, profile, role, loading, refreshProfile: load }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  return useContext(ProfileContext);
}
