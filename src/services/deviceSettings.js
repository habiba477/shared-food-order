import { Linking } from 'react-native';

// Platform service: opens this app's page in the phone's Settings (for example so the user can
// re-enable location access). Kept out of the ViewModels so they have no React Native imports.
export function openAppSettings() {
  return Linking.openSettings();
}
