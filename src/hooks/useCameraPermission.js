import { useCameraPermissions } from 'expo-camera';

// Presentation/platform hook: the device camera permission as [permission, request, refresh].
// Kept out of the ViewModels so they have no platform (expo-camera) imports.
export default function useCameraPermission() {
  return useCameraPermissions();
}
