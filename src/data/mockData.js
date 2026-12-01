export const currentUser = {
  userId: 'u1',
  displayName: 'Nour',
  email: 'nour@example.com',
};

// NOTE on coordinates: the restaurants below are fictional. latitude/longitude are
// DEMONSTRATION values: approximate district centres (rounded, about 1 km) taken from
// each address, not real venue locations. Restaurants in the same district therefore
// share the same point. Replace them with real coordinates (and drop locationSource)
// when real restaurant data is available.
export const providers = [
  {
    providerId: 'p1',
    name: 'Cairo Koshary House',
    cuisine: 'Egyptian',
    description: 'Home-style Egyptian comfort food, famous for its koshary and baladi bread specials.',
    address: 'Street 90, Fifth Settlement, New Cairo',
    latitude: 30.01,
    longitude: 31.49,
    locationSource: 'demo-district', // approx. centre of New Cairo; not the real venue
    openingHours: '10:00 AM – 11:00 PM',
    deliveryTime: '25–35 min',
    isAvailable: true,
  },
  {
    providerId: 'p2',
    name: 'Nile Grill',
    cuisine: 'Grill',
    description: 'Charcoal-grilled meats and mezze, cooked fresh to order.',
    address: 'Services Area, B10, Madinaty',
    latitude: 30.1,
    longitude: 31.64,
    locationSource: 'demo-district', // approx. centre of Madinaty; not the real venue
    openingHours: '12:00 PM – 12:00 AM',
    deliveryTime: '35–45 min',
    isAvailable: true,
  },
  {
    providerId: 'p3',
    name: 'Falafel Express',
    cuisine: 'Street Food',
    description: 'Quick, filling Egyptian street food: falafel, ful and crispy sides.',
    address: 'Al Mehwar Street, El Sherouk City',
    latitude: 30.12,
    longitude: 31.61,
    locationSource: 'demo-district', // approx. centre of El Sherouk City; not the real venue
    openingHours: '8:00 AM – 2:00 AM',
    deliveryTime: '15–25 min',
    isAvailable: true,
  },
  {
    providerId: 'p4',
    name: 'Sushi Garden',
    cuisine: 'Japanese',
    description: 'Fresh sushi rolls and Japanese favourites.',
    address: 'Waterway, Fifth Settlement, New Cairo',
    latitude: 30.01,
    longitude: 31.49,
    locationSource: 'demo-district', // approx. centre of New Cairo; not the real venue
    openingHours: '1:00 PM – 11:00 PM',
    deliveryTime: '40–50 min',
    isAvailable: false,
  },
  {
    providerId: 'p5',
    name: 'Burger Yard',
    cuisine: 'Burgers',
    description: 'Juicy smash burgers, loaded fries and thick shakes.',
    address: 'Open Air Mall, Madinaty',
    latitude: 30.1,
    longitude: 31.64,
    locationSource: 'demo-district', // approx. centre of Madinaty; not the real venue
    openingHours: '12:00 PM – 1:00 AM',
    deliveryTime: '25–35 min',
    isAvailable: true,
  },
  {
    providerId: 'p6',
    name: 'Green Bowl',
    cuisine: 'Healthy',
    description: 'Healthy bowls and salads made with fresh, local ingredients.',
    address: 'Gamal Abdel Nasser Street, El Sherouk City',
    latitude: 30.12,
    longitude: 31.61,
    locationSource: 'demo-district', // approx. centre of El Sherouk City; not the real venue
    openingHours: '9:00 AM – 9:00 PM',
    deliveryTime: '20–30 min',
    isAvailable: true,
  },
  {
    providerId: 'p7',
    name: 'Pasta Corner',
    cuisine: 'Italian',
    description: 'Classic Italian pasta and wood-fired pizza.',
    address: 'Lotus Area, Tagamoa El Khames, New Cairo',
    latitude: 30.01,
    longitude: 31.43,
    locationSource: 'demo-district', // approx. centre of Tagamoa El Khames / Lotus area; not the real venue
    openingHours: '12:00 PM – 11:00 PM',
    deliveryTime: '30–40 min',
    isAvailable: false,
  },
];

