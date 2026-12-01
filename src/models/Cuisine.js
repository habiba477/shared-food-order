// Model: Cuisine. A cuisine is identified by its name; artwork is a View concern
// (see constants/images.js) and is not part of the model.
//
// @typedef {{ name: string }} Cuisine

export function createCuisine(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  return { name };
}

// Unique cuisines of the given restaurants, in first-seen order.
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
