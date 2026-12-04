import "./global.css";
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Alert, StyleSheet, View } from 'react-native';

import TabBar from './src/components/TabBar';
import NetworkStatusBanner from './src/components/NetworkStatusBanner';

import {
  finalizeGroup,
  flushGroupPersistence,
  getGroupDetails,
  initializeGroupRepository,
  listGroupsForUser,
} from './src/repositories/groupRepository';
import { setupDatabase, getLocalCart, refreshDemoOrderStatuses, saveCartLocally } from './src/services/database';
import { getCurrentUser, listenToAuthChanges, signOut, startAuthRefresh, stopAuthRefresh, updateUserProfile } from './src/services/authService';
import { isSupabaseConfigured } from './src/services/supabase';
import { createOrder } from './src/repositories/orderRepository';
import { pullCartForGroup, pullCartForUser, pullGroupsForUser, pullOrdersForUser, syncPending, watchNetworkAndSync } from './src/services/syncService';

import {
  fetchRestaurants,
  getProviderById,
  getProviders,
} from './src/repositories/restaurantRepository';

import BrowseRestaurantsScreen from './src/screens/BrowseRestaurantsScreen';
import CreateGroupOrderScreen from './src/screens/CreateGroupOrderScreen';
import DeliveryAddressScreen from './src/screens/DeliveryAddressScreen';
import SavedAddressesScreen from './src/screens/SavedAddressesScreen';
import GroupOrderDetailsScreen from './src/screens/GroupOrderDetailsScreen';
import GroupOrderSummaryScreen from './src/screens/GroupOrderSummaryScreen';
import HomeScreen from './src/screens/HomeScreen';
import JoinGroupOrderScreen from './src/screens/JoinGroupOrderScreen';
import LoginScreen from './src/screens/LoginScreen';
import MenuScreen from './src/screens/MenuScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import OrderHistoryScreen from './src/screens/OrderHistoryScreen';
import OrderTrackingScreen from './src/screens/OrderTrackingScreen';
import ParticipantsInvitationsScreen from './src/screens/ParticipantsInvitationsScreen';
import ProviderDiscoveryScreen from './src/screens/ProviderDiscoveryScreen';
import RestaurantDetailsScreen from './src/screens/RestaurantDetailsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ShoppingCartScreen from './src/screens/ShoppingCartScreen';
import SignUpScreen from './src/screens/SignUpScreen';
import UserProfileScreen from './src/screens/UserProfileScreen';
import MyGroupsScreen from './src/screens/MyGroupsScreen';
import ComplaintsScreen from './src/screens/ComplaintsScreen';
import NearbyRestaurantsScreen from './src/screens/NearbyRestaurantsScreen';
import { getDefaultAddress, normalizeSavedAddresses, upsertAddress } from './src/utils/addressBook';

const TAB_SCREENS = ['home', 'orderHistory', 'settings'];

