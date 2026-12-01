import Constants from 'expo-constants';

// True when the build was made with a Google Maps API key (see app.config.js).
// Only this boolean reaches the JavaScript bundle, never the key itself.
export function isGoogleMapsConfigured() {
  return Boolean(Constants.expoConfig?.extra?.googleMapsConfigured);
}

let mapsModule;

// Loads react-native-maps lazily and safely. If the native module is missing
// (e.g. an unsuitable build), this returns null instead of crashing the whole app.
export function loadMapsModule() {
  if (mapsModule === undefined) {
    try {
      // eslint-disable-next-line global-require
      mapsModule = require('react-native-maps');
    } catch {
      mapsModule = null;
    }
  }
  return mapsModule;
}
