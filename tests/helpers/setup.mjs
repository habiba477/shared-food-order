
import { registerHooks } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fake = (name) => new URL(`./fakes/${name}.mjs`, import.meta.url).href;

const FAKES = {
  react: fake('react'),
  'react-native': fake('react-native'),
  'expo-camera': fake('expo-camera'),
  '../constants/images': fake('images'),
};

// Explicit package subpath aliases needed by Node's ESM resolver.
const PACKAGE_SPECIFIER_ALIASES = {
  'react-native-url-polyfill/auto':
    'react-native-url-polyfill/auto.js',
};

function findRelativeModule(specifier, parentURL) {
  if (!parentURL?.startsWith('file:')) {
    return null;
  }

  const basePath = fileURLToPath(
    new URL(specifier, parentURL),
  );

  const candidates = [
    basePath,
    `${basePath}.js`,
    `${basePath}.mjs`,
    `${basePath}.cjs`,
    join(basePath, 'index.js'),
    join(basePath, 'index.mjs'),
    join(basePath, 'index.cjs'),
  ];

  for (const candidate of candidates) {
    try {
      if (
        existsSync(candidate) &&
        statSync(candidate).isFile()
      ) {
        return pathToFileURL(candidate).href;
      }
    } catch {
      // Continue checking the remaining candidates.
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Preserve the existing test fakes.
    if (FAKES[specifier]) {
      return {
        url: FAKES[specifier],
        shortCircuit: true,
      };
    }

    const aliasedSpecifier =
      PACKAGE_SPECIFIER_ALIASES[specifier] ?? specifier;

    // Handle extensionless relative imports and directory imports.
    if (
      aliasedSpecifier.startsWith('.') &&
      !/\.(?:[cm]?js|json|node)$/i.test(aliasedSpecifier)
    ) {
      const resolvedURL = findRelativeModule(
        aliasedSpecifier,
        context.parentURL,
      );

      if (resolvedURL) {
        return nextResolve(resolvedURL, context);
      }
    }

    return nextResolve(aliasedSpecifier, context);
  },

  load(url, context, nextLoad) {
    // Keep project source files in ESM mode for the group tests.
    const isSource =
      url.includes('/src/') && url.endsWith('.js');

    return nextLoad(
      url,
      isSource
        ? { ...context, format: 'module' }
        : context,
    );
  },
});
