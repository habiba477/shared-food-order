import { useEffect, useRef, useState } from 'react';
import useCameraPermission from '../hooks/useCameraPermission';
import useOnAppActive from '../hooks/useOnAppActive';
import { openAppSettings } from '../services/deviceSettings';
import { getGroupStatusLabel, getJoinBlocker, GroupRuleError } from '../models/group';
import { fetchGroupByCode, getGroupDetails, joinGroup, flushGroupPersistence } from '../repositories/groupRepository';
import { parseInvitationQr } from '../utils/invitationQr';
import { validateJoinGroupForm } from '../utils/validation';

const SEARCH_ERROR = 'Something went wrong while looking for this group. Please try again.';
const JOIN_ERROR = 'Something went wrong while joining this group. Please try again.';
const OPEN_ERROR =
  'You joined the group, but we could not open it. Go back and try again later.';
const SIGN_IN_ERROR = 'Please sign in to join a group.';
const PERMISSION_ERROR = 'We could not check camera access. Please try again.';
const SETTINGS_ERROR =
  'We could not open Settings. Enable camera access for this app from your device settings.';
const DENIED_ERROR =
  'Camera access was not allowed. Tap "Allow camera access" to try again, or type the code instead.';
const BLOCKED_ERROR =
  'Camera access is blocked. Open Settings to turn it on, or type the code instead.';
const CAMERA_ERROR = 'The camera could not start. Try again, or type the code instead.';

// Turns a stored group into what the preview card displays.
function presentGroup(group, userId) {
  const blocker = getJoinBlocker(group, userId);
  const status = getGroupStatusLabel(group);
  return {
    code: group.code,
    groupName: group.groupName,
    restaurantName: group.provider?.name ?? 'Unknown restaurant',
    deadline: group.deadline,
    organizerName: group.organizerName,
    statusLabel: status.toUpperCase(),
    blockedMessage: blocker?.message ?? null,
  };
}

