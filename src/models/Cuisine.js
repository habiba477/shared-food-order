

export function createCuisine(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  return { name };
}

export function cuisinesFromRestaurants(restaurants) {
  const seen = new Set();
  const cuisines = [];
  restaurants.forEach((restaurant) => {
    const cuisine = createCuisine(restaurant.cuisine);
    if (cuisine && !seen.has(cuisine.name)) {
      seen.add(cuisine.name);
      cuisines.push(cuisine);
    }
  });
  return cuisines;
}
