import { CameraView } from 'expo-camera';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import AppButton from './AppButton';
import FormMessage from './FormMessage';
import ScreenContainer from './ScreenContainer';
import ScreenHeader from './ScreenHeader';

// Presentation only: all state and decisions arrive through props.
export default function QrScannerModal({
  visible,
  permissionStatus,
  isRequestingPermission,
  permissionError,
  scanError,
  cameraError,
  cameraKey,
  onClose,
  onRequestPermission,
  onOpenSettings,
  onBarcodeScanned,
  onCameraError,
  onRetry,
}) {
  const renderContent = () => {
    if (permissionStatus === 'checking') {
      return (
        <>
          <Text style={styles.message}>Checking camera access...</Text>
          <AppButton
            title={isRequestingPermission ? 'Requesting access...' : 'Allow camera access'}
            onPress={onRequestPermission}
            disabled={isRequestingPermission}
          />
        </>
      );
    }

    if (permissionStatus === 'askable') {
      return (
        <>
          <Text style={styles.message}>
            Camera access is needed to scan a group invitation QR code.
          </Text>
          <AppButton
            title={isRequestingPermission ? 'Requesting access...' : 'Allow camera access'}
            onPress={onRequestPermission}
            disabled={isRequestingPermission}
          />
        </>
      );
    }

    if (permissionStatus === 'blocked') {
      return (
        <>
          <Text style={styles.message}>
            Camera access is turned off. Enable it in Settings to scan, or type the code instead.
          </Text>
          <AppButton title="Open Settings" onPress={onOpenSettings} />
        </>
      );
    }

    if (cameraError) {
      return (
        <>
          <FormMessage message={cameraError} />
          <AppButton title="Try again" onPress={onRetry} />
        </>
      );
    }

    return (
      <>
        <View style={styles.preview}>
          <CameraView
            key={cameraKey}
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scanError ? undefined : onBarcodeScanned}
            onMountError={onCameraError}
          />
        </View>
        <FormMessage message={scanError} />
        {scanError ? (
          <AppButton title="Scan again" onPress={onRetry} />
        ) : (
          <Text style={styles.message}>Point the camera at a group invitation QR code.</Text>
        )}
      </>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScreenContainer>
        <ScreenHeader title="Scan QR Code" onBack={onClose} />
        <View style={styles.content}>
          <FormMessage message={permissionError} />
          {visible && renderContent()}
          <AppButton title="Enter code manually" variant="secondary" onPress={onClose} />
        </View>
      </ScreenContainer>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  preview: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: radius.md,
    marginBottom: spacing.md,
    backgroundColor: colors.disabled,
  },
  camera: {
    flex: 1,
  },
  message: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
