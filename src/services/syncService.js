import NetInfo from '@react-native-community/netinfo';
import { dbPromise } from './database';
import { isSupabaseConfigured, supabase } from './supabase';

let syncInProgress = false;

function cloudGroup(group) {
  return {
    id: group.code,
    invitation_code: group.code,
    group_name: group.groupName,
    provider_id: group.providerId,
    deadline: group.deadline,
    deadline_at: group.deadlineAt,
    delivery_notes: group.deliveryNotes || '',
    organizer_id: group.organizerId,
    organizer_name: group.organizerName,
    status: group.status,
    updated_at: new Date().toISOString(),
  };
}

export async function syncPending() {
  if (!isSupabaseConfigured || syncInProgress) return 0;
  const network = await NetInfo.fetch();
  if (!network.isConnected || network.isInternetReachable === false) return 0;

  syncInProgress = true;
  const db = await dbPromise;
  let syncedCount = 0;
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return 0;
    const currentUserId = authData.user.id;
    const pending = await db.getAllAsync("SELECT * FROM pending_sync ORDER BY created_at ASC, CASE table_name WHEN 'group_orders' THEN 0 WHEN 'orders' THEN 1 WHEN 'group_members' THEN 2 WHEN 'order_items' THEN 3 ELSE 4 END");
    for (const item of pending) {
      const payload = JSON.parse(item.payload);
      if (item.table_name === 'group_orders' && !(payload.participants || []).some((participant) => participant.id === currentUserId)) continue;
      if (payload.user_id && payload.user_id !== currentUserId) continue;
      if (payload.userId && payload.userId !== currentUserId) continue;
      let response;

      if (item.table_name === 'group_orders') {
        if (payload.organizerId === currentUserId) {
          response = await supabase.from('group_orders').upsert(cloudGroup(payload), { onConflict: 'id' });
        } else {
          response = { error: null };
        }
        if (!response.error) {
          const members = (payload.participants || [])
            .filter((participant) => participant.id === currentUserId || payload.organizerId === currentUserId)
            .map((participant) => ({
              group_id: payload.code,
              user_id: participant.id,
              display_name: participant.name,
            }));
          if (members.length) {
            const memberResponse = payload.organizerId === currentUserId
              ? await supabase.from('group_members').upsert(members, { onConflict: 'group_id,user_id', ignoreDuplicates: true })
              : await supabase.from('group_members').upsert(members, { onConflict: 'group_id,user_id' });
            if (memberResponse.error) response = memberResponse;
          }
        }
      } else if (item.table_name === 'orders') {
        response = await supabase.from('orders').upsert({
          id: payload.id,
          group_id: payload.groupId || null,
          user_id: payload.userId,
          restaurant_id: payload.restaurantId,
          total_amount: payload.total,
          status: payload.status,
          delivery_address: JSON.stringify(payload.deliveryAddress),
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });
      } else if (item.table_name === 'order_items') {
        response = await supabase.from('order_items').upsert({
          id: payload.id,
          order_id: payload.order_id,
          menu_item_id: payload.menuItemId,
          item_name: payload.name,
          quantity: payload.quantity,
          unit_price: payload.price,
        }, { onConflict: 'id' });
      } else if (item.table_name === 'cart_items' && item.operation === 'delete') {
        response = await supabase.from('cart_items').delete().eq('id', payload.id).eq('user_id', payload.user_id);
      } else if (item.table_name === 'cart_items') {
        response = await supabase.from('cart_items').upsert({
          id: payload.cartItemId,
          user_id: payload.user_id,
          menu_item_id: payload.menuItemId,
          item_name: payload.name,
          unit_price: payload.price,
          quantity: payload.quantity,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });
      } else {
        continue;
      }

      if (response?.error) {
        throw response.error;
      }

      await db.runAsync('DELETE FROM pending_sync WHERE id = ?', item.id);
      if (item.table_name === 'group_orders') {
        await db.runAsync('UPDATE group_orders_local SET synced = 1 WHERE id = ?', item.record_id);
      } else if (item.table_name === 'orders') {
        await db.runAsync('UPDATE orders_local SET synced = 1 WHERE id = ?', item.record_id);
      } else if (item.table_name === 'cart_items') {
        if (item.operation === 'delete') {
          await db.runAsync('DELETE FROM cart_items_local WHERE id = ?', item.record_id);
        } else {
          await db.runAsync('UPDATE cart_items_local SET synced = 1 WHERE id = ?', item.record_id);
        }
      }
      syncedCount += 1;
    }
    return syncedCount;
  } finally {
    syncInProgress = false;
  }
}

