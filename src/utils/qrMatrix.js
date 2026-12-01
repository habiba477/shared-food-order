import qrcode from 'qrcode-generator';

// Encodes text as a QR code and returns it as rows of runs, so a screen can draw
// it with a few views per row. Returns null if the text cannot be encoded.
//
//   { size: 25, rows: [[{ dark: true, length: 7 }, { dark: false, length: 1 }, ...], ...] }
export function buildQrRuns(text) {
  if (typeof text !== 'string' || text === '') return null;

  try {
    // Type 0 picks the smallest version that fits; "M" recovers ~15% damage.
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();

    const size = qr.getModuleCount();
    const rows = [];
    for (let row = 0; row < size; row += 1) {
      const runs = [];
      for (let column = 0; column < size; column += 1) {
        const dark = qr.isDark(row, column);
        const last = runs[runs.length - 1];
        if (last && last.dark === dark) last.length += 1;
        else runs.push({ dark, length: 1 });
      }
      rows.push(runs);
    }
    return { size, rows };
  } catch (error) {
    console.error('QR code generation failed', error);
    return null;
  }
}
