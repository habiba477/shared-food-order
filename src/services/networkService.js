import NetInfo from '@react-native-community/netinfo';

export async function getNetworkState() {
  return NetInfo.fetch();
}

export async function isNetworkAvailable() {
  const network = await getNetworkState();

  return Boolean(network?.isConnected) &&
    network?.isInternetReachable !== false;
}