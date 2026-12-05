
const databaseState = {
  carts: new Map(),
  groups: [],
  orders: [],
};

function cartScope(userId, groupId = null) {
  return `${userId}::${groupId || ''}`;
}

function copyItems(items) {
  return (items || []).map((item) => ({ ...item }));
}

const database = {
  __mockState: databaseState,

  setupDatabase: jest.fn(async () => ({})),

  getLocalCart: jest.fn(async (userId, groupId = null) => {
    const items = databaseState.carts.get(
      cartScope(userId, groupId)
    );

    return copyItems(items);
  }),

  saveCartLocally: jest.fn(async (userId, items, groupId = null) => {
    databaseState.carts.set(
      cartScope(userId, groupId),
      copyItems(items)
    );
  }),

  refreshDemoOrderStatuses: jest.fn(async () =>
    copyItems(databaseState.orders)
  ),

  getLocalGroups: jest.fn(async () =>
    copyItems(databaseState.groups)
  ),

  saveGroupLocally: jest.fn(async (group) => {
    const index = databaseState.groups.findIndex(
      (item) => item.code === group.code
    );

    if (index >= 0) {
      databaseState.groups[index] = { ...group };
    } else {
      databaseState.groups.push({ ...group });
    }
  }),

  cacheGroupLocally: jest.fn(async (group) => {
    const index = databaseState.groups.findIndex(
      (item) => item.code === group.code
    );

    if (index >= 0) {
      databaseState.groups[index] = { ...group };
    } else {
      databaseState.groups.push({ ...group });
    }
  }),

  getLocalOrders: jest.fn(async () =>
    copyItems(databaseState.orders)
  ),

  saveOrderLocally: jest.fn(async (order) => {
    databaseState.orders.push({ ...order });
  }),

  updateLocalOrderStatus: jest.fn(async () => {}),

  persistOrderLocally: jest.fn(async (order) => {
    databaseState.orders.push({ ...order });
  }),

  getLocalComplaints: jest.fn(async () => []),

  saveComplaintLocally: jest.fn(async () => {}),

  hasPendingSync: jest.fn(async () => false),

  getLocalProfile: jest.fn(async () => null),

  cacheProfileLocally: jest.fn(async () => {}),

  saveProfileLocally: jest.fn(async () => {}),
};

const syncService = {
  pullCartForGroup: jest.fn(async () => []),
  pullCartForUser: jest.fn(async () => []),
  pullGroupsForUser: jest.fn(async () => []),
  pullOrdersForUser: jest.fn(async () => []),
  syncPending: jest.fn(async () => {}),
  watchNetworkAndSync: jest.fn(() => () => {}),
};

module.exports = {
  database,
  syncService,
  databaseState,
};
