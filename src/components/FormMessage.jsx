import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';

export default function FormMessage({ message, tone = 'error' }) {
  if (!message) return null;

  return (
    <View style={[styles.box, tone === 'success' && styles.successBox]} accessibilityRole="alert">
      <Text style={[styles.text, tone === 'success' && styles.successText]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerTint,
  },
  text: {
    ...typography.label,
    fontWeight: '500',
    color: colors.danger,
  },
  successBox: { backgroundColor: colors.successTint },
  successText: { color: colors.success },
});
