import * as SQLite from 'expo-sqlite';
import { getDemoOrderStatus } from '../utils/orderStatus';

export const dbPromise = SQLite.openDatabaseAsync('akeela.db');

let setupPromise;

export function setupDatabase() {
  if (!setupPromise) setupPromise = (async () => {
  const db = await dbPromise;
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS group_orders_local (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cart_items_local (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      group_id TEXT,
      data TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders_local (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items_local (
      id TEXT PRIMARY KEY NOT NULL,
      order_id TEXT NOT NULL,
      data TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders_local(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS profile_local (
      user_id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS complaints_local (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      data TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_sync (
      id TEXT PRIMARY KEY NOT NULL,
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      operation TEXT NOT NULL DEFAULT 'upsert',
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pending_sync_created ON pending_sync(created_at);
    CREATE INDEX IF NOT EXISTS idx_group_orders_sync ON group_orders_local(synced);
    CREATE INDEX IF NOT EXISTS idx_cart_items_sync ON cart_items_local(synced);
  `);
  const cartColumns = await db.getAllAsync('PRAGMA table_info(cart_items_local)');
  if (!cartColumns.some((column) => column.name === 'group_id')) {
    await db.execAsync('ALTER TABLE cart_items_local ADD COLUMN group_id TEXT');
  }
  await db.execAsync('CREATE INDEX IF NOT EXISTS idx_cart_scope ON cart_items_local(user_id, group_id)');
  return db;
  })();
  return setupPromise;
}

export async function saveGroupLocally(group) {
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO group_orders_local (id, data, synced, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 0, updated_at = excluded.updated_at',
      group.code,
      JSON.stringify(group),
      now,
    );
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
      `group_orders:${group.code}`,
      'group_orders',
      group.code,
      'upsert',
      JSON.stringify(group),
      now,
    );
  });
}

export async function hasPendingGroup(code) {
  await setupDatabase();
  const db = await dbPromise;
  const row = await db.getFirstAsync('SELECT id FROM pending_sync WHERE id = ?', `group_orders:${code}`);
  return Boolean(row);
}

export async function cacheGroupLocally(group) {
  await setupDatabase();
  const db = await dbPromise;
  await db.runAsync(
    'INSERT INTO group_orders_local (id, data, synced, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 1, updated_at = excluded.updated_at',
    group.code,
    JSON.stringify(group),
    new Date().toISOString(),
  );
}

export async function getLocalGroups() {
  await setupDatabase();
  const db = await dbPromise;
  const rows = await db.getAllAsync('SELECT data FROM group_orders_local ORDER BY updated_at DESC');
  return rows.map((row) => JSON.parse(row.data));
}

export async function saveCartLocally(userId, items, groupId = null) {
  if (!userId) throw new Error('Sign in to save your cart.');
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  const scope = groupId || null;
  await db.withTransactionAsync(async () => {
    const existing = await db.getAllAsync(
      `SELECT id FROM cart_items_local WHERE user_id = ? AND COALESCE(group_id, '') = COALESCE(?, '')`,
      userId,
      scope,
    );
    const nextIds = new Set(items.map((item) => item.cartItemId));
    for (const row of existing) {
      if (!nextIds.has(row.id)) {
        await db.runAsync(
          'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET operation = excluded.operation, payload = excluded.payload, created_at = excluded.created_at',
          `cart_items:${row.id}`,
          'cart_items',
          row.id,
          'delete',
          JSON.stringify({ id: row.id, user_id: userId, group_id: scope }),
          now,
        );
      }
    }
    await db.runAsync(
      `DELETE FROM cart_items_local WHERE user_id = ? AND COALESCE(group_id, '') = COALESCE(?, '')`,
      userId,
      scope,
    );
    for (const item of items) {
      const storedItem = { ...item, groupId: scope };
      await db.runAsync(
        'INSERT INTO cart_items_local (id, user_id, group_id, data, synced, updated_at) VALUES (?, ?, ?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, group_id = excluded.group_id, data = excluded.data, synced = 0, updated_at = excluded.updated_at',
        item.cartItemId,
        userId,
        scope,
        JSON.stringify(storedItem),
        now,
      );
      await db.runAsync(
        'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
        `cart_items:${item.cartItemId}`,
        'cart_items',
        item.cartItemId,
        'upsert',
        JSON.stringify({ ...storedItem, user_id: userId, group_id: scope }),
        now,
      );
    }
  });
}

export async function saveOrderLocally(order) {
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO orders_local (id, data, synced, created_at) VALUES (?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 0',
      order.id, JSON.stringify(order), now,
    );
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
      `orders:${order.id}`, 'orders', order.id, 'upsert', JSON.stringify(order), now,
    );
    for (const item of order.items) {
      await db.runAsync(
        'INSERT INTO order_items_local (id, order_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
        item.id, order.id, JSON.stringify(item),
      );
      await db.runAsync(
        'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
        `order_items:${item.id}`, 'order_items', item.id, 'upsert', JSON.stringify({ ...item, order_id: order.id, user_id: order.userId }), now,
      );
    }
  });
}

export async function updateLocalOrderStatus(orderId, status) {
  await setupDatabase();
  const db = await dbPromise;
  const row = await db.getFirstAsync('SELECT data FROM orders_local WHERE id = ?', orderId);
  if (!row) throw new Error('Order not found. Please refresh and try again.');
  const order = { ...JSON.parse(row.data), status, updatedAt: new Date().toISOString(), ...(String(status).toLowerCase().includes('cancel') ? { demoTracking: false } : {}) };
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE orders_local SET data = ?, synced = 0 WHERE id = ?', JSON.stringify(order), orderId);
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
      `orders:${orderId}`, 'orders', orderId, 'upsert', JSON.stringify(order), now,
    );
  });
  return order;
}

export async function getLocalOrders(userId) {
  await setupDatabase();
  const db = await dbPromise;
  const rows = await db.getAllAsync('SELECT data FROM orders_local ORDER BY created_at DESC');
  return rows.map((row) => JSON.parse(row.data)).filter((order) => order.userId === userId);
}

export async function cacheOrderLocally(order) {
  await setupDatabase();
  const db = await dbPromise;
  const pending = await db.getFirstAsync('SELECT id FROM pending_sync WHERE id = ?', `orders:${order.id}`);
  if (pending) return;
  await db.runAsync(
    'INSERT INTO orders_local (id, data, synced, created_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 1',
    order.id, JSON.stringify(order), order.createdAt || new Date().toISOString(),
  );
  for (const item of order.items || []) {
    await db.runAsync(
      'INSERT INTO order_items_local (id, order_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
      item.id, order.id, JSON.stringify(item),
    );
  }
}

export async function persistOrderLocally(order) {
  if (!order?.id || !order?.userId) throw new Error('Order details are incomplete.');
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO orders_local (id, data, synced, created_at) VALUES (?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 0',
      order.id, JSON.stringify(order), order.createdAt || now,
    );
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET operation = excluded.operation, payload = excluded.payload, created_at = excluded.created_at',
      `orders:${order.id}`, 'orders', order.id, 'upsert', JSON.stringify(order), now,
    );
  });
  return order;
}

export async function refreshDemoOrderStatuses(userId, now = Date.now()) {
  const orders = await getLocalOrders(userId);
  for (const order of orders) {
    if (!order.demoTracking || String(order.status || '').toLowerCase().includes('cancel')) continue;
    const nextStatus = getDemoOrderStatus(order, now);
    if (nextStatus !== order.status) {
      await persistOrderLocally({ ...order, status: nextStatus, updatedAt: new Date(now).toISOString() });
    }
  }
  return getLocalOrders(userId);
}

export async function getLocalCart(userId, groupId = null) {
  await setupDatabase();
  const db = await dbPromise;
  const rows = await db.getAllAsync(
    `SELECT data FROM cart_items_local WHERE user_id = ? AND COALESCE(group_id, '') = COALESCE(?, '')`,
    userId,
    groupId || null,
  );
  return rows.map((row) => JSON.parse(row.data));
}

export async function saveProfileLocally(profile) {
  if (!profile?.userId) throw new Error('A signed-in account is required.');
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO profile_local (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
      profile.userId,
      JSON.stringify(profile),
      now,
    );
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
      `profiles:${profile.userId}`,
      'profiles',
      profile.userId,
      'upsert',
      JSON.stringify(profile),
      now,
    );
  });
  return profile;
}

export async function cacheProfileLocally(profile) {
  if (!profile?.userId) return;
  await setupDatabase();
  const db = await dbPromise;
  await db.runAsync(
    'INSERT INTO profile_local (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    profile.userId,
    JSON.stringify(profile),
    new Date().toISOString(),
  );
}

export async function getLocalProfile(userId) {
  await setupDatabase();
  const db = await dbPromise;
  const row = await db.getFirstAsync('SELECT data FROM profile_local WHERE user_id = ?', userId);
  return row ? JSON.parse(row.data) : null;
}

export async function hasPendingSync(id) {
  await setupDatabase();
  const db = await dbPromise;
  const row = await db.getFirstAsync('SELECT id FROM pending_sync WHERE id = ?', id);
  return Boolean(row);
}

export async function saveComplaintLocally(complaint) {
  if (!complaint?.id || !complaint?.userId) throw new Error('Complaint details are incomplete.');
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO complaints_local (id, user_id, data, synced, created_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 0',
      complaint.id,
      complaint.userId,
      JSON.stringify(complaint),
      now,
    );
    await db.runAsync(
      'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
      `complaints:${complaint.id}`,
      'complaints',
      complaint.id,
      'upsert',
      JSON.stringify(complaint),
      now,
    );
  });
  return complaint;
}

export async function getLocalComplaints(userId) {
  await setupDatabase();
  const db = await dbPromise;
  const rows = await db.getAllAsync('SELECT data FROM complaints_local WHERE user_id = ? ORDER BY created_at DESC', userId);
  return rows.map((row) => JSON.parse(row.data));
}

