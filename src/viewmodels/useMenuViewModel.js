import { useCallback, useState } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import { isItemOrderable } from '../models/MenuItem';
import { isRestaurantOrderable } from '../models/Restaurant';
import { fetchMenu } from '../repositories/restaurantRepository';

export const ITEM_NOT_ORDERABLE_MESSAGE = 'This item cannot be ordered right now.';

export default function useMenuViewModel({ providerId, navigation = {} } = {}) {
  const { onBack, onAddToCart, onViewCart } = navigation;
  const [selectedItemId, setSelectedItemId] = useState(null);

  const { data, error: latestError, reload, isFor } = useAsyncData(() => fetchMenu(providerId), [providerId]);

  const current = isFor(providerId);
  const error = current ? latestError : null;
  const menu = current ? data : null;
  const restaurant = menu?.provider ?? null;
  const items = menu?.items ?? [];
  const sections = menu?.sections ?? [];

  const status = error ? 'error' : menu ? 'ready' : 'loading';

  const restaurantAvailable = isRestaurantOrderable(restaurant);

  // The selected item is looked up in the loaded menu, so it can never be stale or foreign.
  const selectedItem = items.find((item) => item.menuItemId === selectedItemId) ?? null;

  const findMenuItem = (item) => items.find((candidate) => candidate.menuItemId === item?.menuItemId);

  const selectItem = useCallback(
    (item) => {
      const found = findMenuItem(item);
      if (!found || !found.isAvailable) return false;
      setSelectedItemId(found.menuItemId);
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [menu]
  );

  const closeItem = useCallback(() => setSelectedItemId(null), []);

  const addToCart = useCallback(
    (item) => {
      const target = findMenuItem(item ?? selectedItem);
      if (!isItemOrderable(restaurant, target)) {
        return { ok: false, message: ITEM_NOT_ORDERABLE_MESSAGE };
      }
      onAddToCart?.(target);
      setSelectedItemId(null);
      return { ok: true };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [menu, selectedItem, onAddToCart]
  );

  const retry = useCallback(() => {
    setSelectedItemId(null);
    reload();
  }, [reload]);

  return {
    state: {
      status, // 'loading' | 'ready' | 'error'
      error, // { code, message } with a user-safe message, or null
      restaurant,
      title: restaurant ? `${restaurant.name} menu` : 'Menu',
      sections,
      isEmpty: status === 'ready' && items.length === 0,
      restaurantAvailable,
      showUnavailableBanner: status === 'ready' && !restaurantAvailable,
      selectedItem,
      selectedItemOrderable: isItemOrderable(restaurant, selectedItem),
    },
    actions: {
      selectItem,
      closeItem,
      addToCart,
      retry,
      goBack: () => onBack?.(),
      viewCart: () => onViewCart?.(),
    },
  };
}
