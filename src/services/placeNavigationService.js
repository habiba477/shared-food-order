import { Linking } from 'react-native';

export async function openPlaceInMaps(uri) {
  const value = String(uri || '').trim();
  if (!/^https:\/\/(?:www\.google\.com\/maps\/|maps\.google\.com\/)/i.test(value)) {
    throw new Error('The map link is not valid.');
  }
  await Linking.openURL(value);
}
