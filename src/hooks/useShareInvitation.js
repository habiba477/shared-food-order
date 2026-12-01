import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import { buildInvitationShareMessage } from '../utils/invitationQr';

const NO_CODE_ERROR = 'This group has no valid invitation code to share.';
const shareFailureMessage = (code) =>
  `We could not open the share menu. You can still tell your friends the invitation code: ${code}.`;

// Shared by the screens that have a Share Invitation button. Opens the device's
// native share sheet with the group's invitation code (and a short note) as text.
export default function useShareInvitation() {
  const [isSharing, setIsSharing] = useState(false);
  const [error, setError] = useState(null);

  // Blocks a second tap before state re-renders; avoids updates after unmount.
  const busyRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // `group` needs { groupName, restaurantName, code }.
  const share = async (group) => {
    if (busyRef.current) return;
    setError(null);

    const message = buildInvitationShareMessage(group ?? {});
    if (!message) {
      setError(NO_CODE_ERROR);
      return;
    }

    busyRef.current = true;
    setIsSharing(true);
    try {
      // Closing the share sheet without sending is not an error.
      await Share.share({ message }, { dialogTitle: 'Share invitation' });
    } catch (shareFailure) {
      console.error('Sharing the invitation failed', shareFailure);
      if (isMountedRef.current) setError(shareFailureMessage(group.code));
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) setIsSharing(false);
    }
  };

  return { share, isSharing, shareError: error };
}
