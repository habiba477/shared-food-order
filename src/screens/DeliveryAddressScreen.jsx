
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import AppButton from '../components/AppButton';
import AddressLocationPickerMap from '../components/AddressLocationPickerMap';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import TextField from '../components/TextField';
import { paymentImages } from '../constants/images';
import { colors, radius, spacing, typography } from '../theme/theme';
import useDeliveryAddressViewModel from '../viewmodels/useDeliveryAddressViewModel';

export default function DeliveryAddressScreen({
  initialAddress,
  savedAddresses = [],
  defaultAddressId,
  mode = 'checkout',
  onBack,
  onConfirm,
}) {
  const { state, actions } = useDeliveryAddressViewModel({
    initialAddress,
    savedAddresses,
    defaultAddressId,
    onConfirm,
  });

  const field = (key) => ({
    value: state.form[key],
    onChangeText: (value) => actions.update(key, value),
    error: state.errors[key],
  });

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader
        title={mode === 'saved' ? 'Address details' : 'Delivery address'}
        onBack={onBack}
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <Text style={styles.title}>
            {mode === 'saved'
              ? 'Save delivery address'
              : 'Where should we deliver?'}
          </Text>

          <Text style={styles.subtitle}>
            Add a complete address and a mobile number the delivery contact
            can reach.
          </Text>
        </View>

        {mode !== 'saved' && savedAddresses.length > 0 ? (
          <View style={styles.savedSection}>
            <Text style={styles.sectionTitle}>
              Choose a saved address
            </Text>

            {state.savedAddresses.map((address) => {
              const selected =
                state.selectedAddressId === address.id;

              return (
                <TouchableOpacity
                  key={address.id}
                  style={[
                    styles.savedCard,
                    selected && styles.savedCardSelected,
                  ]}
                  onPress={() => actions.selectSavedAddress(address)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.savedCardHeader}>
                    <Text style={styles.savedLabel}>
                      {address.label || 'Delivery address'}
                    </Text>

                    {address.id === defaultAddressId ? (
                      <Text style={styles.defaultTag}>DEFAULT</Text>
                    ) : null}
                  </View>

                  <Text style={styles.savedLine}>
                    {address.recipient} · {address.phone}
                  </Text>

                  <Text style={styles.savedLine}>
                    {address.addressText}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.addAnother}
              onPress={actions.startNewAddress}
            >
              <Text style={styles.addAnotherText}>
                + Use a new address
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.formCard}>
          <TextField
            label="Address label *"
            placeholder="Home, Work, etc."
            autoCapitalize="words"
            {...field('label')}
          />

          <TextField
            label="Recipient name *"
            placeholder="Your name"
            autoCapitalize="words"
            {...field('recipient')}
          />

          <TextField
            label="Mobile number *"
            placeholder="010 1234 5678"
            keyboardType="phone-pad"
            {...field('phone')}
          />

          <TextField
            label="Street and area *"
            placeholder="Street, district, city"
            {...field('street')}
          />

          <View style={styles.row}>
            <View style={styles.half}>
              <TextField
                label="Building *"
                placeholder="Building no."
                {...field('building')}
              />
            </View>

            <View style={styles.half}>
              <TextField
                label="Apartment"
                placeholder="Floor / unit"
                {...field('apartment')}
              />
            </View>
          </View>

          <AppButton
            title={
              state.isSettingLocation
                ? 'Getting location…'
                : state.form.latitude && state.form.longitude
                  ? 'Update map pin from current location'
                  : 'Pin current location on map'
            }
            variant="secondary"
            onPress={actions.pinCurrentLocation}
            disabled={state.isSettingLocation}
          />

          <AppButton
            title="Choose location on interactive map"
            variant="secondary"
            onPress={actions.openMapPicker}
            disabled={state.isSettingLocation}
          />

          {state.isMapPickerOpen && state.mapCoordinate ? (
            <View style={styles.mapPickerCard}>
              <Text style={styles.mapPickerTitle}>
                Move the pin to your delivery location
              </Text>

              <Text style={styles.mapPickerHint}>
                Drag the orange pin, or tap anywhere on the map to move it.
              </Text>

              <View style={styles.mapPicker}>
                <AddressLocationPickerMap
                  coordinate={state.mapCoordinate}
                  onCoordinateChange={actions.updateMapCoordinate}
                />
              </View>

              <Text style={styles.coordinateText}>
                {state.mapCoordinate.latitude.toFixed(6)},{' '}
                {state.mapCoordinate.longitude.toFixed(6)}
              </Text>

              <AppButton
                title={
                  state.isResolvingAddress
                    ? 'Finding address…'
                    : 'Use this location'
                }
                onPress={actions.confirmMapLocation}
                disabled={state.isResolvingAddress}
              />

              <AppButton
                title="Cancel"
                variant="secondary"
                onPress={actions.cancelMapPicker}
                disabled={state.isResolvingAddress}
              />
            </View>
          ) : null}

          {state.locationMessage ? (
            <Text style={styles.locationHint}>
              {state.locationMessage}
            </Text>
          ) : null}

          <TextField
            label="Delivery instructions (optional)"
            placeholder="Landmark, gate code, etc."
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            {...field('instructions')}
          />

          {mode !== 'saved' ? (
            <>
              <AppButton
                title={
                  state.saveAddress
                    ? 'Save this address to my account'
                    : 'Do not save this address'
                }
                variant="secondary"
                onPress={() =>
                  actions.setSaveAddress(!state.saveAddress)
                }
              />

              <Text style={styles.saveHint}>
                {state.saveAddress
                  ? 'This address will be linked to your account and available next time.'
                  : 'This address will be used only for this order.'}
              </Text>
            </>
          ) : null}
        </View>

        {mode !== 'saved' ? (
          <View style={styles.paymentCard}>
            <Text style={styles.sectionTitle}>Payment method</Text>

            <Text style={styles.paymentHint}>
              Choose how you would like to pay when your order arrives.
            </Text>

            {state.paymentMethods.map((method) => {
              const selected =
                state.paymentMethod === method.value;

              return (
                <TouchableOpacity
                  key={method.value}
                  style={[
                    styles.paymentOption,
                    selected && styles.paymentOptionSelected,
                  ]}
                  onPress={() =>
                    actions.selectPaymentMethod(method.value)
                  }
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Image
                    source={paymentImages[method.image]}
                    style={styles.paymentImage}
                    resizeMode="contain"
                  />

                  <View style={styles.paymentText}>
                    <Text style={styles.paymentLabel}>
                      {method.label}
                    </Text>

                    <Text style={styles.paymentDescription}>
                      {method.description}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected ? (
                      <View style={styles.radioInner} />
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <FormMessage message={state.formError} />

        <AppButton
          title={
            state.isSubmitting
              ? 'Saving...'
              : mode === 'saved'
                ? 'Save address'
                : 'Confirm and continue'
          }
          onPress={actions.submit}
          disabled={state.isSubmitting}
        />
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
  intro: {
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  savedSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
  },
  savedCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  savedCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  savedCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedLabel: {
    ...typography.body,
    fontWeight: '700',
    color: colors.text,
  },
  defaultTag: {
    ...typography.eyebrow,
    color: colors.primary,
  },
  savedLine: {
    ...typography.label,
    color: colors.textMuted,
  },
  addAnother: {
    paddingVertical: spacing.sm,
  },
  addAnotherText: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  saveHint: {
    ...typography.label,
    color: colors.textMuted,
  },
  locationHint: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 18,
  },
  mapPickerCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  mapPickerTitle: {
    ...typography.heading,
    color: colors.text,
  },
  mapPickerHint: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 18,
  },
  mapPicker: {
    height: 300,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  coordinateText: {
    ...typography.label,
    color: colors.textMuted,
    textAlign: 'center',
  },
  paymentCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  paymentHint: {
    ...typography.label,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  paymentOption: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  paymentOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  paymentImage: {
    width: 52,
    height: 52,
  },
  paymentText: {
    flex: 1,
    gap: 4,
  },
  paymentLabel: {
    ...typography.body,
    color: colors.text,
    fontWeight: '700',
  },
  paymentDescription: {
    ...typography.label,
    color: colors.textMuted,
  },
  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: colors.primary,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
});
