import { supabase, isSupabaseConfigured } from './supabase';

export async function uploadUserFile(userId, fileName, fileBody, contentType = 'application/octet-stream') {
  if (!isSupabaseConfigured) throw new Error('We could not save this photo right now. Please try again later.');
  if (!userId || !fileName || !fileBody) throw new Error('Choose a file and try again.');
  const path = `${userId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const { data, error } = await supabase.storage.from('avatars').upload(path, fileBody, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
  const { error: profileError } = await supabase.from('profiles').update({ avatar_path: data.path }).eq('id', userId);
  if (profileError) {
    await supabase.storage.from('avatars').remove([data.path]);
    throw profileError;
  }
  const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(data.path);
  return { path: data.path, url: publicData.publicUrl };
}

export async function removeUserFile(path) {
  if (!isSupabaseConfigured) throw new Error('We could not save this photo right now. Please try again later.');
  const { error } = await supabase.storage.from('avatars').remove([path]);
  if (error) throw error;
  const { data: authData } = await supabase.auth.getUser();
  if (authData.user) {
    const { error: profileError } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', authData.user.id);
    if (profileError) throw profileError;
  }
}
