#!/usr/bin/env node
// OPTIONAL investigation tool: asks the Google Geocoding API where each mock restaurant's
// ADDRESS is, and writes a REVIEW REPORT to docs/geocoding-report.json.
//
// It NEVER changes src/data/mockData.js. A human decides what to adopt.
// Run on your PC only (the key must not be shipped in the app):
//
//   node scripts/geocodeAddresses.js --dry-run     # prints what it would request, no key needed
//   GOOGLE_GEOCODING_API_KEY=... node scripts/geocodeAddresses.js
//
// (or put GOOGLE_GEOCODING_API_KEY in .env.local and run: node --env-file=.env.local scripts/geocodeAddresses.js)

const fs = require('fs');
const path = require('path');

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const key = process.env.GOOGLE_GEOCODING_API_KEY;

  const { providers } = await import('../src/data/mockData.js');
  const { summarizeGeocodeResponse } = await import('../src/utils/geocoding.js');

  if (!dryRun && !key) {
    console.error('Set GOOGLE_GEOCODING_API_KEY (or use --dry-run). No request was made.');
    process.exit(1);
  }

  const report = [];
  for (const provider of providers) {
    const query = `${provider.address}, Egypt`;
    if (dryRun) {
      console.log(`[dry-run] would geocode ${provider.providerId} ${provider.name}: "${query}"`);
      continue;
    }

    const url =
      'https://maps.googleapis.com/maps/api/geocode/json?' +
      new URLSearchParams({ address: query, region: 'eg', key }).toString();

    let response = null;
    try {
      response = await (await fetch(url)).json(); // the URL (which contains the key) is never logged
    } catch (error) {
      console.error(`Request failed for ${provider.providerId}: ${error.message}`);
    }
    if (response?.error_message) console.error(`${provider.providerId}: ${response.status} - ${response.error_message}`);

    const summary = summarizeGeocodeResponse(provider, response);
    report.push(summary);
    console.log(
      `${provider.providerId} ${provider.name}: ${summary.status}` +
        (summary.ok ? ` ${summary.locationType}${summary.partialMatch ? ' (partial match)' : ''}` : '')
    );
  }

  if (!dryRun) {
    const out = path.join(__dirname, '..', 'docs', 'geocoding-report.json');
    fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), results: report }, null, 2));
    console.log(`\nReport written to ${path.relative(process.cwd(), out)}. mockData.js was NOT modified.`);
  }
}

main();
