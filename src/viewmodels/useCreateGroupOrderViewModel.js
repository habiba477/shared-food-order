import { useEffect, useRef, useState } from 'react';
import { GroupRuleError } from '../models/group';
import { createGroup, flushGroupPersistence } from '../repositories/groupRepository';
import { getProviderById } from '../repositories/restaurantRepository';
import { formatDeadline, parseDeadline } from '../utils/deadline';
import { validateCreateGroupForm } from '../utils/validation';

const GENERIC_ERROR = 'Something went wrong while creating your group. Please try again.';
const openError = (code) =>
  `Your group was created, but we could not open it. Your invitation code is ${code}.`;

// ViewModel for CreateGroupOrderScreen: owns form state, validation and the
// create flow. `onCreated` only handles navigation.
export default function useCreateGroupOrderViewModel({ providerId, user, onCreated }) {
  const [groupName, setGroupNameState] = useState('');
  const [deadline, setDeadlineState] = useState('');
  const [deliveryNotes, setDeliveryNotesState] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Refs block repeat taps before state re-renders.
  const submittingRef = useRef(false);
  const hasCreatedRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Editing a field clears that field's error and the form-level message.
  const fieldSetter = (field, setter) => (text) => {
    if (submittingRef.current) return;
    setter(text);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError(null);
  };

  const submit = async () => {
    if (submittingRef.current || hasCreatedRef.current) return;

    const now = new Date();
    const nextErrors = validateCreateGroupForm({ groupName, deadline, deliveryNotes }, now);
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    // Validation passed, so the deadline parses.
    const deadlineAt = parseDeadline(deadline, now).date;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const group = await createGroup({
        groupName: groupName.trim(),
        providerId,
        deadline: formatDeadline(deadlineAt),
        deadlineAt: deadlineAt.toISOString(),
        deliveryNotes: deliveryNotes.trim(),
        organizer: user,
      });
      await flushGroupPersistence();

      hasCreatedRef.current = true;
      // Do not navigate if the user already left this screen.
      if (!isMountedRef.current) return;
      try {
        await onCreated(group.code);
      } catch (error) {
        console.error('Opening the created group failed', error);
        setFormError(openError(group.code));
      }
    } catch (error) {
      if (error instanceof GroupRuleError) {
        setFormError(error.message);
      } else {
        console.error('Create group failed', error);
        setFormError(GENERIC_ERROR);
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    providerName: getProviderById(providerId)?.name ?? 'Selected restaurant',
    groupName,
    deadline,
    deliveryNotes,
    errors,
    formError,
    isSubmitting,
    setGroupName: fieldSetter('groupName', setGroupNameState),
    setDeadline: fieldSetter('deadline', setDeadlineState),
    setDeliveryNotes: fieldSetter('deliveryNotes', setDeliveryNotesState),
    submit,
  };
}
