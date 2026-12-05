# Phase 2 test and verification notes

## Current source checks

The current Phase 2 work adds focused Node tests for Egyptian mobile numbers, delivery addresses, and the 24-hour group deadline rule. The following command was run in the working copy during this review:

```bash
node --test tests/createGroupValidation.test.mjs tests/phase2Validation.test.mjs
```

Result: 10 tests passed, 0 failed.

A TypeScript parser/transpiler syntax scan also completed for 146 JavaScript, JSX, and TypeScript source files with no syntax diagnostics. `package.json`, `app.json`, and `eas.json` passed JSON parsing, and the source tree contained no Git merge-conflict markers.

The full Jest suite was not run during this handoff. The extracted working copy did not have `node_modules`, and installing dependencies did not complete in this environment. Run the full suite after `npm install` on the development machine:

```bash
npm install
npm test
npm run test:group
```

## Required device and cloud verification

Automated source checks do not verify Supabase policies, camera hardware, GPS permissions, OpenStreetMap/Overpass API availability and usage policy, or offline SQLite behaviour on a phone. Before the coursework demonstration, verify: sign-up/sign-in; group creation and joining with two accounts; solo and group cart isolation after closing and reopening the app; group member/cart visibility; saved address and Egyptian mobile validation; order creation and account-specific history; order status updates from the Supabase backend; complaint submission with and without a camera image; and nearby restaurant search with location permission granted and denied.

The Phase 2 SQL migration and nearby-restaurants Edge Function must be configured in Supabase before the associated cloud features can work. See `DATABASE_SETUP.md` and `GOOGLE_PLACES_SETUP.md`.
