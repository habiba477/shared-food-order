import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppButton from '../components/AppButton';
import ScreenContainer from '../components/ScreenContainer';
import { colors, radius, spacing, typography } from '../theme/theme';
import useSettingsViewModel from '../viewmodels/useSettingsViewModel';

const OPTIONS = [
  { title: 'My profile', description: 'Update your name, email and mobile number.', action: 'openProfile' },
  { title: 'My groups', description: 'See groups you created or joined, including closed groups.', action: 'openGroups' },
  { title: 'Saved addresses', description: 'Manage your home, work and other delivery locations.', action: 'openAddresses' },
  { title: 'Complaints and feedback', description: 'Send a message to the Akeela team and attach a photo.', action: 'openComplaints' },
];

export default function SettingsScreen({ onSignOut, onOpenProfile, onOpenGroups, onOpenAddresses, onOpenComplaints }) {
  const { actions } = useSettingsViewModel({
    onSignOut,
    navigation: { onProfile: onOpenProfile, onGroups: onOpenGroups, onAddresses: onOpenAddresses, onComplaints: onOpenComplaints },
  });
  const confirmSignOut = () => Alert.alert('Sign out', 'Are you sure you want to sign out?', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: actions.signOut },
  ]);

  return (
    <ScreenContainer className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>PREFERENCES</Text>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Account information and support.</Text>
        </View>
        <View style={styles.section}>
          {OPTIONS.map((option, index) => (
            <View key={option.action}>
              <TouchableOpacity style={styles.option} onPress={actions[option.action]} accessibilityRole="button">
                <View style={styles.optionText}>
                  <Text style={styles.optionTitle}>{option.title}</Text>
                  <Text style={styles.description}>{option.description}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
              {index < OPTIONS.length - 1 ? <View style={styles.separator} /> : null}
            </View>
          ))}
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Text style={styles.description}>Sign out of your current account on this device.</Text>
          <View style={styles.signOutButton}><AppButton title="Sign out" variant="outline" onPress={confirmSignOut} /></View>
        </View>
        <Text style={styles.footer}>Akeela</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: spacing.md, paddingBottom: spacing.xl },
  header: { marginBottom: spacing.lg },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.text, marginTop: spacing.xs },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  section: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  sectionTitle: { ...typography.heading, color: colors.text, marginBottom: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  optionText: { flex: 1 },
  optionTitle: { ...typography.body, fontWeight: '600', color: colors.text },
  description: { fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: spacing.xs },
  chevron: { fontSize: 26, color: colors.primary },
  separator: { height: 1, backgroundColor: colors.border },
  signOutButton: { marginTop: spacing.md },
  footer: { textAlign: 'center', color: colors.textMuted, fontSize: 12, marginTop: spacing.lg },
});
