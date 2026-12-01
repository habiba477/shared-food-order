// TEMPORARY GPS diagnostics. Delete this file and every `diag(` call when done.
// Prints to the Metro terminal only. Coordinates are rounded to 2 decimals.
export function diag(stage, data) {
  if (typeof process !== 'undefined' && process.env && process.env.JEST_WORKER_ID) return;
  const time = new Date().toISOString().slice(11, 23);
  console.log(`[GPS-DIAG ${time}] ${stage}`, data === undefined ? '' : JSON.stringify(data));
}
export const round2 = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
