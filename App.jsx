import "./global.css";
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Alert, StyleSheet, View } from 'react-native';

import TabBar from './src/components/TabBar';
import NetworkStatusBanner from './src/components/NetworkStatusBanner';

import {
  getGroupDetails,
  initializeGroupRepository,
} from './src/repositories/groupRepository';
import { setupDatabase, getLocalCart, getLocalOrders, saveCartLocally } from './src/services/database';
import { getCurrentUser, listenToAuthChanges, signOut, startAuthRefresh, stopAuthRefresh, updateUserProfile } from './src/services/authService';
import { isSupabaseConfigured } from './src/services/supabase';
import { createOrder, updateOrderStatus } from './src/repositories/orderRepository';
import { pullCartForUser, pullGroupsForUser, pullOrdersForUser, syncPending, watchNetworkAndSync } from './src/services/syncService';

import {
  getProviderById,
  getProviders,
} from './src/repositories/restaurantRepository';

import BrowseRestaurantsScreen from './src/screens/BrowseRestaurantsScreen';
import CreateGroupOrderScreen from './src/screens/CreateGroupOrderScreen';
import DeliveryAddressScreen from './src/screens/DeliveryAddressScreen';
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

const TAB_SCREENS = ['home', 'orderHistory', 'settings'];

export default function App() {
  const [stack, setStack] = useState([
    { name: 'login', params: {} },
  ]);

  const [user, setUser] = useState(null);

  const [cartItems, setCartItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [isGroupOrder, setIsGroupOrder] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const [activeRestaurant, setActiveRestaurant] = useState(null);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [cartRestaurantId, setCartRestaurantId] = useState(null);
  const cartLoadedRef = useRef(false);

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
    if (isSupabaseConfigured) {
      try {
        await pullGroupsForUser(authenticatedUser.userId);
      } catch (error) {
        console.warn('Unable to refresh your groups. Your saved groups on this device are still available.', error?.code);
      }
    }
    try {
      await initializeGroupRepository();
    } catch (error) {
      console.warn('Saved groups could not be loaded. Please refresh to try again.', error?.code);
    }

    let savedCart = [];
    try {
      savedCart = isSupabaseConfigured
        ? await pullCartForUser(authenticatedUser.userId)
        : await getLocalCart(authenticatedUser.userId);
    } catch (error) {
      console.warn('Unable to refresh your cart. Showing the saved copy from this device.', error?.code);
      try { savedCart = await getLocalCart(authenticatedUser.userId); } catch { savedCart = []; }
    }
    setCartItems(savedCart);
    setCartRestaurantId(savedCart[0]?.providerId ?? null);
    try {
      const savedOrders = isSupabaseConfigured
        ? await pullOrdersForUser(authenticatedUser.userId)
        : await getLocalOrders(authenticatedUser.userId);
      setOrders(savedOrders);
    } catch (error) {
      console.warn('Unable to refresh order history. Showing saved orders from this device.', error?.code);
      try { setOrders(await getLocalOrders(authenticatedUser.userId)); } catch { setOrders([]); }
    }
    cartLoadedRef.current = true;
    syncPending().catch((error) => console.warn('Some changes are waiting to sync. Please try again later.', error?.code));
    resetTo('home');
  };

  const handleAuthenticated = async (authenticatedUser) => {
    await loadUserData(authenticatedUser);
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
    setOrders([]);
    setCartRestaurantId(null);
    setActiveRestaurant(null);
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
            if (event === 'USER_UPDATED' && authenticatedUser) setUser(authenticatedUser);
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
    saveCartLocally(user.userId, cartItems)
      .then(() => syncPending())
      .catch((error) => console.warn('Cart saved on this device. It will sync when storage or connection is available.', error?.code));
  }, [cartItems, user?.userId]);

  const addToCart = (item, providerId) => {
    const provider = getProviderById(providerId);

    if (!provider || !provider.isAvailable || !item.isAvailable) {
      Alert.alert(
        'Item unavailable',
        'This item cannot be added to your order right now.'
      );
      return;
    }

    if (cartRestaurantId && cartRestaurantId !== providerId && cartItems.length > 0) {
      Alert.alert(
        'Different restaurant',
        'Your cart already contains items from another restaurant. Clear the existing cart before ordering from a different restaurant.'
      );
      return;
    }

    setActiveRestaurant(provider);
    if (cartItems.length === 0) setCartRestaurantId(providerId);

    setCartItems((previous) => {
      const existing = previous.find(
        (line) => line.menuItemId === item.menuItemId
      );

      if (existing) {
        return previous.map((line) =>
          line.menuItemId === item.menuItemId
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }

      return [
        ...previous,
        {
          cartItemId: `${item.menuItemId}-${Date.now()}`,
          menuItemId: item.menuItemId,
          name: item.name,
          price: item.price,
          quantity: 1,
          providerId,
        },
      ];
    });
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
            onCartPress={() => navigate('shoppingCart')}
            onNotificationsPress={() => navigate('notifications')}
            onProfilePress={() => navigate('userProfile')}
          />
        );

      case 'browse':
        return (
          <BrowseRestaurantsScreen
            initialCuisine={params.cuisine ?? null}
            autoFocusSearch={Boolean(params.focusSearch)}
            onBack={goBack}
            onProviderPress={(providerId) => navigate('details', { providerId })}
          />
        );

      case 'details':
        return (
          <RestaurantDetailsScreen
            providerId={params.providerId}
            onBack={goBack}
            onViewMenu={(providerId) => {
              setIsGroupOrder(false);
              setActiveRestaurant(getProviderById(providerId));
              navigate('menu', { providerId });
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
            providers={getProviders()}
            onBack={goBack}
            onJoinPress={() => navigate('joinGroup')}
            onProviderPress={(provider) =>
              navigate('details', { providerId: provider.providerId })
            }
            onStartGroup={(provider) => {
              // Group-order mode is switched on by onCreated, once a group exists.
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

              replaceTop('groupDetails', { groupCode });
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
              navigate('menu', { providerId });
            }}
            onViewParticipants={() =>
              navigate('participants', { groupCode: params.groupCode })
            }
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

              replaceTop('groupDetails', { groupCode });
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
            onContinue={() => navigate('groupSummary')}
          />
        );

      case 'groupSummary':
        return (
          <GroupOrderSummaryScreen
            cartItems={cartItems}
            isGroupOrder={isGroupOrder}
            restaurantName={cartRestaurant?.name ?? 'Cairo Koshary House'}
            onBack={goBack}
            onContinue={() => navigate('deliveryAddress')}
          />
        );

      case 'deliveryAddress':
        return (
          <DeliveryAddressScreen
            onBack={goBack}
            onConfirm={async (address) => {
              try {
                const order = await createOrder({ user, restaurant: cartRestaurant, items: cartItems, deliveryAddress: address });
                setCurrentOrder(order);
                setOrders((previous) => [order, ...previous]);
                setDeliveryAddress(address);
                navigate('orderTracking');
              } catch (error) {
                Alert.alert('Unable to place order', error?.message || 'Please try again.');
              }
            }}
          />
        );

      case 'orderTracking':
        return (
          <OrderTrackingScreen
            address={deliveryAddress}
            reference={currentOrder?.reference}
            onStatusChange={async (status) => {
              if (!currentOrder) return;
              try {
                const updatedOrder = await updateOrderStatus(currentOrder.id, status);
                setCurrentOrder(updatedOrder);
                setOrders((previous) => previous.map((order) => order.id === updatedOrder.id ? updatedOrder : order));
              } catch (error) {
                Alert.alert('Unable to update order', 'Your order status could not be saved. Please try again.');
              }
            }}
            onBack={goBack}
            onFinish={() => {
              setCartItems([]);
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
              try {
                const savedUser = await updateUserProfile(updatedUser);
                setUser(savedUser);
                return true;
              } catch (error) {
                Alert.alert('Could not save profile', 'Your changes could not be saved. Please check your connection and try again.');
                return false;
              }
            }}
          />
        );

      case 'settings':
        return <SettingsScreen onSignOut={handleSignOut} />;

      case 'orderHistory':
        return (
          <OrderHistoryScreen
            orders={orders}
            onReorder={(order) => navigate('details', { providerId: order.providerId })}
          />
        );

      case 'notifications':
        return <NotificationsScreen onBack={goBack} />;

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
