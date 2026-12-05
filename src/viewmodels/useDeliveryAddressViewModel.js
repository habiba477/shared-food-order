
import { useState } from 'react';
import {
  normalizeEgyptianPhone,
  validateDeliveryAddress,
} from '../utils/validation';
import { addressLine } from '../utils/addressBook';
import {
  getCurrentCoordinates,
  reverseGeocodeAddress,
} from '../services/locationService';

const PAYMENT_METHODS = [
  {
    value: 'cash_on_delivery',
    label: 'Cash on Delivery',
    description: 'Pay cash when your order arrives.',
    image: 'cashOnDelivery',
  },
  {
    value: 'card_on_delivery',
    label: 'Card on Delivery',
    description: 'Pay by card when your order arrives.',
    image: 'cardOnDelivery',
  },
  {
    value: 'instapay_on_delivery',
    label: 'InstaPay on Delivery',
    description: 'Pay using InstaPay when your order arrives.',
    image: 'instapayOnDelivery',
  },
];

const EMPTY_ADDRESS = {
  id: null,
  label: 'Home',
  recipient: '',
  phone: '',
  street: '',
  building: '',
  apartment: '',
  instructions: '',
};

export default function useDeliveryAddressViewModel({
  initialAddress,
  savedAddresses = [],
  defaultAddressId,
  onConfirm,
} = {}) {
  const preferred =
    initialAddress ||
    savedAddresses.find((item) => item.id === defaultAddressId) ||
    savedAddresses[0] ||
    null;

  const [form, setForm] = useState({
    ...EMPTY_ADDRESS,
    ...(preferred || {}),
  });

  const [selectedAddressId, setSelectedAddressId] = useState(
    preferred?.id || null,
  );

  const [errors, setErrors] = useState({});
  const [saveAddress, setSaveAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState(
    'cash_on_delivery',
  );
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSettingLocation, setIsSettingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  const [mapCoordinate, setMapCoordinate] = useState(
    preferred?.latitude && preferred?.longitude
      ? {
          latitude: preferred.latitude,
          longitude: preferred.longitude,
        }
      : null,
  );

  const [isResolvingAddress, setIsResolvingAddress] = useState(false);

  const update = (key, value) => {
    setLocationMessage(null);
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setFormError(null);
  };

  const selectPaymentMethod = (value) => {
    const isValid = PAYMENT_METHODS.some(
      (method) => method.value === value,
    );

    if (!isValid) return;

    setPaymentMethod(value);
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
          LOCATION_PERMISSION_DENIED:
            'Allow location access to add a map pin to this address.',
          LOCATION_PERMISSION_BLOCKED:
            'Enable location access for Akeela in your phone settings, then try again.',
          LOCATION_SERVICES_DISABLED:
            'Turn on GPS/location services, then try again.',
        };

        setLocationMessage(
          locationMessages[result.error.code] ||
            'We could not get your location. Please try again.',
        );
      } else {
        setForm((previous) => ({
          ...previous,
          latitude: result.data.latitude,
          longitude: result.data.longitude,
        }));

        setLocationMessage(
          'Map pin added from your current location.',
        );
      }
    } finally {
      setIsSettingLocation(false);
    }
  };

  const openMapPicker = async () => {
    if (isSettingLocation) return;

    setIsSettingLocation(true);
    setLocationMessage(null);

    try {
      if (form.latitude && form.longitude) {
        setMapCoordinate({
          latitude: form.latitude,
          longitude: form.longitude,
        });
        setIsMapPickerOpen(true);
        return;
      }

      const result = await getCurrentCoordinates();

      if (result.error) {
        const locationMessages = {
          LOCATION_PERMISSION_DENIED:
            'Allow location access to choose a map location.',
          LOCATION_PERMISSION_BLOCKED:
            'Enable location access for Akeela in your phone settings, then try again.',
          LOCATION_SERVICES_DISABLED:
            'Turn on GPS/location services, then try again.',
        };

        setLocationMessage(
          locationMessages[result.error.code] ||
            'We could not get your location. Please try again.',
        );

        return;
      }

      setMapCoordinate({
        latitude: result.data.latitude,
        longitude: result.data.longitude,
      });

      setIsMapPickerOpen(true);
    } finally {
      setIsSettingLocation(false);
    }
  };

  const updateMapCoordinate = (coordinate) => {
    if (
      !coordinate ||
      !Number.isFinite(coordinate.latitude) ||
      !Number.isFinite(coordinate.longitude)
    ) {
      return;
    }

    setMapCoordinate({
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
    });
  };

  const confirmMapLocation = async () => {
    if (!mapCoordinate) return;

    setIsResolvingAddress(true);
    setLocationMessage(null);

    try {
      let street = '';

      try {
        street = await reverseGeocodeAddress(mapCoordinate);
      } catch {
        // The user can still enter the address manually.
      }

      setForm((previous) => ({
        ...previous,
        latitude: mapCoordinate.latitude,
        longitude: mapCoordinate.longitude,
        ...(street ? { street } : {}),
      }));

      setIsMapPickerOpen(false);

      setLocationMessage(
        street
          ? 'Map location selected and address filled from the map.'
          : 'Map location selected. Please enter the street and area manually if needed.',
      );
    } finally {
      setIsResolvingAddress(false);
    }
  };

  const cancelMapPicker = () => setIsMapPickerOpen(false);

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
      await onConfirm?.(address, saveAddress, paymentMethod);
      return true;
    } catch (error) {
      setFormError(
        'Your address could not be saved right now. Please check the details and try again.',
      );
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
      paymentMethod,
      paymentMethods: PAYMENT_METHODS,
      formError,
      locationMessage,
      isSettingLocation,
      isMapPickerOpen,
      mapCoordinate,
      isResolvingAddress,
      isSubmitting,
      selectedAddressId,
      savedAddresses: savedAddresses.map((address) => ({
        ...address,
        addressText: addressLine(address),
      })),
    },

    actions: {
      update,
      setSaveAddress,
      selectPaymentMethod,
      selectSavedAddress,
      startNewAddress,
      pinCurrentLocation,
      openMapPicker,
      updateMapCoordinate,
      confirmMapLocation,
      cancelMapPicker,
      submit,
    },
  };
}
