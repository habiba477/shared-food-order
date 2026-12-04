import Constants from 'expo-constants';

export function isRunningInExpoGo() {
  return Constants.executionEnvironment === 'storeClient';
}

export function isGoogleMapsConfigured() {
  return isRunningInExpoGo() || Boolean(Constants.expoConfig?.extra?.googleMapsConfigured);
}

export function getMapsUnavailableMessage() {
  return 'Map view is not ready on this device yet. You can still browse restaurants in List view.';
}

let mapsModule;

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
