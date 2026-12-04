import { Linking } from 'react-native';

export function openAppSettings() {
  return Linking.openSettings();
}