export const menuItems = [
  { menuItemId: 'm101', providerId: 'p1', category: 'Mains', name: 'Classic Koshary', description: 'Rice, macaroni and lentils topped with crispy onions, chickpeas and tomato sauce.', price: 4500, isAvailable: true },
  { menuItemId: 'm102', providerId: 'p1', category: 'Mains', name: 'Koshary Large', description: 'The classic koshary in a larger portion, made for sharing.', price: 6500, isAvailable: true },
  { menuItemId: 'm103', providerId: 'p1', category: 'Mains', name: 'Hawawshi', description: 'Baladi bread stuffed with spiced minced beef and baked until crisp.', price: 7000, isAvailable: true },
  { menuItemId: 'm104', providerId: 'p1', category: 'Mains', name: 'Molokhia with Chicken', description: 'Garlicky molokhia served with rice and roasted chicken.', price: 8500, isAvailable: false },
  { menuItemId: 'm105', providerId: 'p1', category: 'Desserts', name: 'Rice Pudding', description: 'Creamy rice pudding topped with cinnamon.', price: 2500, isAvailable: true },
  { menuItemId: 'm106', providerId: 'p1', category: 'Drinks', name: 'Lemon Mint', description: 'Fresh lemon juice blended with mint.', price: 3000, isAvailable: true },

  { menuItemId: 'm201', providerId: 'p2', category: 'Mains', name: 'Mixed Grill Plate', description: 'Kofta, shish tawook and lamb cubes with rice and grilled tomato.', price: 15500, isAvailable: true },
  { menuItemId: 'm202', providerId: 'p2', category: 'Mains', name: 'Chicken Shish Tawook', description: 'Marinated chicken skewers with garlic sauce and pita.', price: 9500, isAvailable: true },
  { menuItemId: 'm203', providerId: 'p2', category: 'Mains', name: 'Kofta Skewers', description: 'Seasoned minced beef skewers grilled over charcoal.', price: 9000, isAvailable: true },
  { menuItemId: 'm204', providerId: 'p2', category: 'Mains', name: 'Lamb Chops', description: 'Four tender lamb chops grilled with herbs.', price: 18500, isAvailable: false },
  { menuItemId: 'm205', providerId: 'p2', category: 'Sides', name: 'Grilled Vegetables', description: 'Seasonal vegetables grilled with olive oil.', price: 4500, isAvailable: true },
  { menuItemId: 'm206', providerId: 'p2', category: 'Sides', name: 'Hummus and Pita', description: 'Smooth hummus with warm pita bread.', price: 3500, isAvailable: true },
  { menuItemId: 'm207', providerId: 'p2', category: 'Drinks', name: 'Mint Tea', description: 'Fresh mint tea served hot.', price: 2000, isAvailable: true },

  { menuItemId: 'm301', providerId: 'p3', category: 'Sandwiches', name: 'Falafel Sandwich', description: 'Crispy falafel, tahini, pickles and salad in baladi bread.', price: 2500, isAvailable: true },
  { menuItemId: 'm302', providerId: 'p3', category: 'Sandwiches', name: 'Ful Medames Sandwich', description: 'Warm fava beans with olive oil and lemon.', price: 2200, isAvailable: true },
  { menuItemId: 'm303', providerId: 'p3', category: 'Sandwiches', name: 'Eggplant Sandwich', description: 'Fried eggplant with tahini and tomato sauce.', price: 2800, isAvailable: true },
  { menuItemId: 'm304', providerId: 'p3', category: 'Plates', name: 'Taameya Plate', description: 'Six falafel pieces with salad, tahini and bread.', price: 4000, isAvailable: true },
  { menuItemId: 'm305', providerId: 'p3', category: 'Sides', name: 'French Fries', description: 'Golden fries with a pinch of salt.', price: 2000, isAvailable: true },
  { menuItemId: 'm306', providerId: 'p3', category: 'Drinks', name: 'Fresh Mango Juice', description: 'Thick juice made from seasonal mango.', price: 3500, isAvailable: false },

  { menuItemId: 'm401', providerId: 'p4', category: 'Nigiri', name: 'Salmon Nigiri (2 pcs)', description: 'Fresh salmon over pressed sushi rice.', price: 9000, isAvailable: true },
  { menuItemId: 'm402', providerId: 'p4', category: 'Rolls', name: 'California Roll', description: 'Crab, avocado and cucumber with sesame seeds.', price: 12000, isAvailable: true },
  { menuItemId: 'm403', providerId: 'p4', category: 'Rolls', name: 'Spicy Tuna Roll', description: 'Tuna with spicy mayo and spring onion.', price: 13000, isAvailable: true },
  { menuItemId: 'm404', providerId: 'p4', category: 'Sides', name: 'Miso Soup', description: 'Traditional miso broth with tofu and seaweed.', price: 3500, isAvailable: true },
  { menuItemId: 'm405', providerId: 'p4', category: 'Drinks', name: 'Green Tea', description: 'Hot Japanese green tea.', price: 2500, isAvailable: true },

  { menuItemId: 'm501', providerId: 'p5', category: 'Burgers', name: 'Classic Beef Burger', description: 'Beef patty, lettuce, tomato, pickles and house sauce.', price: 11000, isAvailable: true },
  { menuItemId: 'm502', providerId: 'p5', category: 'Burgers', name: 'Cheese Burger', description: 'Beef patty with melted cheddar and caramelised onions.', price: 12500, isAvailable: true },
  { menuItemId: 'm503', providerId: 'p5', category: 'Burgers', name: 'Crispy Chicken Burger', description: 'Crispy fried chicken with slaw and spicy mayo.', price: 10500, isAvailable: false },
  { menuItemId: 'm504', providerId: 'p5', category: 'Burgers', name: 'Veggie Burger', description: 'Chickpea and vegetable patty with avocado spread.', price: 9500, isAvailable: true },
  { menuItemId: 'm505', providerId: 'p5', category: 'Sides', name: 'Loaded Fries', description: 'Fries topped with cheese sauce and crispy onions.', price: 5500, isAvailable: true },
  { menuItemId: 'm506', providerId: 'p5', category: 'Sides', name: 'Onion Rings', description: 'Battered onion rings with dipping sauce.', price: 4500, isAvailable: true },
  { menuItemId: 'm507', providerId: 'p5', category: 'Drinks', name: 'Chocolate Shake', description: 'Thick chocolate milkshake topped with cream.', price: 6000, isAvailable: true },

  { menuItemId: 'm601', providerId: 'p6', category: 'Salads', name: 'Chicken Caesar Salad', description: 'Grilled chicken, romaine, parmesan and croutons.', price: 8500, isAvailable: true },
  { menuItemId: 'm602', providerId: 'p6', category: 'Bowls', name: 'Quinoa Power Bowl', description: 'Quinoa with roasted vegetables, chickpeas and tahini dressing.', price: 9500, isAvailable: true },
  { menuItemId: 'm603', providerId: 'p6', category: 'Bowls', name: 'Falafel Bowl', description: 'Falafel over greens with hummus, tomato and cucumber.', price: 8000, isAvailable: true },
  { menuItemId: 'm604', providerId: 'p6', category: 'Salads', name: 'Greek Salad', description: 'Feta, olives, tomato and cucumber with oregano.', price: 7500, isAvailable: false },
  { menuItemId: 'm605', providerId: 'p6', category: 'Drinks', name: 'Fresh Orange Juice', description: 'Squeezed to order, no added sugar.', price: 3500, isAvailable: true },
  { menuItemId: 'm606', providerId: 'p6', category: 'Desserts', name: 'Fruit Cup', description: 'Seasonal fruit served chilled.', price: 4000, isAvailable: true },

  { menuItemId: 'm701', providerId: 'p7', category: 'Pasta', name: 'Penne Arrabbiata', description: 'Penne in a spicy tomato and garlic sauce.', price: 9000, isAvailable: true },
  { menuItemId: 'm702', providerId: 'p7', category: 'Pasta', name: 'Fettuccine Alfredo', description: 'Fettuccine in a creamy parmesan sauce.', price: 11000, isAvailable: true },
  { menuItemId: 'm703', providerId: 'p7', category: 'Pizza', name: 'Margherita Pizza', description: 'Tomato, mozzarella and fresh basil.', price: 10000, isAvailable: true },
  { menuItemId: 'm704', providerId: 'p7', category: 'Desserts', name: 'Tiramisu', description: 'Coffee-soaked sponge layered with mascarpone cream.', price: 5500, isAvailable: true },
];

export const groupMembers = [
  { name: 'Layla', items: [{ name: 'Classic Koshary', price: 4500, quantity: 1 }] },
  { name: 'Omar', items: [{ name: 'Lemon Mint', price: 3000, quantity: 2 }] },
];
