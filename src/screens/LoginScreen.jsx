import { StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import AuthLayout from '../components/AuthLayout';
import FormMessage from '../components/FormMessage';
import TextField from '../components/TextField';
import { colors, spacing, typography } from '../theme/theme';
import useLoginViewModel from '../viewmodels/useLoginViewModel';

export default function LoginScreen({ onLogin, onGoToSignUp }) {
  const { state, actions } = useLoginViewModel({ onLogin });

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to join or start a group order.">
      <FormMessage message={state.formError} />
      <TextField label="Email" value={state.email} onChangeText={actions.setEmail} error={state.errors.email} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      <TextField label="Password" value={state.password} onChangeText={actions.setPassword} error={state.errors.password} placeholder="Enter your password" isPassword autoCapitalize="none" autoComplete="password" />
      <AppButton title={state.isSubmitting ? 'Please wait...' : 'Log in'} onPress={actions.submit} disabled={state.isSubmitting} />
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>New here?</Text>
        <AppButton title="Create an account" variant="text" onPress={onGoToSignUp} />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  switchText: { ...typography.body, color: colors.textMuted },
});
