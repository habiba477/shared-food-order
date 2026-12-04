import {
  CODE_CHARACTERS,
  CODE_LENGTH,
  getDeliveryNotesError,
  getGroupNameError,
  normalizeCode,
} from '../models/group.js';
import { parseDeadline } from './deadline.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

export function validateEmail(email) {
  const value = email.trim();
  if (!value) return 'Please enter your email address.';
  if (!EMAIL_PATTERN.test(value)) return 'Enter a valid email address, like name@example.com.';
  return null;
}

export function normalizeEgyptianPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (/^01[0125]\d{8}$/.test(digits)) return `+20${digits.slice(1)}`;
  if (/^201[0125]\d{8}$/.test(digits)) return `+${digits}`;
  return '';
}

export function validateEgyptianPhone(phone) {
  const value = String(phone ?? '').trim();
  if (!value) return 'Please enter a mobile number.';
  const digits = value.replace(/\D/g, '');
  const localDigits = digits.startsWith('20') ? `0${digits.slice(2)}` : digits;
  if (!/^01[0125]/.test(localDigits)) {
    return 'Enter a mobile number starting with 010, 011, 012 or 015.';
  }
  if (localDigits.length !== 11) {
    return 'A mobile number must contain exactly 11 digits.';
  }
  if (!/^01[0125]\d{8}$/.test(localDigits)) {
    return 'Check the mobile number and try again.';
  }
  return null;
}

export function validateDeliveryAddress(form) {
  return collectErrors({
    recipient: validateFullName(form?.recipient ?? ''),
    phone: validateEgyptianPhone(form?.phone ?? ''),
    street: form?.street?.trim() ? null : 'Enter the street and area.',
    building: form?.building?.trim() ? null : 'Enter the building number or name.',
  });
}

export function validateFullName(fullName) {
  const value = fullName.trim();
  if (!value) return 'Please enter your full name.';
  if (value.length < 2) return 'Your name should be at least 2 characters.';
  return null;
}

export function validateLoginPassword(password) {
  if (!password) return 'Please enter your password.';
  return null;
}

export function validateNewPassword(password) {
  if (!password) return 'Please choose a password.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
  }
  return null;
}

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) return 'Please confirm your password.';
  if (password !== confirmPassword) return 'The passwords do not match.';
  return null;
}

export const MAX_SEARCH_LENGTH = 50;

export function validateSearchQuery(query) {
  if (query === undefined || query === null) return null;
  if (typeof query !== 'string') return 'Search text is not valid.';
  if (query.trim().length > MAX_SEARCH_LENGTH) {
    return `Search is limited to ${MAX_SEARCH_LENGTH} characters.`;
  }
  return null;
}

export function normalizeSearchQuery(query) {
  if (typeof query !== 'string') return '';
  return query.trim().replace(/\s+/g, ' ');
}

export function validateProviderId(providerId) {
  if (typeof providerId !== 'string' || !providerId.trim()) {
    return 'This restaurant link is not valid.';
  }
  return null;
}

export { isValidRestaurant as isValidProvider } from '../models/Restaurant';
export { isValidMenuItem } from '../models/MenuItem';

function collectErrors(checks) {
  const errors = {};
  Object.entries(checks).forEach(([field, message]) => {
    if (message) errors[field] = message;
  });
  return errors;
}

export function validateGroupName(groupName) {
  return getGroupNameError(groupName);
}

export function validateDeadline(deadline, now = new Date()) {
  const result = parseDeadline(deadline, now);
  if (result.error) return result.error;
  if (result.date.getTime() <= now.getTime()) {
    return 'The deadline must be in the future. Choose a later time.';
  }
  if (result.date.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    return 'The group deadline must be within the next 24 hours.';
  }
  return null;
}

export function validateDeliveryNotes(deliveryNotes) {
  return getDeliveryNotesError(deliveryNotes);
}

export function validateCreateGroupForm({ groupName, deadline, deliveryNotes }, now = new Date()) {
  return collectErrors({
    groupName: validateGroupName(groupName),
    deadline: validateDeadline(deadline, now),
    deliveryNotes: validateDeliveryNotes(deliveryNotes),
  });
}

export function validateInvitationCode(code) {
  const value = normalizeCode(code);
  if (!value) return 'Please enter a group invitation code.';
  if (value.length !== CODE_LENGTH) {
    return `Invitation codes are ${CODE_LENGTH} characters long.`;
  }
  if ([...value].some((character) => !CODE_CHARACTERS.includes(character))) {
    return 'Invitation codes use letters and numbers, but never I, O, 0 or 1.';
  }
  return null;
}

export function validateJoinGroupForm({ groupCode }) {
  return collectErrors({ groupCode: validateInvitationCode(groupCode) });
}

export function validateLoginForm({ email, password }) {
  return collectErrors({
    email: validateEmail(email),
    password: validateLoginPassword(password),
  });
}

export function validateSignUpForm({ fullName, email, password, confirmPassword }) {
  return collectErrors({
    fullName: validateFullName(fullName),
    email: validateEmail(email),
    password: validateNewPassword(password),
    confirmPassword: validateConfirmPassword(password, confirmPassword),
  });
}
