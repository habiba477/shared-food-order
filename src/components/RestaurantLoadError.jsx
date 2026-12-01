import { ERROR_CODES, isRetryable } from '../utils/errors';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';

// Shows the right state for a failed restaurant/menu request:
//  - invalid id and unknown restaurant -> a plain "not found" state (a retry cannot help)
//  - anything else (network, server, database, bad data) -> error with Retry
export default function RestaurantLoadError({ error, onRetry, failureTitle = 'Could not load this page' }) {
  if (error.code === ERROR_CODES.INVALID_ID) {
    return <EmptyState title="Invalid restaurant" message={error.message} />;
  }

  if (error.code === ERROR_CODES.RESTAURANT_NOT_FOUND) {
    return <EmptyState title="Restaurant not found" message={error.message} />;
  }

  return (
    <ErrorState
      title={failureTitle}
      message={error.message}
      onRetry={isRetryable(error) ? onRetry : undefined}
    />
  );
}
