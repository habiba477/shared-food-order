export default function useProviderDiscoveryViewModel({ currentUser, providers = [], navigation = {} } = {}) {
  const availableCount = providers.filter((provider) => provider.isAvailable === true).length;
  return {
    state: {
      displayName: currentUser?.displayName || 'there',
      providers,
      availableCount,
    },
    actions: {
      joinGroup: () => navigation.onJoinPress?.(),
      openProvider: (provider) => {
        if (provider?.providerId) navigation.onProviderPress?.(provider);
      },
      startGroup: (provider) => {
        if (provider?.providerId && provider.isAvailable) navigation.onStartGroup?.(provider);
      },
      goBack: () => navigation.onBack?.(),
    },
  };
}