export default function App() {
  const [stack, setStack] = useState([
    { name: 'login', params: {} },
  ]);

  const [user, setUser] = useState(null);

  const [cartItems, setCartItems] = useState([]);
  const [groupCartItems, setGroupCartItems] = useState([]);
  const [activeCartGroupId, setActiveCartGroupId] = useState(null);
  const activeCartGroupRef = useRef(null);
  const [orders, setOrders] = useState([]);
  const [providers, setProviders] = useState(getProviders());
  const [groups, setGroups] = useState([]);
  const [isGroupOrder, setIsGroupOrder] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const [activeRestaurant, setActiveRestaurant] = useState(null);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [cartRestaurantId, setCartRestaurantId] = useState(null);
  const cartLoadedRef = useRef(false);
  const groupCartLoadRef = useRef(0);
  const cartContextLoadRef = useRef(0);

  const cartCount = cartItems.reduce((sum, line) => sum + line.quantity, 0);
  const cartRestaurant = cartRestaurantId ? getProviderById(cartRestaurantId) : null;

  const navigate = (name, params = {}) => {
    setStack((previous) => [...previous, { name, params }]);
  };

  const goBack = () => {
    setStack((previous) =>
      previous.length > 1 ? previous.slice(0, -1) : previous
    );
  };

  const resetTo = (name) => {
    setStack([{ name, params: {} }]);
  };

  const replaceTop = (name, params = {}) => {
    setStack((previous) => [...previous.slice(0, -1), { name, params }]);
  };

  const loadUserData = async (authenticatedUser) => {
    setUser(authenticatedUser);
    const providerResult = await fetchRestaurants();
    if (!providerResult.error) setProviders(providerResult.data);
    setIsGroupOrder(false);
    activeCartGroupRef.current = null;
    setActiveCartGroupId(null);
    if (isSupabaseConfigured) {
      try {
        await pullGroupsForUser(authenticatedUser.userId);
      } catch (error) {
        console.warn('Unable to refresh your groups. Your saved groups on this device are still available.', error?.code);
      }
    }
    try {
      await initializeGroupRepository();
      setGroups(await listGroupsForUser(authenticatedUser.userId));
    } catch (error) {
      console.warn('Saved groups could not be loaded. Please refresh to try again.', error?.code);
    }

    let savedCart = [];
    try {
      savedCart = isSupabaseConfigured
        ? await pullCartForUser(authenticatedUser.userId, null)
        : await getLocalCart(authenticatedUser.userId, null);
    } catch (error) {
      console.warn('Unable to refresh your cart. Showing the saved copy from this device.', error?.code);
      try { savedCart = await getLocalCart(authenticatedUser.userId); } catch { savedCart = []; }
    }
    setCartItems(savedCart);
    setGroupCartItems([]);
    setCartRestaurantId(savedCart[0]?.providerId ?? null);
    try {
      if (isSupabaseConfigured) await pullOrdersForUser(authenticatedUser.userId);
      setOrders(await refreshDemoOrderStatuses(authenticatedUser.userId));
    } catch (error) {
      console.warn('Unable to refresh order history. Showing saved orders from this device.', error?.code);
      try { setOrders(await refreshDemoOrderStatuses(authenticatedUser.userId)); } catch { setOrders([]); }
    }
    cartLoadedRef.current = true;
    syncPending().catch((error) => console.warn('Some changes are waiting to sync. Please try again later.', error?.code));
    resetTo('home');
  };

  const handleAuthenticated = async (authenticatedUser) => {
    const accountUser = isSupabaseConfigured
      ? await getCurrentUser().catch(() => null)
      : null;
    await loadUserData(accountUser || authenticatedUser);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      Alert.alert('Could not sign out', 'Please check your connection and try again.');
      return;
    }
    cartLoadedRef.current = false;
    setCartItems([]);
    setGroupCartItems([]);
    activeCartGroupRef.current = null;
    setActiveCartGroupId(null);
    setOrders([]);
    setGroups([]);
    setIsGroupOrder(false);
    setCartRestaurantId(null);
    setActiveRestaurant(null);
    setCurrentOrder(null);
    setDeliveryAddress(null);
    setUser(null);
    resetTo('login');
  };

  useEffect(() => {
    let mounted = true;
    let stopListening = () => {};
    let stopNetwork = () => {};
    startAuthRefresh();
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') startAuthRefresh();
      else stopAuthRefresh();
    });

    setupDatabase()
      .then(() => initializeGroupRepository())
      .then(() => {
        if (isSupabaseConfigured) {
          stopListening = listenToAuthChanges((authenticatedUser, event) => {
            if (!mounted) return;
            if (event === 'USER_UPDATED' && authenticatedUser) {
              getCurrentUser()
                .then((updatedUser) => { if (mounted && updatedUser) setUser(updatedUser); })
                .catch((error) => console.warn('Updated profile could not be refreshed.', error?.code));
            }
            if (event === 'SIGNED_OUT' || !authenticatedUser) {
              cartLoadedRef.current = false;
              setUser(null);
              resetTo('login');
            }
          });
          return getCurrentUser();
        }
        return null;
      })
      .then((authenticatedUser) => {
        if (mounted && authenticatedUser) loadUserData(authenticatedUser);
      })
      .catch((error) => {
        console.warn('App storage could not be initialized. Please restart the app and try again.', error?.code);
      });

    stopNetwork = watchNetworkAndSync();
    return () => {
      mounted = false;
      stopListening();
      stopNetwork();
      appStateSubscription.remove();
      stopAuthRefresh();
    };
  }, []);

  useEffect(() => {
    if (!user?.userId || !cartLoadedRef.current) return;
    const groupId = activeCartGroupRef.current;
    saveCartLocally(user.userId, cartItems, groupId)
      .then(() => syncPending())
      .then(async () => {
        if (groupId && groupId === activeCartGroupRef.current) {
          const requestId = ++groupCartLoadRef.current;
          const membersCart = await pullCartForGroup(groupId);
          if (requestId === groupCartLoadRef.current) setGroupCartItems(membersCart);
        }
      })
      .catch((error) => console.warn('Cart saved on this device. It will sync when storage or connection is available.', error?.code));
  }, [cartItems, user?.userId]);

  useEffect(() => {
    const requestId = ++groupCartLoadRef.current;
    if (!activeCartGroupId || !isGroupOrder) {
      setGroupCartItems([]);
      return;
    }
    syncPending()
      .then(() => pullCartForGroup(activeCartGroupId))
      .then((items) => {
        if (requestId === groupCartLoadRef.current) setGroupCartItems(items);
      })
      .catch((error) => {
        console.warn('Other group selections could not be refreshed. Your own saved cart is still available.', error?.code);
        if (requestId === groupCartLoadRef.current) setGroupCartItems([]);
      });
  }, [activeCartGroupId, isGroupOrder]);

  const switchCartContext = async (groupId = null) => {
    const requestId = ++cartContextLoadRef.current;
    setIsGroupOrder(Boolean(groupId));
    activeCartGroupRef.current = groupId || null;
    setActiveCartGroupId(groupId || null);
    cartLoadedRef.current = false;
    if (!user?.userId) {
      setCartItems([]);
      setCartRestaurantId(null);
      cartLoadedRef.current = true;
      return;
    }
    try {
      const saved = isSupabaseConfigured
        ? await pullCartForUser(user.userId, groupId || null)
        : await getLocalCart(user.userId, groupId || null);
      if (requestId !== cartContextLoadRef.current) return;
      setCartItems(saved);
      setCartRestaurantId(saved[0]?.providerId || null);
    } catch (error) {
      console.warn('The selected cart could not be refreshed. Showing its saved local copy.', error?.code);
      const saved = await getLocalCart(user.userId, groupId || null).catch(() => []);
      if (requestId !== cartContextLoadRef.current) return;
      setCartItems(saved);
      setCartRestaurantId(saved[0]?.providerId || null);
    } finally {
      if (requestId === cartContextLoadRef.current) cartLoadedRef.current = true;
    }
  };

  const reorderOrder = async (order) => {
    const provider = getProviderById(order?.restaurantId);
    if (!provider || !Array.isArray(order?.items) || order.items.length === 0) {
      Alert.alert('Cannot reorder', 'The saved order does not contain items that can be added again.');
      return;
    }
    await switchCartContext(null);
    const createdAt = Date.now();
    const items = order.items.map((item, index) => ({
      cartItemId: `solo-${user?.userId || 'user'}-${createdAt}-${index}`,
      menuItemId: item.menuItemId,
      name: item.name,
      price: Number(item.price || 0),
      quantity: Number(item.quantity || 1),
      providerId: provider.providerId,
      groupId: null,
    }));
    setActiveRestaurant(provider);
    setCartRestaurantId(provider.providerId);
    setCartItems(items);
    navigate('shoppingCart');
  };

  const addToCart = (item, providerId) => {
    const provider = getProviderById(providerId);

    if (!provider || !provider.isAvailable || !item.isAvailable) {
      Alert.alert('Item unavailable', 'This item is not available right now. Please choose another item.');
      return;
    }

    const addItem = (replaceExisting = false) => {
      setActiveRestaurant(provider);
      setCartRestaurantId(providerId);
      setCartItems((previous) => {
        const currentItems = replaceExisting ? [] : previous;
        const existing = currentItems.find((line) => line.menuItemId === item.menuItemId);
        if (existing) {
          return currentItems.map((line) => line.menuItemId === item.menuItemId
            ? { ...line, quantity: line.quantity + 1 }
            : line);
        }
        return [
          ...currentItems,
          {
            cartItemId: `${activeCartGroupRef.current || 'solo'}-${user?.userId || 'guest'}-${item.menuItemId}`,
            groupId: activeCartGroupRef.current || null,
            menuItemId: item.menuItemId,
            name: item.name,
            price: item.price,
            quantity: 1,
            providerId,
          },
        ];
      });
    };

    if (cartRestaurantId && cartRestaurantId !== providerId && cartItems.length > 0) {
      if (isGroupOrder) {
        Alert.alert(
          'This group order uses one restaurant',
          'Please add items from the restaurant selected for this group order.'
        );
        return;
      }
      Alert.alert(
        'Change restaurant?',
        `Your cart contains items from ${cartRestaurant?.name || 'another restaurant'}. Would you like to remove them and add an item from ${provider.name}?`,
        [
          { text: 'Keep current cart', style: 'cancel' },
          { text: 'Replace cart', style: 'destructive', onPress: () => addItem(true) },
        ]
      );
      return;
    }

    addItem(false);
  };

  const changeCartQuantity = (cartItemId, amount) => {
    setCartItems((previous) => {
      const next = previous
        .map((line) => line.cartItemId === cartItemId ? { ...line, quantity: line.quantity + amount } : line)
        .filter((line) => line.quantity > 0);
      if (next.length === 0) setCartRestaurantId(null);
      return next;
    });
  };

  const removeCartItem = (cartItemId) => {
    setCartItems((previous) => {
      const next = previous.filter((line) => line.cartItemId !== cartItemId);
      if (next.length === 0) setCartRestaurantId(null);
      return next;
    });
  };

  const persistAddressBook = async (addresses, defaultAddressId) => {
    const nextAddresses = [...addresses];
    const selectedDefault = nextAddresses.find((address) => address.id === defaultAddressId) || nextAddresses[0] || null;
    const updatedUser = await updateUserProfile({
      ...user,
      savedAddresses: nextAddresses,
      defaultAddressId: selectedDefault?.id || null,
      savedAddress: selectedDefault,
      phone: selectedDefault?.phone || user?.phone || '',
    });
    setUser(updatedUser);
    return updatedUser;
  };

  const renderRoute = ({ name, params }) => {
    switch (name) {
      case 'login':
        return (
          <LoginScreen
            onLogin={handleAuthenticated}
            onGoToSignUp={() => resetTo('signup')}
          />
        );

      case 'signup':
        return (
          <SignUpScreen
            onSignUp={handleAuthenticated}
            onGoToLogin={() => resetTo('login')}
          />
        );

      case 'home':
        return (
          <HomeScreen
            user={user}
            cartCount={cartCount}
            onSearchPress={() => navigate('browse', { focusSearch: true })}
            onCuisinePress={(cuisine) => navigate('browse', { cuisine })}
            onBrowsePress={() => navigate('browse')}
            onProviderPress={(providerId) => navigate('details', { providerId })}
            onGroupOrderPress={() => navigate('providers')}
            onCartPress={() => switchCartContext(null).then(() => navigate('shoppingCart'))}
            onNotificationsPress={() => navigate('notifications')}
            onProfilePress={() => navigate('userProfile')}
            onMyGroupsPress={() => navigate('myGroups')}
          />
        );

      case 'browse':
        return (
          <BrowseRestaurantsScreen
            initialCuisine={params.cuisine ?? null}
            autoFocusSearch={Boolean(params.focusSearch)}
            onBack={goBack}
            onProviderPress={(providerId) => navigate('details', { providerId })}
            onNearbyPress={() => navigate('nearbyRestaurants')}
          />
        );

      case 'nearbyRestaurants':
        return <NearbyRestaurantsScreen onBack={goBack} />;

      case 'details':
        return (
          <RestaurantDetailsScreen
            providerId={params.providerId}
            onBack={goBack}
            onViewMenu={(providerId) => {
              setIsGroupOrder(false);
              setActiveRestaurant(getProviderById(providerId));
              switchCartContext(null).then(() => navigate('menu', { providerId }));
            }}
          />
        );

      case 'menu':
        return (
          <MenuScreen
            providerId={params.providerId}
            cartCount={cartCount}
            onBack={goBack}
            onAddToCart={(item) => addToCart(item, params.providerId)}
            onViewCart={() => navigate('shoppingCart')}
          />
        );

      case 'providers':
        return (
          <ProviderDiscoveryScreen
            currentUser={user}
            providers={providers}
            onBack={goBack}
            onJoinPress={() => navigate('joinGroup')}
            onProviderPress={(provider) =>
              navigate('details', { providerId: provider.providerId })
            }
            onStartGroup={(provider) => {

              navigate('createGroup', { providerId: provider.providerId });
            }}
          />
        );

      case 'joinGroup':
        return (
          <JoinGroupOrderScreen
            user={user}
            onBack={goBack}
            onJoined={(groupCode) => {
              const group = getGroupDetails(groupCode);
              if (group) {
                setIsGroupOrder(true);
                setActiveRestaurant(getProviderById(group.providerId));
              }
              switchCartContext(groupCode).then(() => replaceTop('groupDetails', { groupCode }));
            }}
          />
        );

      case 'groupDetails':
        return (
          <GroupOrderDetailsScreen
            groupCode={params.groupCode}
            user={user}
            onBack={goBack}
            onViewMenu={(providerId) => {
              setIsGroupOrder(true);
              setActiveRestaurant(getProviderById(providerId));
              switchCartContext(params.groupCode).then(() => navigate('menu', { providerId }));
            }}
            onViewParticipants={() =>
              navigate('participants', { groupCode: params.groupCode })
            }
            onViewSummary={() => navigate('groupSummary', { groupCode: params.groupCode, readOnly: true })}
          />
        );

      case 'participants':
        return (
          <ParticipantsInvitationsScreen
            groupCode={params.groupCode}
            user={user}
            onBack={goBack}
          />
        );

      case 'createGroup':
        return (
          <CreateGroupOrderScreen
            providerId={params.providerId}
            user={user}
            onBack={goBack}
            onCreated={(groupCode) => {
              setIsGroupOrder(true);
              setActiveRestaurant(getProviderById(params.providerId));
              switchCartContext(groupCode).then(() => replaceTop('groupDetails', { groupCode }));
            }}
          />
        );

      case 'shoppingCart':
        return (
          <ShoppingCartScreen
            cartItems={cartItems}
            isGroupOrder={isGroupOrder}
            userName={user?.displayName ?? 'You'}
            restaurantName={cartRestaurant?.name ?? 'Your restaurant'}
            groupParticipants={Object.values(groupCartItems.reduce((result, item) => {
              if (item.userId === user?.userId) return result;
              const current = result[item.userId] || { userId: item.userId, name: item.userName || 'Participant', items: [] };
              current.items.push(item);
              result[item.userId] = current;
              return result;
            }, {}))}
            onBack={goBack}
            onChangeQuantity={changeCartQuantity}
            onRemoveItem={removeCartItem}
            onBrowseMenu={() => {
              if (cartRestaurant) {
                navigate('menu', { providerId: cartRestaurant.providerId });
              } else {
                navigate('browse');
              }
            }}
            onContinue={() => navigate('groupSummary', { groupCode: activeCartGroupId })}
          />
        );

      case 'groupSummary':
        return (
          <GroupOrderSummaryScreen
            cartItems={cartItems}
            groupCartItems={groupCartItems}
            userId={user?.userId}
            userName={user?.displayName || 'You'}
            isGroupOrder={isGroupOrder}
            restaurant={cartRestaurant}
            restaurantName={cartRestaurant?.name ?? 'Your restaurant'}
            readOnly={Boolean(params.readOnly)}
            canCheckout={!isGroupOrder || (() => {
              const group = getGroupDetails(params.groupCode || activeCartGroupId);
              return Boolean(group && group.status === 'Open' && new Date(group.deadlineAt).getTime() > Date.now() && group.organizerId === user?.userId);
            })()}
            onBack={goBack}
            onContinue={() => navigate('deliveryAddress')}
          />
        );

      case 'deliveryAddress':
        return (
          <DeliveryAddressScreen
            initialAddress={getDefaultAddress(user)}
            savedAddresses={normalizeSavedAddresses(user)}
            defaultAddressId={user?.defaultAddressId || getDefaultAddress(user)?.id}
            onBack={goBack}
            onConfirm={async (address, shouldSaveAddress = true) => {
              try {
                let activeUser = user;
                let orderAddress = address;
                if (shouldSaveAddress) {
                  const result = upsertAddress(normalizeSavedAddresses(user), address);
                  orderAddress = result.address;
                  activeUser = await persistAddressBook(result.addresses, result.address.id);
                }
                if (isGroupOrder) {
                  const group = getGroupDetails(activeCartGroupId);
                  if (!group || group.organizerId !== user?.userId) {
                    throw new Error('Only the group organizer can confirm the group order.');
                  }
                }
                const itemsForOrder = isGroupOrder
                  ? [
                      ...groupCartItems.filter((item) => item.userId !== user?.userId),
                      ...cartItems.map((item) => ({ ...item, userId: user?.userId, userName: user?.displayName || 'You' })),
                    ]
                  : cartItems;
                const order = await createOrder({ user: activeUser, restaurant: cartRestaurant, items: itemsForOrder, deliveryAddress: orderAddress, groupId: activeCartGroupId });
                if (isGroupOrder && activeCartGroupId) {
                  try {
                    finalizeGroup(activeCartGroupId, user);
                    await flushGroupPersistence();
                    setGroups(await listGroupsForUser(user.userId));
                  } catch (groupError) {
                    console.warn('The order was saved, but the group could not be closed.', groupError?.code);
                    Alert.alert('Order placed', 'Your order was saved, but the group status could not be updated. Open My Groups and refresh to check it.');
                  }
                }
                // Clear the active cart as soon as the order is safely saved locally.
                // The existing cart persistence effect queues the empty cart for cloud sync.
                setCartItems([]);
                setCartRestaurantId(null);
                setGroupCartItems([]);
                setCurrentOrder(order);
                setOrders((previous) => [order, ...previous]);
                setDeliveryAddress(orderAddress);
                navigate('orderTracking');
              } catch (error) {
                throw new Error(error?.message || 'Unable to place order. Please try again.');
              }
            }}
          />
        );

      case 'orderTracking':
        return (
          <OrderTrackingScreen
            address={deliveryAddress}
            order={currentOrder}
            restaurant={currentOrder ? getProviderById(currentOrder.restaurantId) : activeRestaurant}
            onBack={goBack}
            onOrderUpdate={(updatedOrder) => {
              setCurrentOrder(updatedOrder);
              setOrders((previous) => previous.map((item) => item.id === updatedOrder.id ? updatedOrder : item));
            }}
            onFinish={() => {
              const completedGroupId = activeCartGroupRef.current;
              cartLoadedRef.current = false;
              if (user?.userId) {
                saveCartLocally(user.userId, [], completedGroupId).then(() => syncPending()).catch(() => {});
              }
              activeCartGroupRef.current = null;
              setActiveCartGroupId(null);
              setCartItems([]);
              setGroupCartItems([]);
              setCartRestaurantId(null);
              setDeliveryAddress(null);
              setCurrentOrder(null);
              setIsGroupOrder(false);
              setActiveRestaurant(null);
              resetTo('home');
            }}
          />
        );

      case 'userProfile':
        return (
          <UserProfileScreen
            user={user}
            onBack={goBack}
            onSave={async (updatedUser) => {
              const savedUser = await updateUserProfile(updatedUser);
              setUser(savedUser);
              return true;
            }}
          />
        );

      case 'settings':
        return (
          <SettingsScreen
            onSignOut={handleSignOut}
            onOpenProfile={() => navigate('userProfile')}
            onOpenGroups={() => navigate('myGroups')}
            onOpenAddresses={() => navigate('savedAddress')}
            onOpenComplaints={() => navigate('complaints')}
          />
        );

      case 'orderHistory':
        return (
          <OrderHistoryScreen
            orders={orders}
            onReorder={reorderOrder}
            onOpenOrder={(order) => {
              setCurrentOrder(order);
              setDeliveryAddress(order.deliveryAddress || null);
              navigate('orderTracking');
            }}
          />
        );

      case 'myGroups':
        return (
          <MyGroupsScreen
            user={user}
            onBack={goBack}
            onOpenGroup={(groupCode) => {
              const group = getGroupDetails(groupCode);
              if (group) {
                setIsGroupOrder(true);
                setActiveRestaurant(getProviderById(group.providerId));
                switchCartContext(groupCode).then(() => navigate('groupDetails', { groupCode }));
              }
            }}
          />
        );

      case 'savedAddress':
        return (
          <SavedAddressesScreen
            addresses={normalizeSavedAddresses(user)}
            defaultAddressId={user?.defaultAddressId || getDefaultAddress(user)?.id}
            onBack={goBack}
            onAdd={() => navigate('addressEditor', { mode: 'add' })}
            onEdit={(address) => navigate('addressEditor', { mode: 'edit', address })}
            onSetDefault={async (address) => {
              try {
                await persistAddressBook(normalizeSavedAddresses(user), address.id);
              } catch (error) {
                Alert.alert('Could not update address', 'Your address could not be updated right now. Please try again.');
              }
            }}
            onDelete={async (address) => {
              try {
                const remaining = normalizeSavedAddresses(user).filter((item) => item.id !== address.id);
                const currentDefault = user?.defaultAddressId || getDefaultAddress(user)?.id;
                const nextDefault = currentDefault === address.id ? remaining[0]?.id || null : currentDefault;
                await persistAddressBook(remaining, nextDefault);
              } catch (error) {
                Alert.alert('Could not delete address', 'Your address could not be deleted right now. Please try again.');
              }
            }}
          />
        );

      case 'addressEditor':
        return (
          <DeliveryAddressScreen
            initialAddress={params.address || null}
            mode="saved"
            onBack={goBack}
            onConfirm={async (address) => {
              const result = upsertAddress(normalizeSavedAddresses(user), address);
              const currentDefault = user?.defaultAddressId || getDefaultAddress(user)?.id;
              await persistAddressBook(result.addresses, currentDefault || result.address.id);
              goBack();
            }}
          />
        );

      case 'complaints':
        return <ComplaintsScreen user={user} onBack={goBack} />;

      case 'notifications':
        return <NotificationsScreen onBack={goBack} orders={orders} groups={groups} />;

      default:
        return (
          <LoginScreen
            onLogin={handleAuthenticated}
            onGoToSignUp={() => resetTo('signup')}
          />
        );
    }
  };

  const current = stack[stack.length - 1];

  return (
    <View style={styles.app}>
      <NetworkStatusBanner />
      <View style={styles.screens}>
        {stack.map((route, index) => (
          <View
            key={`${index}-${route.name}`}
            style={index === stack.length - 1 ? styles.screen : styles.hidden}
          >
            {renderRoute(route)}
          </View>
        ))}
      </View>

      {TAB_SCREENS.includes(current.name) && (
        <TabBar active={current.name} onChange={resetTo} />
      )}

      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
  },
  screens: {
    flex: 1,
  },
  screen: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});
