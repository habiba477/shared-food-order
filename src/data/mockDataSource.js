import { menuItems, providers } from './mockData';

// Data-source contract used by restaurantRepository's async API:
//   fetchProviders()            -> Promise<Provider[]>
//   fetchProviderById(id)       -> Promise<Provider | null>
//   fetchMenuItems(providerId)  -> Promise<MenuItem[]>
// A real backend only needs to provide an object with these three methods
// (see setDataSource in restaurantRepository). Screens do not change.
// Sources signal failure by throwing (see sourceError in utils/errors).

export function createMockDataSource({ latencyMs = 250 } = {}) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));

  return {
    async fetchProviders() {
      await wait();
      return providers;
    },
    async fetchProviderById(providerId) {
      await wait();
      return providers.find((provider) => provider.providerId === providerId) ?? null;
    },
    async fetchMenuItems(providerId) {
      await wait();
      return menuItems.filter((item) => item.providerId === providerId);
    },
  };
}
