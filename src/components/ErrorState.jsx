import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import AppButton from './AppButton';

// Full-section error with an optional Retry button. Pass `onRetry` only for
// errors a retry can fix (see isRetryable in utils/errors).
export default function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
}) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <View style={styles.box}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
      {onRetry ? <AppButton title={retryLabel} variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  box: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerTint,
  },
  title: {
    ...typography.heading,
    color: colors.danger,
  },
  message: {
    ...typography.body,
    color: colors.danger,
    marginTop: spacing.xs,
  },
});
