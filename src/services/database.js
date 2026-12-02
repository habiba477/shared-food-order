import * as SQLite from 'expo-sqlite';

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

export async function saveCartLocally(userId, items) {
  await setupDatabase();
  const db = await dbPromise;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const existing = await db.getAllAsync('SELECT id FROM cart_items_local WHERE user_id = ?', userId);
    const nextIds = new Set(items.map((item) => item.cartItemId));
    for (const row of existing) {
      if (!nextIds.has(row.id)) {
        await db.runAsync(
          'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET operation = excluded.operation, payload = excluded.payload, created_at = excluded.created_at',
          `cart_items:${row.id}`,
          'cart_items',
          row.id,
          'delete',
          JSON.stringify({ id: row.id, user_id: userId }),
          now,
        );
      }
    }
    await db.runAsync('DELETE FROM cart_items_local WHERE user_id = ?', userId);
    for (const item of items) {
      await db.runAsync(
        'INSERT INTO cart_items_local (id, user_id, data, synced, updated_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, data = excluded.data, synced = 0, updated_at = excluded.updated_at',
        item.cartItemId,
        userId,
        JSON.stringify(item),
        now,
      );
      await db.runAsync(
        'INSERT INTO pending_sync (id, table_name, record_id, operation, payload, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at',
        `cart_items:${item.cartItemId}`,
        'cart_items',
        item.cartItemId,
        'upsert',
        JSON.stringify({ ...item, user_id: userId }),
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
  const order = { ...JSON.parse(row.data), status };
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

export async function getLocalCart(userId) {
  await setupDatabase();
  const db = await dbPromise;
  const rows = await db.getAllAsync('SELECT data FROM cart_items_local WHERE user_id = ?', userId);
  return rows.map((row) => JSON.parse(row.data));
}
