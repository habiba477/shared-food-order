import { useState } from 'react';
import { signIn } from '../services/authService';
import { getDatabaseErrorMessage } from '../utils/errors';
import { validateLoginForm } from '../utils/validation';

export default function useLoginViewModel({ onLogin } = {}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const update = (field, setter) => (value) => {
    setter(value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError(null);
  };

  const submit = async () => {
    const nextErrors = validateLoginForm({ email, password });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return false;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const user = await signIn(email, password);
      await onLogin?.(user);
      return true;
    } catch (error) {
      const message = String(error?.message || '').toLowerCase();
      setFormError(message.includes('invalid login credentials')
        ? 'Email or password is incorrect. Check your details and try again.'
        : getDatabaseErrorMessage(error));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    state: { email, password, errors, formError, isSubmitting },
    actions: {
      setEmail: update('email', setEmail),
      setPassword: update('password', setPassword),
      submit,
    },
  };
}
