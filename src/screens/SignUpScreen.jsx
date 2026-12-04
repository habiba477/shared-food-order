import { StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import AuthLayout from '../components/AuthLayout';
import FormMessage from '../components/FormMessage';
import TextField from '../components/TextField';
import { colors, spacing, typography } from '../theme/theme';
import useSignUpViewModel from '../viewmodels/useSignUpViewModel';

export default function SignUpScreen({ onSignUp, onGoToLogin }) {
  const { state, actions } = useSignUpViewModel({ onSignUp });

  return (
    <AuthLayout title="Create your account" subtitle="Sign up to start ordering with friends.">
      <FormMessage message={state.formError} />
      <FormMessage message={state.successMessage} tone="success" />
      <TextField label="Full name" value={state.fullName} onChangeText={actions.setFullName} error={state.errors.fullName} placeholder="Your full name" autoCapitalize="words" autoComplete="name" />
      <TextField label="Email" value={state.email} onChangeText={actions.setEmail} error={state.errors.email} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      <TextField label="Password" value={state.password} onChangeText={actions.setPassword} error={state.errors.password} placeholder="At least 6 characters" isPassword autoCapitalize="none" autoComplete="new-password" />
      <TextField label="Confirm password" value={state.confirmPassword} onChangeText={actions.setConfirmPassword} error={state.errors.confirmPassword} placeholder="Repeat your password" isPassword autoCapitalize="none" autoComplete="new-password" />
      <AppButton title={state.isSubmitting ? 'Please wait...' : 'Sign up'} onPress={actions.submit} disabled={state.isSubmitting} />
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Already have an account?</Text>
        <AppButton title="Log in" variant="text" onPress={onGoToLogin} />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  switchText: { ...typography.body, color: colors.textMuted },
});
