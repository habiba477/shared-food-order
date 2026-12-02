import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = 'akeela.settings';

export async function getPreferences() {
  try {
    const value = await AsyncStorage.getItem(SETTINGS_KEY);
    return value ? JSON.parse(value) : {};
  } catch (error) {
    console.warn('Could not load saved settings. Default settings will be used.', error?.code);
    return {};
  }
}

export async function savePreferences(preferences) {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(preferences));
    return true;
  } catch (error) {
    console.warn('Could not save settings. Please try again.', error?.code);
    return false;
  }
}
