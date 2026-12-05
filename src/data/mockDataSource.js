import { menuItems, providers } from './mockData';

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
