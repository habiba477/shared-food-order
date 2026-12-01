import { normalizeCode } from '../models/group.js';
import { validateInvitationCode } from './validation.js';

// Accepted QR contents (case-insensitive):
//   ABC234                      the invitation code on its own
//   akeela://join/ABC234
//   akeela://join?code=ABC234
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

// What the invitation QR code contains. Returns null for an invalid code.
// The result is always accepted by parseInvitationQr.
export function buildInvitationQrPayload(code) {
  const normalized = normalizeCode(code);
  if (validateInvitationCode(normalized)) return null;
  return `${INVITATION_LINK_PREFIX}${normalized}`;
}

// The text shared from the Share Invitation button. The code is spelled out so
// it still works when the receiver cannot scan a QR code. Returns null for an
// invalid code.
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