// ViewModel for JoinGroupOrderScreen: owns the code field, the group lookup and
// join flows, and the QR scanner state. `onJoined` only handles navigation.
export default function useJoinGroupOrderViewModel({ user, onJoined }) {
  const [groupCode, setGroupCodeState] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [foundGroup, setFoundGroup] = useState(null);
  const [pendingAction, setPendingAction] = useState(null); // 'search' | 'join'

  const [permission, requestPermission, getPermission] = useCameraPermission();
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanError, setScanError] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [permissionError, setPermissionError] = useState(null);
  const [cameraKey, setCameraKey] = useState(0);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  // Android stops showing the system dialog after the user declines twice, so
  // two declines are treated as blocked even if the device still says it can ask.
  const [declinedCount, setDeclinedCount] = useState(0);

  // Refs block repeat taps and repeat camera events before state re-renders.
  const busyRef = useRef(false);
  const hasJoinedRef = useRef(false);
  const scanLockRef = useRef(true);
  const requestingRef = useRef(false);
  const declinedRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Re-check permission when the user returns from the Settings app.
  useOnAppActive(isScannerOpen, () => {
    Promise.resolve(getPermission()).catch((error) => {
      console.error('Camera permission check failed', error);
      setPermissionError(PERMISSION_ERROR);
    });
  });

  // Runs one search or join at a time.
  const runExclusive = async (action, failureMessage, task) => {
    if (busyRef.current || hasJoinedRef.current) return;
    busyRef.current = true;
    setPendingAction(action);
    try {
      await task();
    } catch (error) {
      console.error(`Group ${action} failed`, error);
      setFormError(failureMessage);
    } finally {
      busyRef.current = false;
      setPendingAction(null);
    }
  };

  const setGroupCode = (text) => {
    if (busyRef.current) return;
    setGroupCodeState(text);
    setErrors({});
    setFormError(null);
    setFoundGroup(null);
  };

  const lookUp = async (code) => {
    if (busyRef.current || hasJoinedRef.current) return;

    const nextErrors = validateJoinGroupForm({ groupCode: code });
    setErrors(nextErrors);
    setFormError(null);
    setFoundGroup(null);
    if (Object.keys(nextErrors).length > 0) return;

    if (!user?.userId) {
      setFormError(SIGN_IN_ERROR);
      return;
    }

    await runExclusive('search', SEARCH_ERROR, async () => {
      const group = await fetchGroupByCode(code, { refresh: true });
      if (!group) {
        setErrors({ groupCode: getJoinBlocker(null).message });
        return;
      }
      setFoundGroup(presentGroup(group, user.userId));
    });
  };

  const confirmJoin = async () => {
    if (!foundGroup || foundGroup.blockedMessage) return;

    if (!user?.userId) {
      setFormError(SIGN_IN_ERROR);
      return;
    }

    await runExclusive('join', JOIN_ERROR, async () => {
      setFormError(null);
      let joined;
      try {
        joined = await joinGroup(foundGroup.code, user);
        await flushGroupPersistence();
        await fetchGroupByCode(foundGroup.code, { refresh: true });
      } catch (error) {
        // Unexpected failures are handled by runExclusive's generic message.
        if (!(error instanceof GroupRuleError)) throw error;

        // The group changed since the lookup, so show its current state.
        const latest = await getGroupDetails(foundGroup.code);
        if (!latest) {
          setFoundGroup(null);
          setErrors({ groupCode: error.message });
          return;
        }
        const presented = presentGroup(latest, user.userId);
        setFoundGroup(presented);
        if (!presented.blockedMessage) setFormError(error.message);
        return;
      }

      hasJoinedRef.current = true;
      // Do not navigate if the user already left this screen.
      if (!isMountedRef.current) return;
      try {
        await onJoined(joined.code);
      } catch (error) {
        console.error('Opening the joined group failed', error);
        setFormError(OPEN_ERROR);
      }
    });
  };

  // Asks the device for camera access, one request at a time, and tells the user
  // what happened so the button never looks like it did nothing.
  const askForPermission = async () => {
    if (requestingRef.current) return;
    requestingRef.current = true;
    setIsRequestingPermission(true);
    setPermissionError(null);
    try {
      const response = await requestPermission();
      if (!isMountedRef.current || !response) return;

      if (response.granted) {
        declinedRef.current = 0;
        setDeclinedCount(0);
        return;
      }
      // A permanent denial counts as two declines, so it is blocked straight away.
      declinedRef.current = response.canAskAgain === false ? 2 : declinedRef.current + 1;
      setDeclinedCount(declinedRef.current);
      setPermissionError(declinedRef.current >= 2 ? BLOCKED_ERROR : DENIED_ERROR);
    } catch (error) {
      console.error('Camera permission request failed', error);
      if (isMountedRef.current) setPermissionError(PERMISSION_ERROR);
    } finally {
      requestingRef.current = false;
      if (isMountedRef.current) setIsRequestingPermission(false);
    }
  };

  const openScanner = async () => {
    if (busyRef.current || hasJoinedRef.current) return;
    scanLockRef.current = false;
    setScanError(null);
    setCameraError(null);
    setPermissionError(null);
    setIsScannerOpen(true);
    if (
      !permission?.granted &&
      permission?.canAskAgain !== false &&
      declinedRef.current < 2
    ) {
      await askForPermission();
    }
  };

  const closeScanner = () => {
    scanLockRef.current = true;
    setIsScannerOpen(false);
  };

  const handleBarcodeScanned = async (result) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;

    const parsed = parseInvitationQr(result?.data);
    if (parsed.error) {
      setScanError(parsed.error);
      return;
    }
    setIsScannerOpen(false);
    setGroupCodeState(parsed.code);
    await lookUp(parsed.code);
  };

  const handleCameraError = (error) => {
    console.error('Camera failed to start', error);
    scanLockRef.current = true;
    setCameraError(CAMERA_ERROR);
  };

  const retryScan = () => {
    scanLockRef.current = false;
    setScanError(null);
    if (cameraError) {
      setCameraError(null);
      setCameraKey((key) => key + 1); // remounts the camera
    }
  };

  const openSettings = async () => {
    setPermissionError(null);
    try {
      await openAppSettings();
    } catch (error) {
      console.error('Opening settings failed', error);
      setPermissionError(SETTINGS_ERROR);
    }
  };

  let permissionStatus = 'checking';
  if (permission?.granted) permissionStatus = 'granted';
  else if (permission?.canAskAgain === false || declinedCount >= 2) permissionStatus = 'blocked';
  else if (permission) permissionStatus = 'askable';

  return {
    groupCode,
    errors,
    formError,
    foundGroup,
    isSearching: pendingAction === 'search',
    isJoining: pendingAction === 'join',
    isBusy: pendingAction !== null,
    setGroupCode,
    findGroup: () => lookUp(groupCode),
    confirmJoin,
    openScanner,
    scanner: {
      visible: isScannerOpen,
      permissionStatus,
      isRequestingPermission,
      permissionError,
      scanError,
      cameraError,
      cameraKey,
      onClose: closeScanner,
      onRequestPermission: askForPermission,
      onOpenSettings: openSettings,
      onBarcodeScanned: handleBarcodeScanned,
      onCameraError: handleCameraError,
      onRetry: retryScan,
    },
  };
}
