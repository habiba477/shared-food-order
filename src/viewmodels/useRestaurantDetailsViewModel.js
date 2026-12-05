import { useCallback } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import { summarizeMenu } from '../models/MenuItem';
import { hasCoordinates, isRestaurantOrderable } from '../models/Restaurant';
import { fetchMenu } from '../repositories/restaurantRepository';

export const READ_ONLY_NOTICE =
  "This restaurant is unavailable right now. You can read its menu, but you can't start a group order or order from it until it is available again.";

export default function useRestaurantDetailsViewModel({ providerId, navigation = {} } = {}) {
  const { onBack, onViewMenu } = navigation;

  const { data, error: latestError, reload, isFor } = useAsyncData(() => fetchMenu(providerId), [providerId]);
  const current = isFor(providerId);
  const error = current ? latestError : null;
  const loaded = current ? data : null;
  const restaurant = loaded?.provider ?? null;

  const status = error ? 'error' : loaded ? 'ready' : 'loading';

  const isReadOnly = !isRestaurantOrderable(restaurant);

  let menuSummary = null;
  let infoRows = [];
  if (restaurant) {
    const { total, available } = summarizeMenu(loaded.items);
    menuSummary = {
      total,
      available,
      text: isReadOnly ? 'Unavailable right now (read-only)' : `${available} of ${total} items available`,
    };
    infoRows = [
      { label: 'Address', value: restaurant.address },
      { label: 'Opening hours', value: restaurant.openingHours },
      { label: 'Delivery time', value: restaurant.deliveryTime },
      { label: 'Menu', value: menuSummary.text },
    ];
  }

  let locationMap = null;
  const mapNotice = null;
  if (restaurant && hasCoordinates(restaurant)) {
      locationMap = {
        mapAvailable: true,
        coordinate: { latitude: restaurant.latitude, longitude: restaurant.longitude },
        title: restaurant.name,
        approximate: restaurant.locationSource === 'demo-district',
      };
  }

  const viewMenu = useCallback(() => {
    if (!restaurant) return false;
    onViewMenu?.(restaurant.providerId);
    return true;
  }, [restaurant, onViewMenu]);

  return {
    state: {
      status,
      error,
      restaurant,
      isReadOnly,
      readOnlyNotice: isReadOnly && restaurant ? READ_ONLY_NOTICE : null,
      infoRows,
      menuSummary,
      locationMap,
      mapNotice,
      viewMenuLabel: isReadOnly ? 'View menu (read-only)' : 'View menu',
    },
    actions: {
      viewMenu,
      retry: reload,
      goBack: () => onBack?.(),
    },
  };
}
