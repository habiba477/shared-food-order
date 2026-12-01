// Model: MenuItem and MenuSection. Prices are integers in piasters (EGP x 100).
// Formatting for display stays in utils/format.js.
//
// @typedef {Object} MenuItem
// @property {string}  menuItemId
// @property {string}  providerId
// @property {string}  name
// @property {string}  description   defaults to ''
// @property {string}  category       defaults to 'Other'
// @property {number}  price          finite, >= 0
// @property {boolean} isAvailable
//
// @typedef {{ title: string, data: MenuItem[] }} MenuSection

import { isRestaurantOrderable } from './Restaurant';

const DEFAULT_CATEGORY = 'Other';

export function isValidMenuItem(raw) {
  return Boolean(
    raw &&
      typeof raw.menuItemId === 'string' &&
      raw.menuItemId &&
      typeof raw.name === 'string' &&
      raw.name.trim() &&
      typeof raw.price === 'number' &&
      Number.isFinite(raw.price) &&
      raw.price >= 0
  );
}

// Builds a clean MenuItem from raw data, or returns null if the record is unusable
// (missing id or name, or a negative / NaN / non-numeric price).
export function createMenuItem(raw) {
  if (!isValidMenuItem(raw)) return null;

  return {
    ...raw,
    description: typeof raw.description === 'string' ? raw.description : '',
    category: typeof raw.category === 'string' && raw.category ? raw.category : DEFAULT_CATEGORY,
    isAvailable: raw.isAvailable === true,
  };
}

// The one rule for "can this item be ordered": its restaurant is orderable AND the item is available.
export function isItemOrderable(restaurant, item) {
  return isRestaurantOrderable(restaurant) && Boolean(item) && item.isAvailable === true;
}

// Counts for the "N of M items available" summary. Only valid MenuItem models are expected.
export function summarizeMenu(items) {
  return {
    total: items.length,
    available: items.filter((item) => item.isAvailable === true).length,
  };
}

// Groups items into sections by category, keeping first-seen order.
export function groupMenuItemsIntoSections(items) {
  const sections = [];
  items.forEach((item) => {
    const title = item.category || DEFAULT_CATEGORY;
    let section = sections.find((candidate) => candidate.title === title);
    if (!section) {
      section = { title, data: [] };
      sections.push(section);
    }
    section.data.push(item);
  });
  return sections;
}
