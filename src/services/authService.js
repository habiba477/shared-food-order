import { isSupabaseConfigured, supabase } from './supabase';

function toAppUser(user) {
  if (!user) return null;
  return {
    userId: user.id,
    displayName: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Akeela user',
    email: user.email || '',
  };
}

export async function signIn(email, password) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured. Add your project URL and publishable key to .env.');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
  return toAppUser(data.user);
}

export async function signUp({ fullName, email, password }) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured. Add your project URL and publishable key to .env.');
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName.trim() } },
  });
  if (error) throw error;
  if (!data.session) {
    return { user: null, needsEmailConfirmation: true };
  }
  return { user: toAppUser(data.user), needsEmailConfirmation: false };
}

export async function getCurrentUser() {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return toAppUser(data.session?.user);
}

export function listenToAuthChanges(callback) {
  if (!isSupabaseConfigured) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(toAppUser(session?.user), event);
  });
  return () => data.subscription.unsubscribe();
}

export async function signOut() {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function startAuthRefresh() {
  if (!isSupabaseConfigured) return;
  supabase.auth.startAutoRefresh();
}

export function stopAuthRefresh() {
  if (!isSupabaseConfigured) return;
  supabase.auth.stopAutoRefresh();
}

export async function updateUserProfile(user) {
  if (!isSupabaseConfigured) return user;
  const { data, error } = await supabase.auth.updateUser({
    email: user.email,
    data: { full_name: user.displayName },
  });
  if (error) throw error;
  const { error: profileError } = await supabase.from('profiles').upsert({
    id: user.userId,
    full_name: user.displayName,
    email: data.user?.email || user.email,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  if (profileError) throw profileError;
  return { ...user, email: data.user?.email || user.email };
}
