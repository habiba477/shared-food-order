import useAsyncData from '../hooks/useAsyncData';
import { createCuisine } from '../models/Cuisine';
import { fetchCuisines, fetchFeaturedRestaurants } from '../repositories/restaurantRepository';
import { isRetryable } from '../utils/errors';
import { validateProviderId } from '../utils/validation';

export const DEFAULT_FEATURED_LIMIT = 4;

// One section's state. A result is only trusted when it was produced for the CURRENT inputs
// (`current`), so changed inputs never show the previous inputs' items or error.
function toSection({ data, latestError, current }) {
  const error = current ? latestError : null;
  const items = current && data ? data : [];
  const status = error ? 'error' : current && data ? 'ready' : 'loading';
  return {
    status, // 'loading' | 'ready' | 'error'
    error, // { code, message } with a user-safe message, or null
    canRetry: Boolean(error) && isRetryable(error),
    items,
    isEmpty: status === 'ready' && items.length === 0,
  };
}

export default function useHomeViewModel({
  displayName,
  featuredLimit = DEFAULT_FEATURED_LIMIT,
  navigation = {},
} = {}) {
  const {
    onSearchPress,
    onCuisinePress,
    onBrowsePress,
    onProviderPress,
    onGroupOrderPress,
    onCartPress,
    onNotificationsPress,
    onProfilePress,
    onMyGroupsPress,
  } = navigation;

  const cuisinesRequest = useAsyncData(() => fetchCuisines(), []);
  const featuredRequest = useAsyncData(() => fetchFeaturedRestaurants({ limit: featuredLimit }), [featuredLimit]);

  const cuisines = toSection({
    data: cuisinesRequest.data,
    latestError: cuisinesRequest.error,
    current: cuisinesRequest.isFor(),
  });
  const featured = toSection({
    data: featuredRequest.data,
    latestError: featuredRequest.error,
    current: featuredRequest.isFor(featuredLimit),
  });

  const hasName = typeof displayName === 'string' && displayName.trim().length > 0;

  return {
    state: {
      greeting: `Hello, ${hasName ? displayName : 'there'}`,
      cuisines,
      featured,
    },
    actions: {
      openSearch: () => onSearchPress?.(),

      openCuisine: (name) => {
        const cuisine = createCuisine(name);
        if (!cuisine) return false;
        onCuisinePress?.(cuisine.name);
        return true;
      },
      openBrowse: () => onBrowsePress?.(),

      openRestaurant: (providerId) => {
        if (validateProviderId(providerId)) return false;
        onProviderPress?.(providerId);
        return true;
      },
      openGroupOrder: () => onGroupOrderPress?.(),
      openCart: () => onCartPress?.(),
      openNotifications: () => onNotificationsPress?.(),
      openProfile: () => onProfilePress?.(),
      openMyGroups: () => onMyGroupsPress?.(),
      retryCuisines: cuisinesRequest.reload,
      retryFeatured: featuredRequest.reload,
    },
  };
}
