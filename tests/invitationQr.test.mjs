// Run with: node --test "tests/*.test.mjs"
// What the invitation QR code and the shared text contain.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { default: jsQR } = await import('jsqr');
const {
  buildInvitationQrPayload,
  buildInvitationShareMessage,
  INVITATION_LINK_PREFIX,
  parseInvitationQr,
} = await import('../src/utils/invitationQr.js');
const { buildQrRuns } = await import('../src/utils/qrMatrix.js');
const { CODE_CHARACTERS, CODE_LENGTH, generateCode } = await import('../src/models/group.js');

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

// A spread of valid codes, including the first and last allowed characters.
function sampleCodes() {
  const codes = ['ABC234', 'AAAAAA', '999999', 'ZZZZZZ', '222222', 'HJKLMN'];
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  while (codes.length < 40) codes.push(generateCode(() => false, random));
  return codes;
}

// Draws the QR runs into an image the way a camera would see them: dark modules
// on a light background with a four-module border.
function render({ size, rows }, moduleSize = 6, quiet = 4) {
  const width = (size + quiet * 2) * moduleSize;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  rows.forEach((runs, row) => {
    let column = 0;
    for (const run of runs) {
      for (let step = 0; step < run.length; step += 1, column += 1) {
        if (!run.dark) continue;
        for (let y = 0; y < moduleSize; y += 1) {
          for (let x = 0; x < moduleSize; x += 1) {
            const px = (column + quiet) * moduleSize + x;
            const py = (row + quiet) * moduleSize + y;
            const index = (py * width + px) * 4;
            data[index] = 0;
            data[index + 1] = 0;
            data[index + 2] = 0;
          }
        }
      }
    }
  });
  return { data, width };
}

// --- Payload ------------------------------------------------------------------

test('the QR payload is a join link that the existing parser accepts', () => {
  assert.equal(INVITATION_LINK_PREFIX, 'akeela://join/');
  assert.equal(buildInvitationQrPayload('ABC234'), 'akeela://join/ABC234');
  for (const code of sampleCodes()) {
    assert.deepEqual(parseInvitationQr(buildInvitationQrPayload(code)), { code }, code);
  }
});

test('the payload normalizes the code, and refuses invalid ones', () => {
  assert.equal(buildInvitationQrPayload('  abc234 '), 'akeela://join/ABC234');
  for (const code of ['', '   ', 'ABC23', 'ABC2345', 'ABC230', 'ABC23I', 'AB C23', undefined, null, 123, {}]) {
    assert.equal(buildInvitationQrPayload(code), null, String(code));
  }
});

test('every character a code can use survives the round trip', () => {
  for (const character of CODE_CHARACTERS) {
    const code = character.repeat(CODE_LENGTH);
    assert.deepEqual(parseInvitationQr(buildInvitationQrPayload(code)), { code });
  }
});

// --- Share message --------------------------------------------------------------

test('the shared text always contains the invitation code', () => {
  const message = buildInvitationShareMessage({
    groupName: 'Friday Lunch',
    restaurantName: 'Cairo Koshary House',
    code: 'abc234',
  });
  assert.match(message, /Invitation code: ABC234/);
  assert.match(message, /Friday Lunch/);
  assert.match(message, /Cairo Koshary House/);
  assert.match(message, /Join a Group Order/);
});

test('the shared text still has the code when names are missing', () => {
  for (const names of [{}, { groupName: '  ', restaurantName: null }, { groupName: undefined }]) {
    const message = buildInvitationShareMessage({ ...names, code: 'ABC234' });
    assert.match(message, /Invitation code: ABC234/);
    assert.doesNotMatch(message, /undefined|null|""/);
  }
});

test('nothing is shared for an invalid code', () => {
  for (const code of ['', 'nope', 'ABC230', undefined, null]) {
    assert.equal(buildInvitationShareMessage({ groupName: 'A', code }), null, String(code));
  }
});

// --- QR matrix ------------------------------------------------------------------

test('the QR matrix is square, made of complete runs, and has finder patterns', () => {
  const qr = buildQrRuns(buildInvitationQrPayload('ABC234'));
  assert.ok(qr);
  assert.equal((qr.size - 17) % 4, 0, 'size follows 4 * version + 17');
  assert.equal(qr.rows.length, qr.size);
  for (const runs of qr.rows) {
    assert.equal(runs.reduce((total, run) => total + run.length, 0), qr.size);
    runs.forEach((run, index) => {
      assert.ok(run.length >= 1);
      if (index > 0) assert.notEqual(run.dark, runs[index - 1].dark, 'adjacent runs differ');
    });
  }
  // Each of the three finder patterns starts with seven dark modules on the top row.
  const top = qr.rows[0];
  assert.deepEqual(top[0], { dark: true, length: 7 });
  assert.deepEqual(top.at(-1), { dark: true, length: 7 });
  assert.deepEqual(qr.rows[qr.size - 1][0], { dark: true, length: 7 });
});

test('the same text always gives the same matrix', () => {
  const payload = buildInvitationQrPayload('ABC234');
  assert.deepEqual(buildQrRuns(payload), buildQrRuns(payload));
  assert.notDeepEqual(buildQrRuns(payload), buildQrRuns(buildInvitationQrPayload('ABC235')));
});

test('text that cannot be encoded gives null instead of throwing', () => {
  for (const text of ['', undefined, null, 42, {}]) {
    assert.equal(buildQrRuns(text), null, String(text));
  }
  assert.equal(buildQrRuns('x'.repeat(5000)), null, 'too long for any QR code');
});

test('a QR decoder reads every sampled invitation back to the same code', () => {
  for (const code of sampleCodes()) {
    const payload = buildInvitationQrPayload(code);
    const image = render(buildQrRuns(payload));
    const decoded = jsQR(image.data, image.width, image.width);
    assert.ok(decoded, `decoder found a QR code for ${code}`);
    assert.equal(decoded.data, payload);
    assert.deepEqual(parseInvitationQr(decoded.data), { code });
  }
});

test('the code is still readable at the smaller size the screen may use', () => {
  const payload = buildInvitationQrPayload('ABC234');
  const image = render(buildQrRuns(payload), 3);
  assert.equal(jsQR(image.data, image.width, image.width)?.data, payload);
});
