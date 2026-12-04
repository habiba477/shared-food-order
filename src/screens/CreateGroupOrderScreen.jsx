import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import TextField from '../components/TextField';
import { colors, radius, spacing, typography } from '../theme/theme';
import useCreateGroupOrderViewModel from '../viewmodels/useCreateGroupOrderViewModel';

export default function CreateGroupOrderScreen({ providerId, user, onBack, onCreated }) {
  const {
    providerName,
    groupName,
    deadline,
    deliveryNotes,
    errors,
    formError,
    isSubmitting,
    setGroupName,
    setDeadline,
    setDeliveryNotes,
    submit,
  } = useCreateGroupOrderViewModel({ providerId, user, onCreated });

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Create Group Order" onBack={onBack} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.subtitle}>
            Start a group and invite your friends to order together.
          </Text>

          <View style={styles.restaurantCard}>
            <Text style={styles.restaurantLabel}>SELECTED RESTAURANT</Text>
            <Text style={styles.restaurantName}>{providerName}</Text>
          </View>

          <FormMessage message={formError} />

          <TextField
            label="Group Name *"
            value={groupName}
            onChangeText={setGroupName}
            error={errors.groupName}
            placeholder="e.g. Friday Lunch"
            autoCapitalize="words"
            editable={!isSubmitting}
          />

          <TextField
            label="Order Deadline *"
            value={deadline}
            onChangeText={setDeadline}
            error={errors.deadline}
            placeholder="e.g. Today at 2:00 PM"
            autoCorrect={false}
            editable={!isSubmitting}
          />
          <Text style={styles.helperText}>
            Enter when your group should stop accepting orders.
          </Text>

          <TextField
            label="Delivery Notes (Optional)"
            value={deliveryNotes}
            onChangeText={setDeliveryNotes}
            error={errors.deliveryNotes}
            placeholder="e.g. Deliver to Building A"
            multiline
            textAlignVertical="top"
            editable={!isSubmitting}
          />

          <AppButton
            title={isSubmitting ? 'Creating...' : 'Create Group'}
            onPress={submit}
            disabled={isSubmitting}
          />

          <Text style={styles.footerText}>
            You can invite participants after creating your group.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  restaurantCard: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  restaurantLabel: {
    ...typography.eyebrow,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  restaurantName: {
    ...typography.heading,
    color: colors.text,
  },
  helperText: {
    ...typography.label,
    fontWeight: '400',
    color: colors.textMuted,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  footerText: {
    ...typography.label,
    fontWeight: '400',
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
