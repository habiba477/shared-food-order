export function normalizeSavedAddresses(user) {
  const source = Array.isArray(user?.savedAddresses)
    ? user.savedAddresses
    : user?.savedAddress
      ? [user.savedAddress]
      : [];

  return source
    .filter((address) => address && typeof address === 'object')
    .map((address, index) => ({
      ...address,
      id: String(address.id || `address-${user?.userId || 'account'}-${index + 1}`),
      label: String(address.label || `Address ${index + 1}`),
    }));
}

export function getDefaultAddress(user) {
  const addresses = normalizeSavedAddresses(user);
  const defaultId = user?.defaultAddressId || user?.savedAddress?.id;
  return addresses.find((address) => address.id === defaultId) || addresses[0] || null;
}

export function addressLine(address) {
  return [
    address?.street,
    address?.building ? `Building ${address.building}` : null,
    address?.apartment ? `Apartment ${address.apartment}` : null,
  ].filter(Boolean).join(', ');
}

export function upsertAddress(addresses, address) {
  const next = [...(addresses || [])];
  const id = address.id || `addr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const value = { ...address, id };
  const index = next.findIndex((item) => item.id === id);
  if (index >= 0) next[index] = value;
  else next.unshift(value);
  return { addresses: next, address: value };
}
