import { useCallback } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import { summarizeMenu } from '../models/MenuItem';
import { hasCoordinates, isRestaurantOrderable } from '../models/Restaurant';
import { fetchMenu } from '../repositories/restaurantRepository';
import { isGoogleMapsConfigured, loadMapsModule } from '../services/mapsConfig';

// ViewModel for the Restaurant Details screen.
//
//   View  --(actions)-->  ViewModel  --(fetchMenu)-->  Repository  -->  Data source
//   View  <--(state)---   ViewModel   (Models: Restaurant, MenuItem)
//
// Owns: loading / ready / error status, the restaurant, its information rows and the
// "N of M items available" summary. Knows nothing about React Native components or styling.
//
// `navigation` holds the callbacks the app already passes to the screen:
//   { onBack, onViewMenu(providerId) }

export const READ_ONLY_NOTICE =
  "This restaurant is unavailable right now. You can read its menu, but you can't start a group order or order from it until it is available again.";

export default function useRestaurantDetailsViewModel({ providerId, navigation = {} } = {}) {
  const { onBack, onViewMenu } = navigation;

  // The menu is loaded together with the restaurant because the screen shows a menu summary.
  const { data, error: latestError, reload, isFor } = useAsyncData(() => fetchMenu(providerId), [providerId]);

  // Only trust a result (data OR error) that was produced for the restaurant this screen was
  // opened for, so changing the id can never show the previous restaurant's details or error.
  // (A data source answering with a different restaurant is rejected by the repository.)
  const current = isFor(providerId);
  const error = current ? latestError : null;
  const loaded = current ? data : null;
  const restaurant = loaded?.provider ?? null;

  const status = error ? 'error' : loaded ? 'ready' : 'loading';

  // Safe default: a restaurant that is not loaded and available is read-only.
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

  // Small location map: only when maps are configured and the restaurant has a valid location.
  let locationMap = null;
  if (restaurant && hasCoordinates(restaurant) && isGoogleMapsConfigured()) {
    const mapsModule = loadMapsModule();
    if (mapsModule) {
      locationMap = {
        mapsModule,
        coordinate: { latitude: restaurant.latitude, longitude: restaurant.longitude },
        title: restaurant.name,
        approximate: restaurant.locationSource === 'demo-district',
      };
    }
  }

  // Opens the menu of the loaded restaurant. Does nothing (returns false) until it has loaded.
  const viewMenu = useCallback(() => {
    if (!restaurant) return false;
    onViewMenu?.(restaurant.providerId);
    return true;
  }, [restaurant, onViewMenu]);

  return {
    state: {
      status, // 'loading' | 'ready' | 'error'
      error, // { code, message } with a user-safe message, or null
      restaurant,
      isReadOnly,
      readOnlyNotice: isReadOnly && restaurant ? READ_ONLY_NOTICE : null,
      infoRows,
      menuSummary,
      locationMap, // { mapsModule, coordinate, title, approximate } or null
      viewMenuLabel: isReadOnly ? 'View menu (read-only)' : 'View menu',
    },
    actions: {
      viewMenu,
      retry: reload,
      goBack: () => onBack?.(),
    },
  };
}
