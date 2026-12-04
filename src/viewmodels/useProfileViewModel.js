import { useState } from 'react';
import { normalizeEgyptianPhone, validateEmail, validateEgyptianPhone, validateFullName } from '../utils/validation';

export default function useProfileViewModel({ user, onSave } = {}) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const update = (field, setter) => (value) => {
    setter(value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError(null);
  };

  const save = async () => {
    const next = {
      displayName: validateFullName(displayName),
      email: validateEmail(email),
      phone: phone.trim() ? validateEgyptianPhone(phone) : null,
    };
    const invalid = Object.fromEntries(Object.entries(next).filter(([, value]) => value));
    setErrors(invalid);
    if (Object.keys(invalid).length) return false;
    setIsSaving(true);
    setFormError(null);
    try {
      const saved = await onSave?.({ ...user, displayName: displayName.trim(), email: email.trim(), phone: phone.trim() ? normalizeEgyptianPhone(phone) : '' });
      if (saved === false) throw new Error('Your profile could not be saved. Please try again.');
      return true;
    } catch (error) {
      setFormError('Your profile could not be saved right now. Please try again.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  return {
    state: { displayName, email, phone, errors, formError, isSaving },
    actions: {
      setDisplayName: update('displayName', setDisplayName),
      setEmail: update('email', setEmail),
      setPhone: update('phone', setPhone),
      save,
    },
  };
}
