import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import NetInfo from '@react-native-community/netinfo';
import { dbPromise } from './database';
import { isSupabaseConfigured, supabase } from './supabase';
import { getMembershipRowsForCurrentUser } from '../utils/groupSync';

let activeSync = null;
let syncRequestedAgain = false;
const syncFailures = new Map();

export function getPendingSyncError(id) {
  return syncFailures.get(id) || null;
}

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
    created_at: group.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

async function performSyncPending() {
  if (!isSupabaseConfigured) return 0;

  const network = await NetInfo.fetch();

  if (!network.isConnected || network.isInternetReachable === false) {
    return 0;
  }

  const db = await dbPromise;
  let syncedCount = 0;

  syncFailures.clear();

  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) return 0;

  const currentUserId = authData.user.id;

  const pending = await db.getAllAsync(
    "SELECT * FROM pending_sync ORDER BY created_at ASC, CASE table_name WHEN 'group_orders' THEN 0 WHEN 'orders' THEN 1 WHEN 'group_members' THEN 2 WHEN 'order_items' THEN 3 ELSE 4 END"
  );

  for (const item of pending) {
    try {
      const payload = JSON.parse(item.payload);

      if (
        item.table_name === 'group_orders' &&
        !(payload.participants || []).some(
          (participant) => participant.id === currentUserId
        )
      ) {
        continue;
      }

      if (payload.user_id && payload.user_id !== currentUserId) {
        continue;
      }

      if (payload.userId && payload.userId !== currentUserId) {
        continue;
      }

      let response;

      if (item.table_name === 'group_orders') {
        if (payload.organizerId === currentUserId) {
          response = await supabase
            .from('group_orders')
            .upsert(cloudGroup(payload), { onConflict: 'id' });
        } else {
          response = { error: null };
        }

        if (!response.error) {
          const members = getMembershipRowsForCurrentUser(
            payload.participants,
            payload.code,
            currentUserId
          );

          if (members.length) {
            const memberResponse =
              payload.organizerId === currentUserId
                ? await supabase
                    .from('group_members')
                    .upsert(members, {
                      onConflict: 'group_id,user_id',
                      ignoreDuplicates: true,
                    })
                : await supabase
                    .from('group_members')
                    .upsert(members, {
                      onConflict: 'group_id,user_id',
                    });

            if (memberResponse.error) {
              response = memberResponse;
            }
          }
        }
      } else if (item.table_name === 'profiles') {
        response = await supabase.from('profiles').upsert(
          {
            id: payload.userId,
            full_name: payload.displayName,
            email: payload.email,
            phone: payload.phone || null,
            default_delivery_address: payload.savedAddress || null,
            address: [
              payload.savedAddress?.street,
              payload.savedAddress?.building
                ? `Building ${payload.savedAddress.building}`
                : null,
              payload.savedAddress?.apartment
                ? `Apartment ${payload.savedAddress.apartment}`
                : null,
            ]
              .filter(Boolean)
              .join(', '),
            saved_addresses: Array.isArray(payload.savedAddresses)
              ? payload.savedAddresses
              : payload.savedAddress
                ? [payload.savedAddress]
                : [],
            default_address_id:
              payload.defaultAddressId ||
              payload.savedAddress?.id ||
              null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } else if (item.table_name === 'complaints') {
        const images = Array.isArray(payload.imageAttachments)
          ? payload.imageAttachments
          : payload.imageAttachment
            ? [payload.imageAttachment]
            : payload.imageUri
              ? [{ uri: payload.imageUri, mimeType: 'image/jpeg' }]
              : [];

        const imagePaths = [
          ...(payload.imagePaths ||
            (payload.imagePath ? [payload.imagePath] : [])),
        ];

        for (let index = 0; index < images.length; index += 1) {
          const image = images[index];

          if (!image?.uri || imagePaths[index]) continue;

          let fileInfo;

          try {
            fileInfo = await FileSystem.getInfoAsync(image.uri);
          } catch (error) {
            throw new Error(
              `Image file check failed: ${error.message}. URI: ${image.uri}`
            );
          }

          console.log('Complaint image diagnostic:', {
            uri: image.uri,
            exists: fileInfo.exists,
            size: fileInfo.size,
            isDirectory: fileInfo.isDirectory,
          });

          // Read the local image directly using Expo FileSystem.
          // Avoid fetch(image.uri), which was returning HTTP 404.
          let imageBase64;

          try {
            imageBase64 = await FileSystem.readAsStringAsync(image.uri, {
              encoding: FileSystem.EncodingType.Base64,
            });
          } catch (error) {
            throw new Error(
              `Image Base64 read failed: ${error.message}. URI: ${image.uri}`
            );
          }

          if (!imageBase64) {
            throw new Error(`Image file is empty. URI: ${image.uri}`);
          }

          // Convert Base64 into binary data for Supabase Storage.
          const imageData = decode(imageBase64);
          const contentType = image.mimeType || 'image/jpeg';

          console.log('Complaint image binary diagnostic:', {
            size: imageData.byteLength,
            contentType,
          });

          const extension = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/webp': 'webp',
          }[contentType];

          if (!extension) {
            throw new Error(
              'Choose JPG, PNG or WEBP images only.'
            );
          }

          const storagePath =
            `${currentUserId}/${payload.id}/${index + 1}.${extension}`;

          const upload = await supabase.storage
            .from('complaint-attachments')
            .upload(storagePath, imageData, {
              contentType,
              upsert: true,
            });

          if (upload.error) {
            throw upload.error;
          }

          imagePaths[index] = upload.data.path;

          console.log('Complaint image uploaded successfully:', {
            storagePath: upload.data.path,
            size: imageData.byteLength,
            contentType,
          });
        }

        response = await supabase.from('complaints').upsert(
          {
            id: payload.id,
            user_id: payload.userId,
            subject: payload.subject,
            message: payload.message,
            image_path: imagePaths[0] || null,
            image_paths: imagePaths,
            status: 'Received',
          },
          { onConflict: 'id' }
        );
      } else if (item.table_name === 'orders') {
        response = await supabase.from('orders').upsert(
          {
            id: payload.id,
            group_id: payload.groupId || null,
            user_id: payload.userId,
            restaurant_id: payload.restaurantId,
            total_amount: payload.total,
            status: payload.status,
            demo_tracking: Boolean(payload.demoTracking),
            delivery_address: JSON.stringify(payload.deliveryAddress),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } else if (item.table_name === 'order_items') {
        response = await supabase.from('order_items').upsert(
          {
            id: payload.id,
            order_id: payload.order_id,
            menu_item_id: payload.menuItemId,
            item_name: payload.name,
            quantity: payload.quantity,
            unit_price: payload.price,
          },
          { onConflict: 'id' }
        );
      } else if (
        item.table_name === 'cart_items' &&
        item.operation === 'delete'
      ) {
        response = await supabase
          .from('cart_items')
          .delete()
          .eq('id', payload.id)
          .eq('user_id', payload.user_id);
      } else if (item.table_name === 'cart_items') {
        response = await supabase.from('cart_items').upsert(
          {
            id: payload.cartItemId,
            user_id: payload.user_id,
            menu_item_id: payload.menuItemId,
            item_name: payload.name,
            unit_price: payload.price,
            quantity: payload.quantity,
            group_id: payload.group_id || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } else {
        continue;
      }

      if (response?.error) {
        throw response.error;
      }

      const removedPending = await db.runAsync(
        'DELETE FROM pending_sync WHERE id = ? AND payload = ?',
        item.id,
        item.payload
      );

      if (!removedPending?.changes) continue;

      if (item.table_name === 'group_orders') {
        await db.runAsync(
          'UPDATE group_orders_local SET synced = 1 WHERE id = ?',
          item.record_id
        );
      } else if (item.table_name === 'complaints') {
        const syncedComplaint = {
          ...payload,
          status: 'Received',
        };

        await db.runAsync(
          'UPDATE complaints_local SET data = ?, synced = 1 WHERE id = ?',
          JSON.stringify(syncedComplaint),
          item.record_id
        );
      } else if (item.table_name === 'orders') {
        await db.runAsync(
          'UPDATE orders_local SET synced = 1 WHERE id = ?',
          item.record_id
        );
      } else if (item.table_name === 'cart_items') {
        if (item.operation === 'delete') {
          await db.runAsync(
            'DELETE FROM cart_items_local WHERE id = ?',
            item.record_id
          );
        } else {
          await db.runAsync(
            'UPDATE cart_items_local SET synced = 1 WHERE id = ?',
            item.record_id
          );
        }
      }

      syncedCount += 1;
      syncFailures.delete(item.id);
    } catch (error) {
      syncFailures.set(item.id, error);

      let payload = {};

      try {
        payload = JSON.parse(item.payload);
      } catch {
        // Keep an empty payload if the pending-sync row contains invalid JSON.
      }

      console.warn(`Cloud sync failed for ${item.table_name}.`, {
        code: error?.code,
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        table: item.table_name,
        operation: item.operation,
        record_id: item.record_id,
        user_id: payload.user_id || payload.userId,
        group_id: payload.group_id || payload.groupId || payload.code,
        order_id: payload.order_id || payload.id,
        menu_item_id: payload.menuItemId,
        restaurant_id: payload.restaurantId,
      });
    }
  }

  return syncedCount;
}

export function syncPending() {
  if (!isSupabaseConfigured) {
    return Promise.resolve(0);
  }

  if (activeSync) {
    syncRequestedAgain = true;
    return activeSync;
  }

  const task = (async () => {
    let totalSynced = 0;

    do {
      syncRequestedAgain = false;
      totalSynced += await performSyncPending();
    } while (syncRequestedAgain);

    return totalSynced;
  })();

  activeSync = task.finally(() => {
    activeSync = null;
  });

  return activeSync;
}

export async function pullGroupsForUser(userId) {
  if (!isSupabaseConfigured || !userId) return [];

  const [membershipResult, ownedResult] = await Promise.all([
    supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', userId),

    supabase
      .from('group_orders')
      .select('id')
      .eq('organizer_id', userId),
  ]);

  if (membershipResult.error) throw membershipResult.error;
  if (ownedResult.error) throw ownedResult.error;

  const groupIds = [
    ...new Set([
      ...(membershipResult.data || []).map(
        (member) => member.group_id
      ),
      ...(ownedResult.data || []).map(
        (group) => group.id
      ),
    ]),
  ];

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
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    deliveryNotes: row.delivery_notes || '',
    organizerId: row.organizer_id,
    organizerName: row.organizer_name,
    status: row.status,
    participants: (row.group_members || []).map((member) => ({
      id: member.user_id,
      name: member.display_name,
    })),
  }));

  const db = await dbPromise;

  for (const group of groups) {
    const pending = await db.getFirstAsync(
      'SELECT id FROM pending_sync WHERE id = ?',
      `group_orders:${group.code}`
    );

    if (pending) continue;

    await db.runAsync(
      'INSERT INTO group_orders_local (id, data, synced, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, synced = 1, updated_at = excluded.updated_at',
      group.code,
      JSON.stringify(group),
      new Date().toISOString()
    );
  }

  return groups;
}

export async function pullCartForUser(userId, groupId = null) {
  if (!isSupabaseConfigured || !userId) return [];

  let query = supabase
    .from('cart_items')
    .select('*, menu_items(restaurant_id)')
    .eq('user_id', userId);

  query = groupId
    ? query.eq('group_id', groupId)
    : query.is('group_id', null);

  const { data, error } = await query;

  if (error) throw error;

  const db = await dbPromise;

  for (const row of data || []) {
    const pending = await db.getFirstAsync(
      'SELECT id FROM pending_sync WHERE id = ?',
      `cart_items:${row.id}`
    );

    if (pending) continue;

    const item = {
      cartItemId: row.id,
      menuItemId: row.menu_item_id,
      name: row.item_name,
      price: Number(row.unit_price),
      quantity: row.quantity,
      providerId: row.menu_items?.restaurant_id ?? null,
      groupId: row.group_id || null,
    };

    await db.runAsync(
      'INSERT INTO cart_items_local (id, user_id, group_id, data, synced, updated_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, group_id = excluded.group_id, synced = 1, updated_at = excluded.updated_at',
      row.id,
      userId,
      row.group_id || null,
      JSON.stringify(item),
      row.updated_at || new Date().toISOString()
    );
  }

  const rows = await db.getAllAsync(
    `SELECT data FROM cart_items_local WHERE user_id = ? AND COALESCE(group_id, '') = COALESCE(?, '')`,
    userId,
    groupId || null
  );

  return rows.map((row) => JSON.parse(row.data));
}

export async function pullCartForGroup(groupId) {
  if (!isSupabaseConfigured || !groupId) return [];

  const [cartResult, memberResult] = await Promise.all([
    supabase
      .from('cart_items')
      .select(
        'id,user_id,menu_item_id,item_name,unit_price,quantity,group_id,updated_at,menu_items(restaurant_id)'
      )
      .eq('group_id', groupId)
      .order('updated_at', { ascending: true }),

    supabase
      .from('group_members')
      .select('user_id,display_name')
      .eq('group_id', groupId),
  ]);

  if (cartResult.error) throw cartResult.error;
  if (memberResult.error) throw memberResult.error;

  const names = new Map(
    (memberResult.data || []).map((member) => [
      member.user_id,
      member.display_name,
    ])
  );

  return (cartResult.data || []).map((row) => ({
    cartItemId: row.id,
    menuItemId: row.menu_item_id,
    name: row.item_name,
    price: Number(row.unit_price),
    quantity: row.quantity,
    providerId: row.menu_items?.restaurant_id ?? null,
    userId: row.user_id,
    userName: names.get(row.user_id) || 'Participant',
    groupId: row.group_id,
  }));
}

export async function pullOrdersForUser(userId) {
  if (!isSupabaseConfigured || !userId) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*), restaurants(name)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const {
    cacheOrderLocally,
    refreshDemoOrderStatuses,
  } = await import('./database');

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
      demoTracking: Boolean(row.demo_tracking),
      deliveryAddress: (() => {
        try {
          return row.delivery_address
            ? JSON.parse(row.delivery_address)
            : {};
        } catch {
          return { street: row.delivery_address || '' };
        }
      })(),
      items: (row.order_items || []).map((item) => ({
        id: item.id,
        menuItemId: item.menu_item_id,
        name: item.item_name,
        price: Number(item.unit_price),
        quantity: item.quantity,
      })),
      createdAt: row.created_at,
      updatedAt: row.updated_at || row.created_at,
    };

    await cacheOrderLocally(order);
  }

  return refreshDemoOrderStatuses(userId);
}

export function watchNetworkAndSync() {
  return NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      syncPending().catch((error) =>
        console.warn(
          'Sync will retry when the connection is available.',
          error?.code
        )
      );
    }
  });
}