export async function pullGroupsForUser(userId) {
  if (!isSupabaseConfigured || !userId) return [];
  const { data: memberships, error: membershipError } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', userId);
  if (membershipError) throw membershipError;
  const groupIds = [...new Set((memberships || []).map((member) => member.group_id))];
  if (groupIds.length === 0) return [];

  const { data, error } = await supabase
    .from('group_orders')
    .select('*, group_members(user_id, display_name)')
    .in('id', groupIds);
  if (error) throw error;

  const groups = (data || []).map((row) => ({
    code: row.invitation_code,
    groupName: row.group_name,
    providerId: row.provider_id,
    deadline: row.deadline,
    deadlineAt: row.deadline_at,
    deliveryNotes: row.delivery_notes || '',
    organizerId: row.organizer_id,
    organizerName: row.organizer_name,
    status: row.status,
    participants: (row.group_members || []).map((member) => ({ id: member.user_id, name: member.display_name })),
  }));

  const db = await dbPromise;
  for (const group of groups) {
    const pending = await db.getFirstAsync('SELECT id FROM pending_sync WHERE id = ?', `group_orders:${group.code}`);
    if (pending) continue;
    await db.runAsync(
      'INSERT INTO group_orders_local (id, data, synced, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 1, updated_at = excluded.updated_at',
      group.code,
      JSON.stringify(group),
      new Date().toISOString(),
    );
  }
  return groups;
}


export async function pullCartForUser(userId) {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase.from('cart_items').select('*, menu_items(restaurant_id)').eq('user_id', userId);
  if (error) throw error;
  const db = await dbPromise;
  for (const row of data || []) {
    const pending = await db.getFirstAsync('SELECT id FROM pending_sync WHERE id = ?', `cart_items:${row.id}`);
    if (pending) continue;
    const item = {
      cartItemId: row.id,
      menuItemId: row.menu_item_id,
      name: row.item_name,
      price: Number(row.unit_price),
      quantity: row.quantity,
      providerId: row.menu_items?.restaurant_id ?? null,
    };
    await db.runAsync(
      'INSERT INTO cart_items_local (id, user_id, data, synced, updated_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 1, updated_at = excluded.updated_at',
      row.id, userId, JSON.stringify(item), row.updated_at || new Date().toISOString(),
    );
  }
  return db.getAllAsync('SELECT data FROM cart_items_local WHERE user_id = ?', userId)
    .then((rows) => rows.map((row) => JSON.parse(row.data)));
}


export async function pullOrdersForUser(userId) {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase.from('orders').select('*, order_items(*), restaurants(name)').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  const { cacheOrderLocally, getLocalOrders } = await import('./database');
  for (const row of data || []) {
    const order = {
      id: row.id,
      reference: `AK-${row.id.slice(-8).toUpperCase()}`, 
      userId: row.user_id,
      restaurantId: row.restaurant_id,
      restaurantName: row.restaurants?.name || row.restaurant_id,
      groupId: row.group_id,
      total: Number(row.total_amount),
      status: row.status,
      deliveryAddress: row.delivery_address ? JSON.parse(row.delivery_address) : {},
      items: (row.order_items || []).map((item) => ({
        id: item.id,
        menuItemId: item.menu_item_id,
        name: item.item_name,
        price: Number(item.unit_price),
        quantity: item.quantity,
      })),
      createdAt: row.created_at,
    };
    await cacheOrderLocally(order);
  }
  return getLocalOrders(userId);
}

export function watchNetworkAndSync() {
  return NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      syncPending().catch((error) => console.warn('Sync will retry when the connection is available.', error?.code));
    }
  });
}
