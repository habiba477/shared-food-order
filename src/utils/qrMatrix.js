import qrcode from 'qrcode-generator';

export function buildQrRuns(text) {
  if (typeof text !== 'string' || text === '') return null;

  try {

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
