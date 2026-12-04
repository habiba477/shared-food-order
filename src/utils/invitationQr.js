import { normalizeCode } from '../models/group.js';
import { validateInvitationCode } from './validation.js';

const LINK_PATTERN = /^akeela:\/\/join(?:\/|\/?\?code=)([^/?&#]+)\/?$/i;

export const INVALID_QR_ERROR =
  "This QR code isn't an Akeela group invitation. Try another code.";

// Never throws. Returns { code } on success or { error } with a user-facing message.
export function parseInvitationQr(data) {
  if (typeof data !== 'string') return { error: INVALID_QR_ERROR };

  const text = data.trim();
  const link = LINK_PATTERN.exec(text);
  const candidate = link ? link[1] : text;

  if (validateInvitationCode(candidate)) return { error: INVALID_QR_ERROR };
  return { code: normalizeCode(candidate) };
}

export const INVITATION_LINK_PREFIX = 'akeela://join/';

export function buildInvitationQrPayload(code) {
  const normalized = normalizeCode(code);
  if (validateInvitationCode(normalized)) return null;
  return `${INVITATION_LINK_PREFIX}${normalized}`;
}

export function buildInvitationShareMessage({ groupName, restaurantName, code }) {
  const normalized = normalizeCode(code);
  if (validateInvitationCode(normalized)) return null;

  const name = String(groupName ?? '').trim();
  const restaurant = String(restaurantName ?? '').trim();
  const lines = [
    `Join my group order${name ? ` "${name}"` : ''}${restaurant ? ` from ${restaurant}` : ''} on Akeela!`,
    '',
    `Invitation code: ${normalized}`,
    '',
    'Open the app, tap "Join a Group Order", then type the code or scan the QR code.',
  ];
  return lines.join('\n');
}
