import { addressLine, getDefaultAddress, normalizeSavedAddresses, upsertAddress } from '../src/utils/addressBook';

describe('saved address book', () => {
  test('converts an existing single saved address into a one-item address book', () => {
    const user = { userId: 'user-1', savedAddress: { label: 'Home', street: 'Main Street', building: '12' } };
    const addresses = normalizeSavedAddresses(user);
    expect(addresses).toHaveLength(1);
    expect(addresses[0]).toMatchObject({ label: 'Home', street: 'Main Street' });
    expect(getDefaultAddress(user)).toMatchObject({ street: 'Main Street' });
  });

  test('uses the selected default address when multiple addresses exist', () => {
    const user = {
      savedAddresses: [
        { id: 'home', label: 'Home', street: 'Home Street' },
        { id: 'work', label: 'Work', street: 'Office Road' },
      ],
      defaultAddressId: 'work',
    };
    expect(getDefaultAddress(user).street).toBe('Office Road');
  });

  test('updates an existing address and adds a new address without replacing other entries', () => {
    const current = [{ id: 'home', label: 'Home', street: 'Old Road' }];
    const edited = upsertAddress(current, { id: 'home', label: 'Home', street: 'New Road' });
    expect(edited.addresses).toHaveLength(1);
    expect(edited.addresses[0].street).toBe('New Road');
    const added = upsertAddress(edited.addresses, { label: 'Work', street: 'Office Road' });
    expect(added.addresses).toHaveLength(2);
    expect(addressLine(added.address)).toBe('Office Road');
  });
});
