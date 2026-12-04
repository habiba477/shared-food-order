// Dynamic Expo config. Extends app.json and injects the Google Maps API key
// from the environment, so the key is NEVER stored in source control.
//
//   GOOGLE_MAPS_ANDROID_API_KEY=...   in .env.local (git-ignored) for local builds,
//                                     or an EAS environment variable for cloud builds.
//
// The native Google Maps key is embedded when the Android app is built.
module.exports = ({ config }) => {
  const apiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      'expo-dev-client',
      ['expo-image-picker', { photosPermission: 'Allow Akeela to choose complaint photos.', cameraPermission: 'Camera access is used to scan group invitation QR codes.', microphonePermission: false }],
      ['react-native-maps', { androidGoogleMapsApiKey: apiKey }],
    ],
    extra: {
      ...config.extra,
      // Only a boolean is exposed to the JavaScript bundle, never the key itself.
      googleMapsConfigured: Boolean(apiKey),
    },
  };
};
