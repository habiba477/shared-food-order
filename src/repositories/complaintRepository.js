import { getNetworkState } from '../services/networkService';
import { getLocalComplaints, hasPendingSync, saveComplaintLocally } from '../services/database';
import { isSupabaseConfigured } from '../services/supabase';
import { getPendingSyncError, syncPending } from '../services/syncService';
import { getDatabaseErrorMessage } from '../utils/errors';

function createComplaintId() {
  return `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function submitComplaint({ userId, subject, message, imageAttachments = [], imageAttachment = null, imageUri = null }) {
  if (!userId) throw new Error('Sign in before sending a complaint.');
  const network = await getNetworkState();
  if (!network.isConnected || network.isInternetReachable === false) {
    throw new Error('Please connect to the internet before sending your complaint.');
  }
  if (!isSupabaseConfigured) throw new Error('The complaint service is unavailable. Please try again later.');
  const complaint = {
    id: createComplaintId(),
    userId,
    subject: subject.trim(),
    message: message.trim(),
    imageAttachments: imageAttachments.length ? imageAttachments : (imageAttachment ? [imageAttachment] : imageUri ? [{ uri: imageUri, mimeType: 'image/jpeg' }] : []),
    status: 'Waiting to sync',
    createdAt: new Date().toISOString(),
  };
  await saveComplaintLocally(complaint);
  try {
    const syncId = `complaints:${complaint.id}`;
    await syncPending();
    const syncError = getPendingSyncError(syncId);
    if (syncError) {
      console.warn('Complaint sync will be retried:', syncError?.code || 'unknown error');
      throw new Error(syncError?.code === '42501' ? getDatabaseErrorMessage(syncError) : 'Your complaint could not be sent right now. Please try again.');
    }
    const stillPending = await hasPendingSync(syncId);
    if (stillPending) throw new Error('Your complaint could not be sent. Please try again.');
    return { ...complaint, status: 'Received' };
  } catch (error) {
    console.warn('Complaint submission could not be completed:', error?.code || 'unknown error');
    throw new Error(error?.code === '42501' ? getDatabaseErrorMessage(error) : 'Your complaint could not be sent right now. Please try again.');
  }
}

export function getMyComplaints(userId) {
  return getLocalComplaints(userId);
}
