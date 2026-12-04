import { useState } from 'react';
import { signUp } from '../services/authService';
import { getDatabaseErrorMessage } from '../utils/errors';
import { validateSignUpForm } from '../utils/validation';

export default function useSignUpViewModel({ onSignUp } = {}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const update = (field, setter) => (value) => {
    setter(value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError(null);
    setSuccessMessage(null);
  };

  const submit = async () => {
    const nextErrors = validateSignUpForm({ fullName, email, password, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return false;
    setIsSubmitting(true);
    setFormError(null);
    setSuccessMessage(null);
    try {
      const result = await signUp({ fullName, email, password });
      if (result.needsEmailConfirmation) {
        setSuccessMessage('Your account was created. Check your email to confirm it, then log in.');
        return true;
      }
      await onSignUp?.(result.user);
      return true;
    } catch (error) {
      const message = String(error?.message || '').toLowerCase();
      setFormError(message.includes('already registered') || message.includes('already been registered')
        ? 'An account with this email already exists. Try logging in instead.'
        : getDatabaseErrorMessage(error));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    state: { fullName, email, password, confirmPassword, errors, formError, successMessage, isSubmitting },
    actions: {
      setFullName: update('fullName', setFullName),
      setEmail: update('email', setEmail),
      setPassword: update('password', setPassword),
      setConfirmPassword: update('confirmPassword', setConfirmPassword),
      submit,
    },
  };
}
