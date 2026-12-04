import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import TextField from '../components/TextField';
import { colors, radius, spacing, typography } from '../theme/theme';
import useProfileViewModel from '../viewmodels/useProfileViewModel';

export default function UserProfileScreen({ user, onBack, onSave }) {
  const { state, actions } = useProfileViewModel({ user, onSave });

  const save = async () => {
    const saved = await actions.save();
    if (saved) Alert.alert('Profile saved', 'Your profile was updated successfully.');
  };

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="My Profile" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.subtitle}>Manage the contact details used for your account and deliveries. Your sign-in email is read-only.</Text>
        <View style={styles.avatar}><Text style={styles.avatarText}>{(state.displayName.trim().charAt(0) || 'U').toUpperCase()}</Text></View>
        <View style={styles.card}>
          <TextField label="Display name" value={state.displayName} onChangeText={actions.setDisplayName} error={state.errors.displayName} placeholder="Your full name" autoCapitalize="words" />
          <TextField label="Email address" value={state.email} editable={false} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <TextField label="Mobile number" value={state.phone} onChangeText={actions.setPhone} error={state.errors.phone} placeholder="010 1234 5678" keyboardType="phone-pad" />
          <FormMessage message={state.formError} />
          <AppButton title={state.isSaving ? 'Saving...' : 'Save changes'} onPress={save} disabled={state.isSaving} />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: spacing.md, paddingBottom: spacing.xl },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  avatar: { width: 88, height: 88, borderRadius: radius.pill, backgroundColor: colors.primaryTint, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  avatarText: { fontSize: 36, fontWeight: '700', color: colors.primary },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.sm },
});
