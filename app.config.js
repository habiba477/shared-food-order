// Dynamic Expo config. Extends app.json and injects the Google Maps API key
// from the environment, so the key is NEVER stored in source control.
//
//   GOOGLE_MAPS_ANDROID_API_KEY=...   in .env.local (git-ignored) for local builds,
//                                     or an EAS environment variable for cloud builds.
//
// Without the variable the app still builds; the map screen shows a
// "map not configured" message instead of crashing.
module.exports = ({ config }) => {
  const apiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      'expo-dev-client',
      ['react-native-maps', { androidGoogleMapsApiKey: apiKey }],
    ],
    extra: {
      ...config.extra,
      // Only a boolean is exposed to the JavaScript bundle, never the key itself.
      googleMapsConfigured: Boolean(apiKey),
    },
  };
};
