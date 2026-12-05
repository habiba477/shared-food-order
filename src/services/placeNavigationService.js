import { Linking } from 'react-native';

export async function openPlaceInMaps(uri) {
  const value = String(uri || '').trim();
  if (!/^https:\/\/(?:www\.)?openstreetmap\.org\//i.test(value)) {
    throw new Error('The map link is not valid.');
  }
  await Linking.openURL(value);
}
