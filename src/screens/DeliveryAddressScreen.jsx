import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppButton from '../components/AppButton';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import TextField from '../components/TextField';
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
  const { state, actions } = useDeliveryAddressViewModel({ initialAddress, savedAddresses, defaultAddressId, onConfirm });
  const field = (key) => ({
    value: state.form[key],
    onChangeText: (value) => actions.update(key, value),
    error: state.errors[key],
  });

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title={mode === 'saved' ? 'Address details' : 'Delivery address'} onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.title}>{mode === 'saved' ? 'Save delivery address' : 'Where should we deliver?'}</Text>
          <Text style={styles.subtitle}>Add a complete address and a mobile number the delivery contact can reach.</Text>
        </View>

        {mode !== 'saved' && savedAddresses.length > 0 ? (
          <View style={styles.savedSection}>
            <Text style={styles.sectionTitle}>Choose a saved address</Text>
            {state.savedAddresses.map((address) => {
              const selected = state.selectedAddressId === address.id;
              return (
                <TouchableOpacity
                  key={address.id}
                  style={[styles.savedCard, selected && styles.savedCardSelected]}
                  onPress={() => actions.selectSavedAddress(address)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.savedCardHeader}>
                    <Text style={styles.savedLabel}>{address.label || 'Delivery address'}</Text>
                    {address.id === defaultAddressId ? <Text style={styles.defaultTag}>DEFAULT</Text> : null}
                  </View>
                  <Text style={styles.savedLine}>{address.recipient} · {address.phone}</Text>
                  <Text style={styles.savedLine}>{address.addressText}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.addAnother} onPress={actions.startNewAddress}>
              <Text style={styles.addAnotherText}>+ Use a new address</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.formCard}>
          <TextField label="Address label *" placeholder="Home, Work, etc." autoCapitalize="words" {...field('label')} />
          <TextField label="Recipient name *" placeholder="Your name" autoCapitalize="words" {...field('recipient')} />
          <TextField label="Mobile number *" placeholder="010 1234 5678" keyboardType="phone-pad" {...field('phone')} />
          <TextField label="Street and area *" placeholder="Street, district, city" {...field('street')} />
          <View style={styles.row}>
            <View style={styles.half}><TextField label="Building *" placeholder="Building no." {...field('building')} /></View>
            <View style={styles.half}><TextField label="Apartment" placeholder="Floor / unit" {...field('apartment')} /></View>
          </View>
          <AppButton title={state.isSettingLocation ? 'Getting location…' : state.form.latitude && state.form.longitude ? 'Update map pin from current location' : 'Pin current location on map'} variant="secondary" onPress={actions.pinCurrentLocation} disabled={state.isSettingLocation} />
          {state.locationMessage ? <Text style={styles.locationHint}>{state.locationMessage}</Text> : null}
          <TextField label="Delivery instructions (optional)" placeholder="Landmark, gate code, etc." multiline numberOfLines={3} textAlignVertical="top" {...field('instructions')} />
          {mode !== 'saved' ? (
            <>
              <AppButton title={state.saveAddress ? 'Save this address to my account' : 'Do not save this address'} variant="secondary" onPress={() => actions.setSaveAddress(!state.saveAddress)} />
              <Text style={styles.saveHint}>{state.saveAddress ? 'This address will be linked to your account and available next time.' : 'This address will be used only for this order.'}</Text>
            </>
          ) : null}
        </View>
        <FormMessage message={state.formError} />
        <AppButton title={state.isSubmitting ? 'Saving...' : mode === 'saved' ? 'Save address' : 'Confirm and continue'} onPress={actions.submit} disabled={state.isSubmitting} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  intro: { marginBottom: spacing.xs },
  title: { ...typography.title, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, lineHeight: 22, marginTop: spacing.xs },
  savedSection: { gap: spacing.sm },
  sectionTitle: { ...typography.heading, color: colors.text },
  savedCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  savedCardSelected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  savedCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  savedLabel: { ...typography.body, fontWeight: '700', color: colors.text },
  defaultTag: { ...typography.eyebrow, color: colors.primary },
  savedLine: { ...typography.label, color: colors.textMuted },
  addAnother: { paddingVertical: spacing.sm },
  addAnotherText: { ...typography.label, color: colors.primary, fontWeight: '700' },
  formCard: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  saveHint: { ...typography.label, color: colors.textMuted },
  locationHint: { ...typography.label, color: colors.textMuted, lineHeight: 18 },
});
