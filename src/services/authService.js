import NetInfo from '@react-native-community/netinfo';
import { isSupabaseConfigured, supabase } from './supabase';

function toAppUser(user) {
  if (!user) return null;
  return {
    userId: user.id,
    displayName: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Akeela user',
    email: user.email || '',
    phone: user.user_metadata?.phone || '',
    savedAddress: null,
    savedAddresses: [],
    defaultAddressId: null,
  };
}

export async function signIn(email, password) {
  if (!isSupabaseConfigured) throw new Error('We are unable to connect to your account right now. Please try again later.');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
  return toAppUser(data.user);
}

export async function signUp({ fullName, email, password }) {
  if (!isSupabaseConfigured) throw new Error('We are unable to connect to your account right now. Please try again later.');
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
  const user = toAppUser(data.session?.user);
  if (!user) return null;

  const { getLocalProfile, cacheProfileLocally, hasPendingSync } = await import('./database');
  const localProfile = await getLocalProfile(user.userId).catch(() => null);
  let profile = localProfile ? { ...user, ...localProfile } : user;
  const hasLocalChanges = await hasPendingSync(`profiles:${user.userId}`).catch(() => false);
  if (hasLocalChanges) return profile;
  try {
    const { data: row, error: profileError } = await supabase
      .from('profiles')
      .select('phone, address, default_delivery_address, saved_addresses, default_address_id, full_name')
      .eq('id', user.userId)
      .maybeSingle();
    if (!profileError && row) {
      const savedAddresses = Array.isArray(row.saved_addresses) && row.saved_addresses.length > 0
        ? row.saved_addresses
        : row.default_delivery_address
          ? [row.default_delivery_address]
          : row.address
            ? [{ id: 'legacy-address', label: 'Home', street: row.address }]
          : profile.savedAddresses || [];
      const defaultAddressId = row.default_address_id || row.default_delivery_address?.id || profile.defaultAddressId || savedAddresses[0]?.id || null;
      profile = {
        ...profile,
        displayName: row.full_name || profile.displayName,
        phone: row.phone || profile.phone || '',
        savedAddresses,
        defaultAddressId,
        savedAddress: savedAddresses.find((address) => address.id === defaultAddressId) || row.default_delivery_address || (row.address ? { id: 'legacy-address', label: 'Home', street: row.address } : null) || profile.savedAddress || null,
      };
      await cacheProfileLocally(profile);
    }
  } catch {

  }
  return profile;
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
  if (!user?.userId) throw new Error('Sign in to update your profile.');
  const savedAddresses = Array.isArray(user.savedAddresses)
    ? user.savedAddresses
    : user.savedAddress
      ? [user.savedAddress]
      : [];
  const defaultAddressId = user.defaultAddressId || user.savedAddress?.id || savedAddresses[0]?.id || null;
  const defaultAddress = savedAddresses.find((address) => address.id === defaultAddressId) || savedAddresses[0] || null;
  const saved = {
    ...user,
    displayName: String(user.displayName || '').trim(),
    email: String(user.email || '').trim().toLowerCase(),
    phone: String(user.phone || '').trim(),
    savedAddresses,
    defaultAddressId: defaultAddress?.id || null,
    savedAddress: defaultAddress,
  };

  const { saveProfileLocally } = await import('./database');
  // The local database queues profile changes. A temporary outage must not block
  // the customer from continuing; the normal network sync retries this change.
  await saveProfileLocally(saved);
  if (!isSupabaseConfigured) return saved;

  try {
    const network = await NetInfo.fetch();
    if (network?.isConnected && network.isInternetReachable !== false) {
      const { syncPending, getPendingSyncError } = await import('./syncService');
      const syncId = `profiles:${saved.userId}`;
      await syncPending();
      const syncError = getPendingSyncError(syncId);
      if (syncError) {
        console.warn('Profile changes are saved locally and will be retried:', syncError?.code || 'sync error');
      }
    }
  } catch (error) {
    console.warn('Profile sync was deferred; the local copy is safe:', error?.code || 'network unavailable');
  }

  // Keep auth metadata in step when available. The profile row is synced by the queue.
  await supabase.auth.updateUser({ data: { full_name: saved.displayName, phone: saved.phone } }).catch(() => null);
  return saved;
}
