// Lets Node's test runner load the ViewModel and repository without extra
// packages: resolves extensionless imports and swaps native modules for fakes.
import { registerHooks } from 'node:module';

const fake = (name) => new URL(`./fakes/${name}.mjs`, import.meta.url).href;

const FAKES = {
  react: fake('react'),
  'react-native': fake('react-native'),
  'expo-camera': fake('expo-camera'),
  '../constants/images': fake('images'),
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (FAKES[specifier]) return { url: FAKES[specifier], shortCircuit: true };
    const needsExtension = specifier.startsWith('.') && !/\.[cm]?js$/.test(specifier);
    return nextResolve(needsExtension ? `${specifier}.js` : specifier, context);
  },
  load(url, context, nextLoad) {
    const isSource = url.includes('/src/') && url.endsWith('.js');
    return nextLoad(url, isSource ? { ...context, format: 'module' } : context);
  },
});
