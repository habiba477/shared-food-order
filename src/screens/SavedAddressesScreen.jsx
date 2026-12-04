import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppButton from '../components/AppButton';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, radius, spacing, typography } from '../theme/theme';
import useSavedAddressesViewModel from '../viewmodels/useSavedAddressesViewModel';

export default function SavedAddressesScreen({
  addresses = [],
  defaultAddressId,
  onBack,
  onAdd,
  onEdit,
  onSetDefault,
  onDelete,
}) {
  const { state, actions } = useSavedAddressesViewModel({ addresses, defaultAddressId, onAdd, onEdit, onSetDefault, onDelete });
  const confirmDelete = (address) => Alert.alert(
    'Delete address',
    `Remove ${address.label || 'this address'} from your account?`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => actions.delete(address) },
    ],
  );

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Saved addresses" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content}>
        <Text style={styles.intro}>Save your home, work and other delivery locations to your account.</Text>
        {state.isEmpty ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No saved addresses yet</Text>
            <Text style={styles.emptyText}>Add an address once and select it whenever you place an order.</Text>
          </View>
        ) : state.rows.map((address) => {
          const isDefault = address.isDefault;
          return (
            <View key={address.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.name}>{address.label || 'Delivery address'}</Text>
                {isDefault ? <Text style={styles.defaultTag}>DEFAULT</Text> : null}
              </View>
              <Text style={styles.recipient}>{address.recipient || ''}{address.phone ? ` · ${address.phone}` : ''}</Text>
              <Text style={styles.address}>{address.addressText}</Text>
              {address.instructions ? <Text style={styles.instructions}>{address.instructions}</Text> : null}
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => actions.edit(address)}><Text style={styles.action}>Edit</Text></TouchableOpacity>
                {!isDefault ? <TouchableOpacity onPress={() => actions.setDefault(address)}><Text style={styles.action}>Make default</Text></TouchableOpacity> : null}
                <TouchableOpacity onPress={() => confirmDelete(address)}><Text style={[styles.action, styles.delete]}>Delete</Text></TouchableOpacity>
              </View>
            </View>
          );
        })}
        <AppButton title="Add new address" onPress={actions.add} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  intro: { ...typography.body, color: colors.textMuted, lineHeight: 21 },
  empty: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg, gap: spacing.xs },
  emptyTitle: { ...typography.heading, color: colors.text },
  emptyText: { ...typography.body, color: colors.textMuted, lineHeight: 21 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { ...typography.heading, color: colors.text, flex: 1 },
  defaultTag: { ...typography.eyebrow, color: colors.primary, backgroundColor: colors.primaryTint, overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm },
  recipient: { ...typography.label, color: colors.textMuted },
  address: { ...typography.body, color: colors.text, lineHeight: 21 },
  instructions: { ...typography.label, color: colors.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.sm },
  action: { ...typography.label, color: colors.primary, fontWeight: '700' },
  delete: { color: colors.danger },
});
