import { useState } from 'react';
import { normalizeEgyptianPhone, validateDeliveryAddress } from '../utils/validation';
import { addressLine } from '../utils/addressBook';
import { getCurrentCoordinates } from '../services/locationService';

const EMPTY_ADDRESS = { id: null, label: 'Home', recipient: '', phone: '', street: '', building: '', apartment: '', instructions: '' };

export default function useDeliveryAddressViewModel({ initialAddress, savedAddresses = [], defaultAddressId, onConfirm } = {}) {
  const preferred = initialAddress || savedAddresses.find((item) => item.id === defaultAddressId) || savedAddresses[0] || null;
  const [form, setForm] = useState({ ...EMPTY_ADDRESS, ...(preferred || {}) });
  const [selectedAddressId, setSelectedAddressId] = useState(preferred?.id || null);
  const [errors, setErrors] = useState({});
  const [saveAddress, setSaveAddress] = useState(true);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSettingLocation, setIsSettingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState(null);

  const update = (key, value) => {
    setLocationMessage(null);
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setFormError(null);
  };

  const selectSavedAddress = (address) => {
    setSelectedAddressId(address.id);
    setForm({ ...EMPTY_ADDRESS, ...address });
    setErrors({});
    setFormError(null);
  };

  const startNewAddress = () => {
    setSelectedAddressId(null);
    setForm({ ...EMPTY_ADDRESS });
    setErrors({});
    setFormError(null);
  };

  const pinCurrentLocation = async () => {
    if (isSettingLocation) return;
    setIsSettingLocation(true);
    setLocationMessage(null);
    try {
      const result = await getCurrentCoordinates();
      if (result.error) {
        const locationMessages = {
          LOCATION_PERMISSION_DENIED: 'Allow location access to add a map pin to this address.',
          LOCATION_PERMISSION_BLOCKED: 'Enable location access for Akeela in your phone settings, then try again.',
          LOCATION_SERVICES_DISABLED: 'Turn on GPS/location services, then try again.',
        };
        setLocationMessage(locationMessages[result.error.code] || 'We could not get your location. Please try again.');
      } else {
        setForm((previous) => ({ ...previous, latitude: result.data.latitude, longitude: result.data.longitude }));
        setLocationMessage('Map pin added from your current location.');
      }
    } finally {
      setIsSettingLocation(false);
    }
  };

  const submit = async () => {
    const nextErrors = validateDeliveryAddress(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return false;
    setIsSubmitting(true);
    setFormError(null);
    const address = {
      ...form,
      id: selectedAddressId || form.id || null,
      label: String(form.label || 'Home').trim() || 'Home',
      phone: normalizeEgyptianPhone(form.phone),
    };
    try {
      await onConfirm?.(address, saveAddress);
      return true;
    } catch (error) {
      setFormError('Your address could not be saved right now. Please check the details and try again.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    state: {
      form,
      errors,
      saveAddress,
      formError,
      locationMessage,
      isSettingLocation,
      isSubmitting,
      selectedAddressId,
      savedAddresses: savedAddresses.map((address) => ({ ...address, addressText: addressLine(address) })),
    },
    actions: { update, setSaveAddress, selectSavedAddress, startNewAddress, pinCurrentLocation, submit },
  };
}
