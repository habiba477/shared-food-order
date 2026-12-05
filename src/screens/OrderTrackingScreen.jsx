
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import AppButton from '../components/AppButton';
import Icon from '../components/Icon';
import DeliveryRouteMap from '../components/DeliveryRouteMap';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { icons } from '../constants/images';
import { colors, radius, spacing, typography } from '../theme/theme';
import useOrderTrackingViewModel from '../viewmodels/useOrderTrackingViewModel';

export default function OrderTrackingScreen({
  onBack,
  order,
  address,
  restaurant,
  onFinish,
  onOrderUpdate,
}) {
  const { state, actions } = useOrderTrackingViewModel({
    order,
    address,
    restaurant,
    onOrderUpdate,
  });

  const confirmCancel = () =>
    Alert.alert(
      'Cancel this order?',
      'You can cancel only before the restaurant starts preparing it.',
      [
        { text: 'Keep order', style: 'cancel' },
        {
          text: 'Cancel order',
          style: 'destructive',
          onPress: async () => {
            try {
              await actions.cancel();
            } catch (error) {
              Alert.alert(
                'Could not cancel order',
                error?.message || 'Please try again.',
              );
            }
          },
        },
      ],
    );

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Order tracking" onBack={onBack} />

      <ScrollView
        className="flex-1"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.successIcon}>
            <Image source={icons.check} style={styles.successImage} />
          </View>

          <Text style={styles.title}>{state.title}</Text>

          <Text style={styles.subtitle}>
            Reference #{state.reference}
          </Text>

          <View style={styles.statusCard}>
            <Text style={styles.etaLabel}>CURRENT STATUS</Text>
            <Text style={styles.statusValue}>{state.status}</Text>

            {state.createdAt ? (
              <Text style={styles.createdAt}>
                Placed {state.createdAt}
              </Text>
            ) : null}

            {state.updatedAt ? (
              <Text style={styles.createdAt}>
                Updated {state.updatedAt}
              </Text>
            ) : null}
          </View>
        </View>

        {state.isCancelled ? (
          <View style={styles.cancelledBanner}>
            <Text style={styles.cancelledText}>
              This order has been cancelled. Contact support if you need help.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Order progress</Text>

            {state.steps.map((status, index) => {
              const complete =
                state.isDelivered || index < state.step;

              const current =
                !state.isDelivered && index === state.step;

              return (
                <View key={status.title} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View
                      style={[
                        styles.dot,
                        complete && styles.dotComplete,
                        current && styles.dotCurrent,
                      ]}
                    >
                      {complete ? (
                        <Icon
                          name="check"
                          size={12}
                          color="#FFFFFF"
                          strokeWidth={2.5}
                        />
                      ) : null}
                    </View>

                    {index < state.steps.length - 1 ? (
                      <View
                        style={[
                          styles.line,
                          index < state.step && styles.lineComplete,
                        ]}
                      />
                    ) : null}
                  </View>

                  <View style={styles.timelineContent}>
                    <Text
                      style={[
                        styles.statusTitle,
                        !complete && !current && styles.pending,
                      ]}
                    >
                      {status.title}
                    </Text>

                    <Text style={styles.statusDetail}>
                      {status.detail}
                    </Text>

                    {current ? (
                      <Text style={styles.currentLabel}>
                        Current step
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {state.canCancel ? (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={confirmCancel}
            accessibilityRole="button"
          >
            <Text style={styles.cancelButtonText}>Cancel order</Text>
          </TouchableOpacity>
        ) : null}

        {state.isOutForDelivery ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Delivery map</Text>

            <DeliveryRouteMap
              restaurant={restaurant}
              address={address || order?.deliveryAddress}
              route={state.deliveryRoute}
              animateDeliveryRider={state.isDemoTracking}
              onDeliveryArrived={actions.markDeliveryArrived}
            />
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Delivery destination</Text>

          <Text style={styles.addressName}>{state.recipient}</Text>

          <Text style={styles.addressText}>{state.addressLine}</Text>

          {state.phone ? (
            <Text style={styles.addressText}>{state.phone}</Text>
          ) : null}
        </View>

        <AppButton title="Back to home" onPress={onFinish} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  successIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.successTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  successImage: {
    width: 34,
    height: 34,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  statusCard: {
    marginTop: spacing.md,
    width: '100%',
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  etaLabel: {
    ...typography.eyebrow,
    color: colors.primary,
  },
  statusValue: {
    ...typography.title,
    color: colors.primary,
    marginTop: spacing.xs,
  },
  createdAt: {
    ...typography.label,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
    marginBottom: spacing.md,
  },
  timelineRow: {
    flexDirection: 'row',
    minHeight: 64,
  },
  timelineRail: {
    alignItems: 'center',
    width: 28,
    marginRight: spacing.sm,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  dotComplete: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  dotCurrent: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  lineComplete: {
    backgroundColor: colors.success,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: spacing.md,
  },
  statusTitle: {
    ...typography.body,
    color: colors.text,
    fontWeight: '700',
  },
  pending: {
    color: colors.textMuted,
    fontWeight: '400',
  },
  statusDetail: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 18,
    marginTop: 3,
  },
  currentLabel: {
    ...typography.label,
    color: colors.primary,
    marginTop: 3,
  },
  addressName: {
    ...typography.body,
    color: colors.text,
    fontWeight: '700',
  },
  addressText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xs,
    lineHeight: 21,
  },
  cancelledBanner: {
    backgroundColor: colors.dangerTint,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  cancelledText: {
    ...typography.body,
    color: colors.danger,
  },
  cancelButton: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  cancelButtonText: {
    ...typography.body,
    color: colors.danger,
    fontWeight: '700',
  },
});
