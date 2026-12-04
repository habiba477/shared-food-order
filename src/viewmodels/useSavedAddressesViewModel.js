import { addressLine } from '../utils/addressBook';

export default function useSavedAddressesViewModel({
  addresses = [],
  defaultAddressId,
  onAdd,
  onEdit,
  onSetDefault,
  onDelete,
} = {}) {
  return {
    state: {
      rows: addresses.map((address) => ({
        ...address,
        addressText: addressLine(address),
        isDefault: address.id === defaultAddressId,
      })),
      defaultAddressId,
      isEmpty: addresses.length === 0,
    },
    actions: {
      add: () => onAdd?.(),
      edit: (address) => onEdit?.(address),
      setDefault: (address) => onSetDefault?.(address),
      delete: (address) => onDelete?.(address),
    },
  };
}
