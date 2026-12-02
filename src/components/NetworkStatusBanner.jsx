import { StyleSheet, Text, View } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { spacing } from '../theme/theme';

export default function NetworkStatusBanner() {
  const network = useNetInfo();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  if (!offline) return null;

  return (
    <View style={styles.container} accessibilityRole="alert">
      <Text style={styles.message}>You're offline. Your changes are saved on this device and will sync when you're back online.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, backgroundColor: '#FFF3D8' },
  message: { color: '#704D12', fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
